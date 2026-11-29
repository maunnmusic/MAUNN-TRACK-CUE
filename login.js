'use strict';

const $ = id => document.getElementById(id);
const status = (message, type='') => {
  $('authStatus').textContent = message;
  $('authStatus').className = 'status' + (type ? ' ' + type : '');
};
let supabaseClient = null;
let mode = 'login';
const CONFIRM_REDIRECT_URL = 'https://github.com/maunnmusic/MAUNN-TRACK-CUE/releases/latest';

function withTimeout(promise, message, ms=15000) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })
  ]).finally(() => clearTimeout(timer));
}
function authErrorMessage(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || 'Account request failed.');
  if (code === 'email_not_confirmed') return 'Your email is not confirmed yet. Open the confirmation email, click its link, then return here and sign in.';
  if (code === 'email_address_not_authorized' || /email address not authorized/i.test(message)) return 'Supabase has not been configured to send to this address. Its built-in sender only reaches project team members. Configure custom SMTP in Supabase Auth.';
  if (code === 'over_email_send_rate_limit' || /email rate limit exceeded/i.test(message)) return 'Supabase email sending limit reached. Configure custom SMTP, then resend the confirmation email.';
  if (code === 'redirect_to_not_allowed' || /redirect.*not allowed/i.test(message)) return 'The confirmation redirect is not allow-listed. Add https://github.com/maunnmusic/MAUNN-TRACK-CUE/releases/latest in Supabase Authentication → URL Configuration → Redirect URLs.';
  if (code === 'user_already_exists' || /user already registered/i.test(message)) return 'This email already has an account. Sign in instead, or resend its confirmation email.';
  return message;
}
function setMode(next) {
  mode = next;
  const registering = mode === 'register';
  $('registerFields').classList.toggle('hidden', !registering);
  $('registerUsername').required = registering;
  $('registerUsername').disabled = !registering;
  $('showLogin').classList.toggle('active', !registering);
  $('showRegister').classList.toggle('active', registering);
  $('submitAuth').textContent = registering ? 'CREATE ACCOUNT' : 'SIGN IN';
  $('loginPassword').autocomplete = registering ? 'new-password' : 'current-password';
  $('resendConfirmation').classList.add('hidden');
  status(registering ? 'Create an account with your email, username and password.' : 'Sign in with your MAUNN account.');
}
$('showLogin').addEventListener('click', () => setMode('login'));
$('showRegister').addEventListener('click', () => setMode('register'));

