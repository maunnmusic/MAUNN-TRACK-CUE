const { app, BrowserWindow, ipcMain, safeStorage, protocol, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { pathToFileURL } = require('url');
const crypto = require('crypto');
const tmi = require('tmi.js');
const { autoUpdater } = require('electron-updater');
const supabaseConfig = require('./supabase-config.js');

let mainWindow = null;
let twitchClient = null;
let authSessionMemory = null;
let authRememberSession = true;
const authSessionPath = () => path.join(app.getPath('userData'),'maunn-auth-session.bin');
const authPreferencePath = () => path.join(app.getPath('userData'),'maunn-auth-preference.json');
async function readStoredAuthSession(){
 try{
  if(authRememberSession){
   if(!safeStorage.isEncryptionAvailable())return null;
   return safeStorage.decryptString(await fsp.readFile(authSessionPath()));
  }
  return authSessionMemory;
 }catch{return authSessionMemory}
}
async function writeStoredAuthSession(value){
 const serialized=JSON.stringify(value);
 if(authRememberSession){
  if(!safeStorage.isEncryptionAvailable())throw new Error('Secure session storage is unavailable.');
  await fsp.writeFile(authSessionPath(),safeStorage.encryptString(serialized));
 }else{
  authSessionMemory=serialized;
 }
}
async function verifyCurrentAccount(){
 const rawUrl=String(supabaseConfig.url||'').trim();
 const url=rawUrl.endsWith('/')?rawUrl.slice(0,-1):rawUrl;
 const key=String(supabaseConfig.publishableKey||'');
 if(!url.startsWith('https://')||!url.slice(8).endsWith('.supabase.co')||!key.startsWith('sb_publishable_')){
  return {ok:false,code:'not-configured',message:'Online accounts are not configured. Complete SUPABASE-SETUP.md first.'};
 }
 let session=null;
 try{session=JSON.parse(await readStoredAuthSession()||'null')}catch{}
 if(!session||!session.access_token||!session.refresh_token)return {ok:false,code:'signed-out',message:'Please sign in to continue.'};
 const headers={apikey:key,Authorization:'Bearer '+session.access_token};
 let userResponse=await fetch(url+'/auth/v1/user',{headers});
 if(userResponse.status===401&&session.refresh_token){
  const refresh=await fetch(url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});
  if(!refresh.ok){
   if([400,401,403].includes(refresh.status))return {ok:false,code:'signed-out',message:'Your session expired. Please sign in again.'};
   return {ok:false,code:'temporary',message:'The account service is temporarily unavailable. Your session has not been cleared.'};
  }
  const fresh=await refresh.json();
  session={...session,...fresh};
  await writeStoredAuthSession(session);
  headers.Authorization='Bearer '+session.access_token;
  userResponse=await fetch(url+'/auth/v1/user',{headers});
 }
 if(!userResponse.ok){
  if(userResponse.status===401)return {ok:false,code:'signed-out',message:'Please sign in again.'};
  if(userResponse.status===403)return {ok:false,code:'banned',message:'Supabase has blocked this account.'};
  return {ok:false,code:'temporary',message:'The account service is temporarily unavailable. Your session has not been cleared.'};
 }
 const account=await userResponse.json();
 if(!account||!account.id)return {ok:false,code:'signed-out',message:'Please sign in again.'};
 const banUrl=new URL(url+'/rest/v1/app_bans');
 banUrl.searchParams.set('select','user_id,reason');
 banUrl.searchParams.set('user_id','eq.'+account.id);
 banUrl.searchParams.set('limit','1');
 const banResponse=await fetch(banUrl,{headers});
 if(!banResponse.ok)return {ok:false,code:'backend',message:'Could not verify account status. Check the Supabase schema and connection.'};
 const bans=await banResponse.json();
 if(Array.isArray(bans)&&bans.length){
  authSessionMemory=null;
  try{await fsp.unlink(authSessionPath())}catch{}
  return {ok:false,code:'banned',message:'This account is suspended from MAUNN.'};
 }
 return {ok:true,user:account};
}
async function verifyCurrentAdmin(){
 const access=await verifyCurrentAccount();
 if(!access.ok)return access;
 const rawUrl=String(supabaseConfig.url||'').trim();
 const url=rawUrl.endsWith('/')?rawUrl.slice(0,-1):rawUrl;
 const key=String(supabaseConfig.publishableKey||'');
 let session=null;
 try{session=JSON.parse(await readStoredAuthSession()||'null')}catch{}
 if(!session||!session.access_token)return {ok:false,code:'signed-out',message:'Please sign in to continue.'};
 const adminUrl=new URL(url+'/rest/v1/app_admins');
 adminUrl.searchParams.set('select','user_id');
 adminUrl.searchParams.set('user_id','eq.'+access.user.id);
 adminUrl.searchParams.set('limit','1');
 let response;
 try{response=await fetch(adminUrl,{headers:{apikey:key,Authorization:'Bearer '+session.access_token}})}
 catch{return {ok:false,code:'admin-check',message:'Could not verify Admin access. Check your internet connection.'}}
 if(!response.ok)return {ok:false,code:'admin-check',message:'Could not verify Admin access. Apply the MAUNN database migrations and try again.'};
 const rows=await response.json();
 if(!Array.isArray(rows)||!rows.length)return {ok:false,code:'not-admin',message:'MAUNN Forum is restricted to Admin accounts.'};
 return {...access,isAdmin:true};
}
let discordImportLock = null;
function stopTwitchClient(){
 if(!twitchClient)return;
 const client=twitchClient;twitchClient=null;
 try{
  client.removeAllListeners();
  const result=client.disconnect();
  if(result&&typeof result.catch==='function')result.catch(()=>{});
 }catch{}
}
let autoImportTimer = null;


