'use strict';

const $ = id => document.getElementById(id);
const status = (message, type='') => {
  $('authStatus').textContent = message;
  $('authStatus').className = 'status' + (type ? ' ' + type : '');
};
let supabaseClient = null;
let mode = 'login';

function withTimeout(promise, message, ms=15000) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })
  ]).finally(() => clearTimeout(timer));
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
  await window.maunnLauncher.openApp('home');
}
async function init() {
  if(!window.supabase?.createClient){
    status('The local account library did not load. Reinstall the latest MAUNN update.', 'error');
    $('submitAuth').disabled = true;
    return;
  }
  if(!configured()){
    status('Online accounts are not connected yet. Add your Supabase project URL and publishable key in supabaseClient-config.js, then apply the database setup.', 'error');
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
    supabaseClient=window.supabase.createClient(cfg.url,cfg.publishableKey,{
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
$('loginForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!supabaseClient)return;
  const button=$('submitAuth');
  button.disabled=true;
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
        email,password,
        options:{data:{username}}
      });
      if(error)throw error;
      if(data.session){
        await openAppCenter();
      }else{
        setMode('login');
        status('Account created. Check your email for the confirmation link, then return here and sign in.','good');
      }
    }else{
      status('Signing in…');
      const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});
      if(error)throw error;
      if(!data.user)throw new Error('Sign-in did not return a user account.');
      await openAppCenter();
    }
  }catch(error){
    status(error.message||'Account request failed.','error');
  }finally{
    button.disabled=false;
  }
});
init();
