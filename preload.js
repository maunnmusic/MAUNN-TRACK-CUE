const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('maunnWindowControls',{
 minimize:()=>ipcRenderer.invoke('window-controls:minimize'),
 toggleMaximize:()=>ipcRenderer.invoke('window-controls:toggle-maximize'),
 close:()=>ipcRenderer.invoke('window-controls:close'),
 isMaximized:()=>ipcRenderer.invoke('window-controls:is-maximized'),
 onState:callback=>ipcRenderer.on('window-controls:state',(_event,state)=>callback(state))
});

window.addEventListener('DOMContentLoaded',()=>{
 if(document.getElementById('maunnCustomTitlebar'))return;
 const root=document.documentElement;
 const vars=getComputedStyle(root);
 const accent=(vars.getPropertyValue('--accent').trim()||vars.getPropertyValue('--purple').trim()||vars.getPropertyValue('--green').trim()||'#dbcdb3');
 const title=(document.title||'MAUNN').replace(/^MAUNN\s*/i,'').trim()||'APP CENTER';
 const style=document.createElement('style');
 style.id='maunnCustomTitlebarStyles';
 style.textContent=`
  :root{--maunn-titlebar-height:42px;--maunn-titlebar-accent:${accent}}
  body{padding-top:var(--maunn-titlebar-height)!important;min-height:calc(100vh - var(--maunn-titlebar-height))!important}
  body>.top,body>.focus-sticky-header,body>header{position:relative!important;top:auto!important;z-index:10!important}
  #maunnCustomTitlebar{position:fixed;inset:0 0 auto 0;height:var(--maunn-titlebar-height);z-index:2147483647;display:flex;align-items:center;gap:11px;padding:0 9px 0 13px;background:linear-gradient(105deg,#0b0d13f7,#171923f5 55%,#0c0e14f7);border-bottom:1px solid color-mix(in srgb,var(--maunn-titlebar-accent) 34%,transparent);box-shadow:0 5px 20px #0003,inset 0 1px #ffffff08;backdrop-filter:blur(18px);color:#e8eaf0;font:12px/1.2 "Segoe UI",Arial,sans-serif;user-select:none;-webkit-app-region:drag}
  #maunnCustomTitlebar .maunn-titlebar-drag{display:flex;align-items:center;gap:10px;min-width:0;flex:1;height:100%;-webkit-app-region:drag}
  #maunnCustomTitlebar .maunn-titlebar-mark{width:24px;height:24px;flex:0 0 24px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--maunn-titlebar-accent) 72%,transparent);border-radius:5px;color:var(--maunn-titlebar-accent);font:800 13px/1 "Segoe UI",Arial,sans-serif;letter-spacing:-.08em;text-shadow:0 0 12px color-mix(in srgb,var(--maunn-titlebar-accent) 50%,transparent);background:color-mix(in srgb,var(--maunn-titlebar-accent) 9%,#101219)}
  #maunnCustomTitlebar .maunn-titlebar-brand{font-weight:800;letter-spacing:.16em;font-size:10px;color:#f0f1f5;white-space:nowrap}
  #maunnCustomTitlebar .maunn-titlebar-separator{height:18px;width:1px;background:#ffffff20;flex:0 0 1px}
  #maunnCustomTitlebar .maunn-titlebar-page{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#aeb3c1;font-size:10px;letter-spacing:.09em;text-transform:uppercase}
  #maunnCustomTitlebar .maunn-titlebar-controls{position:relative;z-index:3;display:flex;align-items:stretch;height:100%;gap:2px;pointer-events:auto;-webkit-app-region:no-drag}
  #maunnCustomTitlebar .maunn-window-btn{position:relative;z-index:2;pointer-events:auto;width:43px;height:100%;padding:0!important;margin:0!important;display:grid;place-items:center;border:0!important;border-radius:0!important;background:transparent!important;color:#bfc3ce!important;box-shadow:none!important;transform:none!important;filter:none!important;cursor:pointer;-webkit-app-region:no-drag}
  #maunnCustomTitlebar .maunn-window-btn:hover{background:#ffffff12!important;color:#fff!important}
  #maunnCustomTitlebar .maunn-window-btn:active{background:#ffffff1c!important}
  #maunnCustomTitlebar .maunn-window-btn svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.35;stroke-linecap:round;stroke-linejoin:round}
  #maunnCustomTitlebar .maunn-window-btn.close:hover{background:#e5484d!important;color:#fff!important}
  #maunnCustomTitlebar .maunn-window-btn.close:active{background:#bd3036!important}
  #maunnCustomTitlebar .maunn-window-btn:focus-visible{outline:1px solid var(--maunn-titlebar-accent);outline-offset:-3px}
  @media(prefers-reduced-motion:no-preference){#maunnCustomTitlebar .maunn-window-btn{transition:background .16s ease,color .16s ease}}
 `;
 document.head.appendChild(style);
 const bar=document.createElement('div');
 bar.id='maunnCustomTitlebar';
 bar.innerHTML='<div class="maunn-titlebar-drag" title="Double-click to maximize or restore"><span class="maunn-titlebar-mark">M</span><span class="maunn-titlebar-brand">MAUNN</span><span class="maunn-titlebar-separator"></span><span class="maunn-titlebar-page"></span></div><div class="maunn-titlebar-controls"><button class="maunn-window-btn minimize" type="button" aria-label="Minimize" title="Minimize"><svg viewBox="0 0 16 16"><path d="M3 8.5h10"/></svg></button><button class="maunn-window-btn maximize" type="button" aria-label="Maximize" title="Maximize"><svg viewBox="0 0 16 16"><rect x="3.25" y="3.25" width="9.5" height="9.5" rx=".6"/></svg></button><button class="maunn-window-btn close" type="button" aria-label="Close" title="Close"><svg viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></div>';
 bar.querySelector('.maunn-titlebar-page').textContent=title;
 document.body.prepend(bar);
 const maxButton=bar.querySelector('.maximize');
 const updateState=maximized=>{
  bar.dataset.maximized=maximized?'true':'false';
  maxButton.setAttribute('aria-label',maximized?'Restore':'Maximize');
  maxButton.title=maximized?'Restore':'Maximize';
  maxButton.innerHTML=maximized?'<svg viewBox="0 0 16 16"><path d="M5.25 3.25h7.5v7.5"/><rect x="3.25" y="5.25" width="7.5" height="7.5" rx=".6"/></svg>':'<svg viewBox="0 0 16 16"><rect x="3.25" y="3.25" width="9.5" height="9.5" rx=".6"/></svg>';
 };
 bar.querySelector('.minimize').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();window.maunnWindowControls.minimize().catch(()=>{});});
 maxButton.addEventListener('click',async event=>{event.preventDefault();event.stopPropagation();try{const state=await window.maunnWindowControls.toggleMaximize();updateState(!!state.maximized)}catch{}});
 bar.querySelector('.close').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();window.maunnWindowControls.close().catch(()=>{});});
 bar.querySelector('.maunn-titlebar-drag').addEventListener('dblclick',async event=>{event.preventDefault();try{const state=await window.maunnWindowControls.toggleMaximize();updateState(!!state.maximized)}catch{}});
 window.maunnWindowControls.isMaximized().then(updateState).catch(()=>{});
 window.maunnWindowControls.onState(state=>updateState(!!state.maximized));
});