function configured() {
  const cfg = window.MAUNN_SUPABASE_CONFIG || {};
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(cfg.url||'')) &&
    String(cfg.publishableKey||'').startsWith('sb_publishable_');
}
async function openAppCenter() {
  const {data:{session},error} = await supabaseClient.auth.getSession();
  if(error)throw error;
  if(!session?.user)throw new Error('Please sign in first.');
  const {data:ban,error:banError} = await supabaseClient.from('app_bans').select('reason').eq('user_id',session.user.id).maybeSingle();
  if(banError)throw new Error('Account service is not ready. Apply the Supabase database setup first.');
  if(ban){
    await supabaseClient.auth.signOut();
    await window.maunnAuthStorage.removeItem();
    throw new Error('This account has been suspended from MAUNN. Contact an administrator.');
  }
  // Check on every successful login, including automatic remembered-session login.
  // If a release exists, the main process downloads it and force-installs after download.
  if(window.maunnUpdater?.check){
    status('Checking for required MAUNN updates…');
    try{
      const result=await withTimeout(
        window.maunnUpdater.check(),
        'The update check is taking longer than expected. MAUNN will continue checking in the background.',
        20000
      );
      if(result?.state==='current')status('MAUNN is up to date. Opening the App Center…','good');
      else if(result?.state==='downloading')status('A required MAUNN update is downloading. The app will restart to install it.','good');
    }catch(updateError){
      console.warn('[MAUNN] Login update check failed:',updateError.message||updateError);
      status('Could not verify updates right now. Opening MAUNN…','error');
    }
  }
  await window.maunnLauncher.openApp('home');
}
async function init() {
  if(!window.supabase?.createClient){
    status('The local account library did not load. Reinstall the latest MAUNN update.', 'error');
    $('submitAuth').disabled = true;
    return;
  }
  if(!configured()){
    status('Online accounts are not connected. Check supabase-config.js and apply the database setup.', 'error');
    $('submitAuth').disabled = true;
    return;
  }
  try {
    status('Opening secure account storage…');
    const remember = await withTimeout(
      window.maunnAuthStorage.getRemember(),
      'Secure account storage did not respond. Close and restart MAUNN.'
    );
    $('rememberMe').checked = !!remember;
    const cfg=window.MAUNN_SUPABASE_CONFIG;
    const storage={
      getItem:()=>window.maunnAuthStorage.getItem(),
      setItem:(_key,value)=>window.maunnAuthStorage.setItem(_key,value),
      removeItem:()=>window.maunnAuthStorage.removeItem()
    };
    supabaseClient=window.maunnSuiteClient||window.supabase.createClient(cfg.url,cfg.publishableKey,{
      auth:{storage,storageKey:'maunn-app-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
    });
    status('Connecting to the MAUNN account service…');
    const {data:{session},error}=await withTimeout(
      supabaseClient.auth.getSession(),
      'The account service took too long to respond. Check your internet connection and try again.'
    );
    if(error)throw error;
    if(session?.user){
      status('Remembered session found. Checking account access…');
      await openAppCenter();
      return;
    }
    status('Sign in or register to open the MAUNN App Center.');
  } catch(error) {
    status(error.message||'Could not initialize your account session.','error');
  }
}
$('rememberMe').addEventListener('change',async()=>{
  try{
    const result=await window.maunnAuthStorage.setRemember($('rememberMe').checked);
    status(result.remember?'Remember me is on. Your session will be encrypted on this device.':'Remember me is off. You will be signed out when the app closes.');
  }catch(error){
    $('rememberMe').checked=false;
    status(error.message||'Could not update session storage.','error');
  }
});
$('resendConfirmation').addEventListener('click',async()=>{
  const email=$('loginEmail').value.trim();
  if(!email){status('Enter your email address first.','error');return;}
  const button=$('resendConfirmation');
  button.disabled=true;
  try{
    const {error}=await supabaseClient.auth.resend({
      type:'signup',
      email,
      options:{emailRedirectTo:CONFIRM_REDIRECT_URL}
    });
    if(error)throw error;
    status('Confirmation email requested. Check your inbox and spam folder.','good');
  }catch(error){
    status(authErrorMessage(error),'error');
  }finally{
    button.disabled=false;
  }
});
$('loginForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!supabaseClient)return;
  const button=$('submitAuth');
  button.disabled=true;
  $('resendConfirmation').classList.add('hidden');
  try{
    const email=$('loginEmail').value.trim();
    const password=$('loginPassword').value;
    await window.maunnAuthStorage.setRemember($('rememberMe').checked);
    if(mode==='register'){
      const username=$('registerUsername').value.trim().toLowerCase();
      if(!/^[a-z0-9_]{3,24}$/.test(username))throw new Error('Username must be 3–24 characters using letters, numbers or underscore.');
      if(password.length<8)throw new Error('Use a password with at least 8 characters.');
      status('Creating your MAUNN account…');
      const {data,error}=await supabaseClient.auth.signUp({
        email,
        password,
        options:{
          emailRedirectTo:CONFIRM_REDIRECT_URL,
          data:{username}
        }
      });
      if(error)throw error;
      if(data.session){
        await openAppCenter();
      }else{
        setMode('login');
        $('resendConfirmation').classList.remove('hidden');
        status('Account created. Confirm your email from the message we sent, then return here and sign in.','good');
      }
    }else{
      status('Signing in…');
      const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});
      if(error){
        if(error.code==='email_not_confirmed')$('resendConfirmation').classList.remove('hidden');
        throw error;
      }
      if(!data.user)throw new Error('Sign-in did not return a user account.');
      await openAppCenter();
    }
  }catch(error){
    status(authErrorMessage(error),'error');
    if(error?.code==='email_not_confirmed')$('resendConfirmation').classList.remove('hidden');
  }finally{
    button.disabled=false;
  }
});
init();