// GitHub Releases updater for the public MAUNN-TRACK-CUE repository.
let updateDownloaded=false;
let updateCheckRunning=false;
let updateDownloadRunning=false;
let updaterStatus={state:'idle',message:'',version:app.getVersion()};
autoUpdater.autoDownload=false;
autoUpdater.autoInstallOnAppQuit=true;
autoUpdater.allowPrerelease=false;
autoUpdater.allowDowngrade=false;
function sendUpdaterStatus(state,message,extra={}){
 const payload={state,message,version:app.getVersion(),...extra};
 updaterStatus=payload;
 for(const win of BrowserWindow.getAllWindows()){
  if(!win.isDestroyed())win.webContents.send('updater:status',payload);
 }
}
autoUpdater.on('checking-for-update',()=>{
 updateCheckRunning=true;
 sendUpdaterStatus('checking','Checking GitHub for updates…');
});
autoUpdater.on('update-available',info=>{
 updateCheckRunning=false;
 if(updateDownloaded||updateDownloadRunning)return;
 updateDownloadRunning=true;
 sendUpdaterStatus('downloading',`Update ${info.version} found · starting download`,{availableVersion:info.version,percent:0});
 autoUpdater.downloadUpdate().catch(err=>{
  updateDownloadRunning=false;
  sendUpdaterStatus('error',`Update download failed: ${err.message||err}`);
 });
});
autoUpdater.on('update-not-available',info=>{
 updateCheckRunning=false;
 updateDownloadRunning=false;
 sendUpdaterStatus('current',`You're up to date · v${info.version||app.getVersion()}`);
});
autoUpdater.on('download-progress',progress=>{
 updateDownloadRunning=true;
 sendUpdaterStatus('downloading',`Downloading update · ${Math.round(progress.percent||0)}%`,{percent:Math.round(progress.percent||0),bytesPerSecond:progress.bytesPerSecond||0});
});
autoUpdater.on('update-downloaded',info=>{
 updateCheckRunning=false;
 updateDownloadRunning=false;
 updateDownloaded=true;
 sendUpdaterStatus('downloaded',`Required update ${info.version} is ready. MAUNN will restart to install it.`,{availableVersion:info.version});
 // Updates are mandatory once downloaded; do not leave the user on an older build.
 setTimeout(()=>{
  sendUpdaterStatus('installing',`Installing MAUNN ${info.version} and restarting…`,{availableVersion:info.version});
  autoUpdater.quitAndInstall(true,true);
 },1200);
});
autoUpdater.on('error',err=>{
 updateCheckRunning=false;
 updateDownloadRunning=false;
 sendUpdaterStatus('error',`Updater: ${String(err&&err.message||err).slice(0,220)}`);
});
async function checkForMaunnUpdate(){
 if(!app.isPackaged){
  sendUpdaterStatus('dev','Update checks are available in the installed Windows app.');
  return {state:'dev'};
 }
 if(updateDownloaded)return {state:'downloaded',availableVersion:updaterStatus.availableVersion};
 if(updateDownloadRunning)return {state:'downloading',availableVersion:updaterStatus.availableVersion};
 if(updateCheckRunning)return {state:'checking'};
 updateCheckRunning=true;
 sendUpdaterStatus('checking','Checking GitHub for updates…');
 try{
  const result=await autoUpdater.checkForUpdates();
  updateCheckRunning=false;
  const state=updateDownloadRunning?'downloading':updaterStatus.state==='current'?'current':'checked';
  return {state,availableVersion:result&&result.updateInfo&&result.updateInfo.version};
 }catch(err){
  updateCheckRunning=false;
  updateDownloadRunning=false;
  sendUpdaterStatus('error',`Update check failed: ${String(err&&err.message||err).slice(0,220)}`);
  throw err;
 }
}