contextBridge.exposeInMainWorld('maunnDiscord',{
 getSettings:()=>ipcRenderer.invoke('discord:get-settings'),
 saveSettings:settings=>ipcRenderer.invoke('discord:save-settings',settings),
 importChannel:()=>ipcRenderer.invoke('discord:import'),
 onAutoImported:callback=>ipcRenderer.on('discord:auto-imported',(_event,result)=>callback(result)),
 onAutoError:callback=>ipcRenderer.on('discord:auto-error',(_event,message)=>callback(message))
});

contextBridge.exposeInMainWorld('maunnTwitch',{
 openChat:()=>ipcRenderer.invoke('twitch:open-chat'),
 getSettings:()=>ipcRenderer.invoke('twitch:get-settings'),
 saveSettings:settings=>ipcRenderer.invoke('twitch:save-settings',settings),
 connect:options=>ipcRenderer.invoke('twitch:connect',options||{}),
 disconnect:()=>ipcRenderer.invoke('twitch:disconnect'),
 onSoundCloud:callback=>ipcRenderer.on('twitch:soundcloud',(_event,data)=>callback(data)),
 onStatus:callback=>ipcRenderer.on('twitch:status',(_event,data)=>callback(data))
});

contextBridge.exposeInMainWorld('maunnUpdater',{
 getVersion:()=>ipcRenderer.invoke('updater:get-version'),
 getStatus:()=>ipcRenderer.invoke('updater:get-status'),
 check:()=>ipcRenderer.invoke('updater:check'),
 install:()=>ipcRenderer.invoke('updater:install'),
 onStatus:callback=>ipcRenderer.on('updater:status',(_event,data)=>callback(data))
});


contextBridge.exposeInMainWorld('maunnLauncher',{
 openApp:choice=>ipcRenderer.invoke('launcher:open-app',choice),
 openUrl:url=>ipcRenderer.invoke('launcher:open-url',url)
});
contextBridge.exposeInMainWorld('maunnProduction',{
 saveMidi:payload=>ipcRenderer.invoke('production:save-midi',payload)
});


contextBridge.exposeInMainWorld('maunnAuthStorage',{
 getRemember:()=>ipcRenderer.invoke('auth-storage:get-remember'),
 setRemember:value=>ipcRenderer.invoke('auth-storage:set-remember',!!value),
 getItem:()=>ipcRenderer.invoke('auth-storage:get'),
 setItem:(_key,value)=>ipcRenderer.invoke('auth-storage:set',value),
 removeItem:()=>ipcRenderer.invoke('auth-storage:remove')
});
