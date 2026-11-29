const { contextBridge, ipcRenderer } = require('electron');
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