protocol.registerSchemesAsPrivileged([{scheme:'maunn-media',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
const mediaFiles = new Map();
const settingsPath = () => path.join(app.getPath('userData'),'discord-settings.json');
const importsDir = () => path.join(app.getPath('userData'),'discord-imports');
const importDbPath = () => path.join(app.getPath('userData'),'discord-imported.json');
const twitchSettingsPath = () => path.join(app.getPath('userData'),'twitch-settings.json');
async function readImportDb(){try{return JSON.parse(await fsp.readFile(importDbPath(),'utf8'))}catch{return {keys:[]}}}
async function saveImportDb(db){await fsp.writeFile(importDbPath(),JSON.stringify({keys:[...new Set(db.keys)].slice(-20000)},null,2),'utf8')}
function canonicalSoundCloud(raw){try{const u=new URL(raw);u.hostname=u.hostname.toLowerCase().replace(/^www\./,'');u.hash='';for(const k of [...u.searchParams.keys()])if(/^(utm_|si$|in$|feature$)/i.test(k))u.searchParams.delete(k);u.pathname=u.pathname.replace(/\/+$/,'');return u.href.replace(/\?$/,'')}catch{return raw}}
function authorInfo(msg, textParts){const user=msg.author||{};const display=String(user.global_name||user.username||'Discord user');const username=String(user.username||display);let twitch='';const texts=[...(textParts||[]),...(msg.embeds||[]).flatMap(e=>[e.url||'',e.description||'',e.title||''])].join(' ');const match=texts.match(/(?:https?:\/\/)?(?:www\.)?twitch\.tv\/([A-Za-z0-9_]{3,25})/i);if(match)twitch=match[1];return {discordName:display,discordUsername:username,twitchName:twitch}}

function createAppWindow(file,title,backgroundColor,width=1440,height=940,minWidth=900,minHeight=650,showOnReady=true){
 const win=new BrowserWindow({width,height,minWidth,minHeight,fullscreen:false,frame:true,titleBarStyle:'hidden',titleBarOverlay:{color:'#0b0d13',symbolColor:'#bfc3ce',height:42},show:showOnReady,autoHideMenuBar:true,backgroundColor,title,icon:path.join(__dirname,'app-icon.ico'),
  webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 win.loadFile(path.join(__dirname,file));
 if(!showOnReady){
  win.once('ready-to-show',()=>{
   win.webContents.executeJavaScript(`(()=>{const s=document.createElement('style');s.textContent='html{opacity:0;transform:translateY(8px) scale(.995);transition:opacity .46s cubic-bezier(.2,.8,.2,1),transform .46s cubic-bezier(.2,.8,.2,1)}html.maunn-entered{opacity:1;transform:translateY(0) scale(1)}@media(prefers-reduced-motion:reduce){html{transition:none!important}}';document.head.appendChild(s);requestAnimationFrame(()=>requestAnimationFrame(()=>document.documentElement.classList.add('maunn-entered')));})();`).then(()=>win.show()).catch(()=>win.show());
  });
 }
 const sendWindowState=()=>{if(!win.isDestroyed())win.webContents.send('window-controls:state',{maximized:win.isMaximized()});};
 win.on('maximize',sendWindowState);
 win.on('unmaximize',sendWindowState);
 win.on('restore',sendWindowState);
 win.webContents.setWindowOpenHandler(({url})=>{
  if(url.startsWith('https://')||url.startsWith('http://'))shell.openExternal(url).catch(()=>{});
  return {action:'deny'};
 });
 win.on('closed',()=>{if(mainWindow===win)mainWindow=null;});
 return win;
}
function createWindow(){
 mainWindow=createAppWindow('login.html','MAUNN ACCOUNT','#101218',700,830,560,700);
 return mainWindow;
}
app.whenReady().then(async()=>{
 await fsp.mkdir(importsDir(),{recursive:true});
 try{
  const pref=JSON.parse(await fsp.readFile(authPreferencePath(),'utf8'));
  authRememberSession=typeof pref.remember==='boolean'?pref.remember:true;
 }catch{authRememberSession=true;try{await fsp.writeFile(authPreferencePath(),JSON.stringify({remember:true}),'utf8')}catch{}}
 if(authRememberSession){try{await fsp.access(authSessionPath())}catch{authRememberSession=true}}
 else{try{await fsp.unlink(authSessionPath())}catch{}}
 ipcMain.handle('window-controls:minimize',event=>{const win=BrowserWindow.fromWebContents(event.sender);if(win&&!win.isDestroyed())win.minimize();return true;});
 ipcMain.handle('window-controls:toggle-maximize',event=>{const win=BrowserWindow.fromWebContents(event.sender);if(!win||win.isDestroyed())return {maximized:false};if(win.isMaximized()){win.unmaximize();return {maximized:false};}win.maximize();return {maximized:true};});
 ipcMain.handle('window-controls:close',event=>{const win=BrowserWindow.fromWebContents(event.sender);if(win&&!win.isDestroyed())win.close();return true;});
 ipcMain.handle('window-controls:is-maximized',event=>{const win=BrowserWindow.fromWebContents(event.sender);return !!(win&&!win.isDestroyed()&&win.isMaximized());});
 ipcMain.handle('auth-storage:get-remember',()=>authRememberSession);
 ipcMain.handle('auth-storage:get',async()=>{
  if(authRememberSession){
   try{
    if(!safeStorage.isEncryptionAvailable())return null;
    const encrypted=await fsp.readFile(authSessionPath());
    return safeStorage.decryptString(encrypted);
   }catch{return null}
  }
  return authSessionMemory;
 });
 ipcMain.handle('auth-storage:set',async(_event,value)=>{
  const serialized=String(value||'');
  if(serialized.length>50000)throw new Error('Authentication session is too large.');
  if(authRememberSession){
   if(!safeStorage.isEncryptionAvailable())throw new Error('Secure session storage is unavailable on this device.');
   await fsp.writeFile(authSessionPath(),safeStorage.encryptString(serialized));
  }else{
   authSessionMemory=serialized;
  }
  return {ok:true};
 });
 ipcMain.handle('auth-storage:remove',async()=>{
  authSessionMemory=null;
  try{await fsp.unlink(authSessionPath())}catch{}
  return {ok:true};
 });
 ipcMain.handle('auth-storage:set-remember',async(_event,remember)=>{
  const next=!!remember;
  await fsp.writeFile(authPreferencePath(),JSON.stringify({remember:next}),'utf8');
  if(next===authRememberSession)return {ok:true,remember:next};
  if(next){
   if(!safeStorage.isEncryptionAvailable())throw new Error('Secure session storage is unavailable on this device.');
   if(authSessionMemory)await fsp.writeFile(authSessionPath(),safeStorage.encryptString(authSessionMemory));
   authRememberSession=true;
  }else{
   try{
    if(safeStorage.isEncryptionAvailable()){
     const encrypted=await fsp.readFile(authSessionPath());
     authSessionMemory=safeStorage.decryptString(encrypted);
    }
   }catch{}
   try{await fsp.unlink(authSessionPath())}catch{}
   authRememberSession=false;
  }
  return {ok:true,remember:next};
 });

 protocol.handle('maunn-media',async request=>{
  try{
   const id=new URL(request.url).pathname.replace(/^\/+/,'');
   const file=mediaFiles.get(id);if(!file)return new Response('Not found',{status:404});
   const stat=await fsp.stat(file),ext=path.extname(file).toLowerCase();
   const type=ext==='.wav'?'audio/wav':'audio/mpeg';
   const range=request.headers.get('range');
   if(range){
    const m=/bytes=(\d*)-(\d*)/.exec(range);if(!m)return new Response('',{status:416});
    let start=m[1]?Number(m[1]):0,end=m[2]?Number(m[2]):stat.size-1;
    if(!m[1]&&m[2]){const suffix=Number(m[2]);start=Math.max(0,stat.size-suffix);end=stat.size-1}
    end=Math.min(end,stat.size-1);if(start>end||start>=stat.size)return new Response('',{status:416});
    const data=await fsp.readFile(file);return new Response(data.subarray(start,end+1),{status:206,headers:{'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${stat.size}`,'Access-Control-Allow-Origin':'*'}})
   }
   const data=await fsp.readFile(file);
   return new Response(data,{status:200,headers:{'Content-Type':type,'Content-Length':String(data.length),'Accept-Ranges':'bytes','Access-Control-Allow-Origin':'*'}});
  }catch{return new Response('Media unavailable',{status:404})}
 });
 ipcMain.handle('discord:get-settings',async()=>{
  let cfg={channelId:'',token:''};try{cfg=JSON.parse(await fsp.readFile(settingsPath(),'utf8'))}catch{}
  let token='';try{if(cfg.token&&safeStorage.isEncryptionAvailable())token=safeStorage.decryptString(Buffer.from(cfg.token,'base64'))}catch{}
  return {channelId:cfg.channelId||'',hasToken:!!token};
 });
 ipcMain.handle('discord:save-settings',async(_e,{token,channelId})=>{
  channelId=String(channelId||'').trim();
  if(channelId&&!/^\d{15,25}$/.test(channelId))throw new Error('Channel ID should be the numeric Discord channel ID.');
  let previous={};try{previous=JSON.parse(await fsp.readFile(settingsPath(),'utf8'))}catch{}
  let encrypted=previous.token||'';
  if(token&&String(token).trim()){
   if(!safeStorage.isEncryptionAvailable())throw new Error('Windows secure storage is unavailable. Update Windows or use the app on a supported account.');
   encrypted=safeStorage.encryptString(String(token).trim()).toString('base64');
  }
  await fsp.writeFile(settingsPath(),JSON.stringify({channelId,token:encrypted},null,2),'utf8');
  return {hasToken:!!encrypted};
 });
 async function importDiscordChannel(limit=500){
  if(discordImportLock)return discordImportLock;
  discordImportLock=(async()=>{
   let cfg;try{cfg=JSON.parse(await fsp.readFile(settingsPath(),'utf8'))}catch{throw new Error('Save your Discord bot token and channel ID first.')}
   if(!cfg.token||!cfg.channelId)throw new Error('Save your Discord bot token and channel ID first.');
   if(!safeStorage.isEncryptionAvailable())throw new Error('Secure storage is unavailable.');
   const token=safeStorage.decryptString(Buffer.from(cfg.token,'base64'));
   const api='https://discord.com/api/v10';
   async function apiGet(url){const r=await fetch(url,{headers:{Authorization:'Bot '+token,'User-Agent':'MAUNN-TRACK-CUE (local desktop)'}});if(!r.ok){let msg=`Discord API returned ${r.status}`;try{const j=await r.json();if(j.message)msg+=`: ${j.message}`}catch{};throw new Error(msg)}return r.json()}
   let messages=[],before='';
   while(messages.length<limit){const qs=new URLSearchParams({limit:String(Math.min(100,limit-messages.length))});if(before)qs.set('before',before);const batch=await apiGet(`${api}/channels/${cfg.channelId}/messages?${qs}`);if(!Array.isArray(batch)||!batch.length)break;messages.push(...batch);before=batch[batch.length-1].id;if(batch.length<100)break;}
   messages=messages.slice(0,limit).reverse();const db=await readImportDb();const keys=new Set(db.keys||[]);const items=[];
   // Fetch guild roles once, then resolve the highest colored role for each message author.
   let roleMap=new Map(),guildId='';try{const channel=await apiGet(`${api}/channels/${cfg.channelId}`);guildId=channel.guild_id||'';if(guildId){const roles=await apiGet(`${api}/guilds/${guildId}/roles`);roleMap=new Map((roles||[]).map(r=>[r.id,{name:r.name,color:r.color?('#'+Number(r.color).toString(16).padStart(6,'0')):null,position:r.position||0}]));}}catch{}
   const memberRoleCache=new Map();
   async function getDiscordRole(userId){if(!guildId||!userId)return null;if(memberRoleCache.has(userId))return memberRoleCache.get(userId);let found=null;try{const member=await apiGet(`${api}/guilds/${guildId}/members/${userId}`);const roles=(member.roles||[]).map(id=>roleMap.get(id)).filter(Boolean).sort((a,b)=>b.position-a.position);found=roles.find(r=>r.color&&r.color!=='#000000')||roles[0]||null;if(found)found={name:found.name,color:found.color};}catch{}memberRoleCache.set(userId,found);return found;}
   const scRe=/https?:\/\/(?:www\.)?soundcloud\.com\/[A-Za-z0-9_\-./?=&%]+/ig;
   for(const msg of messages){
    const textParts=[msg.content||'',...(msg.embeds||[]).flatMap(e=>[e.url||'',e.description||'',e.title||''])];const author=authorInfo(msg,textParts);const hasSoundCloud=/https?:\/\/(?:www\.)?soundcloud\.com\//i.test(textParts.join(' '));const hasAudio=(msg.attachments||[]).some(a=>/\.(mp3|wav)$/i.test(String(a.filename||'')));
    async function authorWithRole(){if(hasSoundCloud||hasAudio)author.discordRole=await getDiscordRole(msg.author?.id);return author;}
    for(const text of textParts){for(const match of text.matchAll(scRe)){const raw=match[0].replace(/[)>.,]+$/,'');const url=canonicalSoundCloud(raw);const key='sc:'+url.toLowerCase();if(keys.has(key))continue;keys.add(key);{const pathParts=new URL(url).pathname.split('/').filter(Boolean);const artist=pathParts.length>1&&!['sets','discover','you'].includes((pathParts[0]||'').toLowerCase())?decodeURIComponent(pathParts[0]).replace(/[-_]/g,' '):'';items.push({type:'soundcloud',url,title:(url.split('?')[0].split('/').pop()||'SoundCloud track').replace(/[-_]/g,' ').toUpperCase(),artist,...await authorWithRole(),messageId:msg.id,sourceKey:key});}}}
    for(const a of (msg.attachments||[])){const filename=String(a.filename||'audio').replace(/[\\/:*?"<>|]/g,'_');const ext=path.extname(filename).toLowerCase();if(!['.mp3','.wav'].includes(ext))continue;const size=Number(a.size||0);if(size>60*1024*1024){items.push({type:'skipped',title:filename,reason:'Attachment over 60 MB'});continue}const url=String(a.url||a.proxy_url||'');let parsed;try{parsed=new URL(url)}catch{continue}if(!['cdn.discordapp.com','media.discordapp.net','cdn.discord.com'].includes(parsed.hostname))continue;const resp=await fetch(url);if(!resp.ok)continue;const len=Number(resp.headers.get('content-length')||size);if(len>60*1024*1024)continue;const bytes=Buffer.from(await resp.arrayBuffer());if(bytes.length>60*1024*1024)continue;const hash=crypto.createHash('sha256').update(bytes).digest('hex');const key='sha256:'+hash;if(keys.has(key))continue;const id=crypto.randomUUID(),target=path.join(importsDir(),id+ext);await fsp.writeFile(target,bytes);mediaFiles.set(id,target);keys.add(key);{const base=path.basename(filename,ext);const artistMatch=base.match(/^(.+?)\s[-–—]\s(.+)$/);const artist=artistMatch?artistMatch[1].trim():'';const title=(artistMatch?artistMatch[2]:base).toUpperCase();items.push({type:'audio',id,mediaUrl:`maunn-media://local/${id}`,filename,title,artist,mimeType:ext==='.wav'?'audio/wav':'audio/mpeg',...await authorWithRole(),messageId:msg.id,sourceKey:key});}}
   }
   await saveImportDb({keys:[...keys]});return {scannedMessages:messages.length,items};
  })();
  try{return await discordImportLock}finally{discordImportLock=null}
 }
 ipcMain.handle('discord:import',()=>importDiscordChannel(500));


 ipcMain.handle('twitch:open-chat',async()=>{await shell.openExternal('https://www.twitch.tv/popout/tigerenlp/chat?popout=');return {ok:true};});
 ipcMain.handle('twitch:get-settings',async()=>{
  let cfg={username:'',token:''};try{cfg=JSON.parse(await fsp.readFile(twitchSettingsPath(),'utf8'))}catch{}
  let token='';try{if(cfg.token&&safeStorage.isEncryptionAvailable())token=safeStorage.decryptString(Buffer.from(cfg.token,'base64'))}catch{}
  return {username:cfg.username||'',hasToken:!!token};
 });
 ipcMain.handle('twitch:save-settings',async(_e,{username,token})=>{
  username=String(username||'').trim().replace(/^@/,'');
  if(!/^[A-Za-z0-9_]{3,25}$/.test(username))throw new Error('Enter your Twitch bot username.');
  let previous={};try{previous=JSON.parse(await fsp.readFile(twitchSettingsPath(),'utf8'))}catch{}
  let encrypted=previous.token||'';
  if(token&&String(token).trim()){
   if(!safeStorage.isEncryptionAvailable())throw new Error('Windows secure storage is unavailable.');
   let clean=String(token).trim();
   if(!/^oauth:/i.test(clean))clean='oauth:'+clean;
   encrypted=safeStorage.encryptString(clean).toString('base64');
  }
  await fsp.writeFile(twitchSettingsPath(),JSON.stringify({username,token:encrypted},null,2),'utf8');
  return {username,hasToken:!!encrypted};
 });
 function sendTwitchStatus(status,connected=false){
  for(const win of BrowserWindow.getAllWindows())win.webContents.send('twitch:status',{status,connected});
 }
 ipcMain.handle('twitch:disconnect',async()=>{
  stopTwitchClient();sendTwitchStatus('Disconnected from twitch.tv/tigerenlp',false);return {ok:true};
 });
 ipcMain.handle('twitch:connect',async(_event,{anonymous=false}={})=>{
  stopTwitchClient();
  let cfg={};try{cfg=JSON.parse(await fsp.readFile(twitchSettingsPath(),'utf8'))}catch{}
  let identity;
  if(anonymous){
   // Read-only public-chat fallback. Twitch may restrict anonymous IRC access.
   identity={username:'justinfan'+String(Math.floor(10000+Math.random()*89999)),password:'SCHMOOPIIE'};
  }else{
   if(!cfg||!cfg.username||!cfg.token)throw new Error('Save your Twitch bot username and OAuth chat token first.');
   if(!safeStorage.isEncryptionAvailable())throw new Error('Windows secure storage is unavailable.');
   const oauth=safeStorage.decryptString(Buffer.from(cfg.token,'base64'));
   identity={username:cfg.username,password:/^oauth:/i.test(oauth)?oauth:'oauth:'+oauth};
  }
  const client=new tmi.Client({
   options:{debug:false},
   connection:{secure:true,reconnect:true},
   identity,
   channels:['tigerenlp']
  });
  twitchClient=client;
  const linkRegex=/(?:https?:\/\/)?(?:www\.|m\.|on\.)?soundcloud\.com\/[^\s<>()]+/gi;
  client.on('connected',()=>sendTwitchStatus('Connected · listening to #tigerenlp',true));
  client.on('disconnected',reason=>sendTwitchStatus('Disconnected from Twitch chat'+(reason?': '+String(reason):''),false));
  client.on('message',(channel,tags,message,self)=>{
   if(self||!message)return;
   const username=String(tags.username||tags['display-name']||'unknown');
   const links=String(message).match(linkRegex)||[];
   for(const raw of links){
    let url=raw.replace(/[),.!?;:\]}]+$/,'');if(!/^https?:\/\//i.test(url))url='https://'+url;
    for(const win of BrowserWindow.getAllWindows())win.webContents.send('twitch:soundcloud',{url,username});
   }
  });
  client.on('notice',(_channel,_msgid,message)=>sendTwitchStatus('Twitch notice: '+String(message||'').slice(0,180),false));
  try{
   await client.connect();
   return {ok:true};
  }catch(err){
   if(twitchClient===client)twitchClient=null;
   try{client.removeAllListeners();await client.disconnect()}catch{}
   sendTwitchStatus('Twitch connection failed: '+(err.message||'Check bot username/token'),false);
   throw new Error('Twitch connection failed. Check the bot username and OAuth token.');
  }
 });


 ipcMain.handle('updater:get-version',()=>({version:app.getVersion(),packaged:app.isPackaged}));
 ipcMain.handle('updater:get-status',()=>{
  const state=updateDownloaded?'downloaded':updateDownloadRunning?'downloading':updateCheckRunning?'checking':updaterStatus.state;
  return {...updaterStatus,state};
 });
 ipcMain.handle('updater:check',()=>checkForMaunnUpdate());
 ipcMain.handle('updater:install',()=>{
  if(!updateDownloaded)throw new Error('No downloaded update is ready.');
  sendUpdaterStatus('installing','Installing the MAUNN update and restarting…',{availableVersion:updaterStatus.availableVersion});
  autoUpdater.quitAndInstall(false,true);
  return {ok:true};
 });

 ipcMain.handle('launcher:open-app',async(event,choice)=>{
  const configs={
   login:{file:'login.html',title:'MAUNN ACCOUNT',backgroundColor:'#101218',width:700,height:830,minWidth:560,minHeight:700},
   home:{file:'launcher.html',title:'MAUNN APP CENTER',backgroundColor:'#101218',width:1320,height:900,minWidth:900,minHeight:620},
   'track-cue':{file:'index.html',title:'MAUNN TRACK CUE',backgroundColor:'#7a2127',width:1440,height:940,minWidth:900,minHeight:650},
   'production-tools':{file:'production-tools.html',title:'MAUNN PRODUCTION TOOLS',backgroundColor:'#11131a',width:1500,height:980,minWidth:1050,minHeight:700},
   'social-center':{file:'social-center.html',title:'MAUNN SOCIAL CENTER',backgroundColor:'#11131a',width:1480,height:960,minWidth:1000,minHeight:700},
   forum:{file:'forum.html',title:'MAUNN FORUM · ADMIN PREVIEW',backgroundColor:'#101116',width:1480,height:960,minWidth:1000,minHeight:700}
  };
  const config=configs[String(choice||'')];
  if(!config)throw new Error('Unknown MAUNN workspace.');
  if(choice==='forum'){
   const access=await verifyCurrentAdmin();
   if(!access.ok)throw new Error(access.message);
  }else if(choice!=='login'){
   const access=await verifyCurrentAccount();
   if(!access.ok)throw new Error(access.message);
  }
  const current=BrowserWindow.fromWebContents(event.sender);
  const next=createAppWindow(config.file,config.title,config.backgroundColor,config.width,config.height,config.minWidth,config.minHeight,false);
  mainWindow=next;
  await new Promise(resolve=>next.once('ready-to-show',resolve));
  if(current&&!current.isDestroyed()){
   await new Promise(resolve=>setTimeout(resolve,180));
   current.close();
  }
  return {ok:true};
 });
 ipcMain.handle('launcher:open-url',async(_event,url)=>{
  const value=String(url||'');
  if(!value.startsWith('https://'))throw new Error('Only secure https links can be opened.');
  await shell.openExternal(value);
  return {ok:true};
 });
 ipcMain.handle('production:save-midi',async(event,payload={})=>{
  const filename=String(payload.filename||'MAUNN-Original-Composition.mid').replace(/[^A-Za-z0-9._ -]/g,'_').slice(0,100);
  const encoded=String(payload.dataBase64||'');
  if(!encoded||encoded.length>12000000||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))throw new Error('The MIDI data is invalid or too large.');
  const bytes=Buffer.from(encoded,'base64');
  if(!bytes.length||bytes.length>8*1024*1024)throw new Error('The MIDI file is empty or too large.');
  if(bytes.toString('ascii',0,4)!=='MThd')throw new Error('The generated file is not a valid MIDI file.');
  const parent=BrowserWindow.fromWebContents(event.sender);
  const saved=await dialog.showSaveDialog(parent||mainWindow,{title:'Save MIDI file',defaultPath:filename,filters:[{name:'MIDI files',extensions:['mid','midi']}]});
  if(saved.canceled||!saved.filePath)return {canceled:true};
  await fsp.writeFile(saved.filePath,bytes);
  return {ok:true,filePath:saved.filePath};
 });
 createWindow();
 // Updates are checked after authentication on every login (including remembered sessions).
 // Automatically check the newest 100 messages once on launch, then every minute.
 const autoImport=async()=>{try{const result=await importDiscordChannel(100);if(result.items.length){for(const win of BrowserWindow.getAllWindows())win.webContents.send('discord:auto-imported',result)}}catch(err){for(const win of BrowserWindow.getAllWindows())win.webContents.send('discord:auto-error',err.message||'Automatic Discord import failed')}};
 setTimeout(autoImport,8000);autoImportTimer=setInterval(autoImport,60000);
 // Re-check account and ban status while a MAUNN workspace is open.
 let accountCheckRunning=false;
 setInterval(async()=>{
  if(accountCheckRunning)return;
  const workspaces=BrowserWindow.getAllWindows().filter(win=>!win.isDestroyed()&&win.getTitle()!=='MAUNN ACCOUNT');
  if(!workspaces.length)return;
  accountCheckRunning=true;
  try{
   const access=await verifyCurrentAccount();
   if(access.code==='banned'||access.code==='signed-out'){
    workspaces.forEach(win=>{if(!win.isDestroyed())win.close()});
    if(!BrowserWindow.getAllWindows().some(win=>!win.isDestroyed()&&win.getTitle()==='MAUNN ACCOUNT'))createWindow();
   }
  }catch{
   // Network and temporary service errors must not force users back to login.
  }finally{
   accountCheckRunning=false;
  }
 },30000);
 app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow()});
});
app.on('before-quit',()=>{stopTwitchClient()});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
