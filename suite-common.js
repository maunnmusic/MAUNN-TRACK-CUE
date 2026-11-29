(function(){
  'use strict';
  if (window.__maunnSuiteLoaded) return;
  window.__maunnSuiteLoaded = true;
  const cfg = window.MAUNN_SUPABASE_CONFIG || {};
  const $ = id => document.getElementById(id);
  const safeText = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const validUrl = (raw, domain) => {
    const text = String(raw || '').trim();
    if (!text) return '';
    let url;
    try { url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text); } catch { throw new Error('Enter a valid ' + domain + ' profile link.'); }
    const host = url.hostname.toLowerCase().replace(/^www\./,'');
    if (!(host === domain || host.endsWith('.' + domain)) || url.protocol !== 'https:') throw new Error('Only secure ' + domain + ' links are allowed.');
    return url.href;
  };
  const css = `
  @font-face{font-family:"Granse";src:url("Granse-Regular.ttf") format("truetype");font-weight:400;font-display:swap}
  @font-face{font-family:"Granse";src:url("Granse-Bold.ttf") format("truetype");font-weight:700;font-display:swap}
  .maunn-suite-toolbar{position:fixed;right:18px;bottom:18px;z-index:8000;display:flex;gap:7px;align-items:center;font:12px "Granse",sans-serif}
  .maunn-suite-tool{position:relative;border:1px solid #ffffff35;border-radius:9px;background:#171a24ed;color:#f2f3f7;padding:10px 13px;font:700 10px "Granse",sans-serif;letter-spacing:.05em;cursor:pointer;box-shadow:0 6px 22px #0008;backdrop-filter:blur(12px)}
  .maunn-suite-tool:hover{border-color:#daccb2;filter:brightness(1.12)}
  #maunnSuiteUpdates:disabled{opacity:.65;cursor:wait}
  .maunn-suite-dot{position:absolute;right:-4px;top:-4px;width:10px;height:10px;border-radius:50%;background:#ff4b5f;border:2px solid #11141c}
  .maunn-suite-count{display:inline-grid;place-items:center;min-width:16px;height:16px;padding:0 4px;border-radius:20px;background:#ed4058;color:white;font-size:9px;margin-left:5px}
  .maunn-suite-overlay{position:fixed;inset:0;z-index:8500;background:#05060bcc;display:none;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(8px);font:13px/1.5 "Granse",sans-serif}

  .maunn-suite-overlay.open{display:flex}
  #maunnSuiteNotificationsOverlay,#maunnSuiteAnnouncementOverlay{background:transparent;backdrop-filter:none;pointer-events:none;align-items:flex-start;justify-content:flex-end;padding:78px 20px 20px}
  #maunnSuiteNotificationsOverlay .maunn-suite-modal,#maunnSuiteAnnouncementOverlay .maunn-suite-modal{pointer-events:auto;width:min(410px,calc(100vw - 36px));max-height:calc(100vh - 105px);border-color:#ffffff44;box-shadow:0 18px 58px #000c;animation:maunn-card-in .25s ease}
  @keyframes maunn-card-in{from{opacity:0;transform:translateY(-9px) translateX(8px)}to{opacity:1;transform:none}}
  .maunn-suite-popcard{position:fixed;right:20px;top:78px;z-index:8750;width:min(390px,calc(100vw - 40px));padding:14px 16px;background:linear-gradient(145deg,#292d3b,#181c27);border:1px solid #ffffff35;border-radius:12px;box-shadow:0 16px 46px #000b;color:#f4f5f8;font:12px/1.45 "Granse",sans-serif;display:none;cursor:pointer}
  .maunn-suite-popcard.open{display:block;animation:maunn-card-in .25s ease}
  .maunn-suite-popcard strong{display:block;font-size:12px;margin-bottom:4px}
  .maunn-suite-popcard span{display:block;color:#b9c0ce;font-size:10px}
  .maunn-suite-updatecard{position:fixed;right:20px;top:78px;z-index:8720;width:min(390px,calc(100vw - 40px));padding:14px 16px;background:linear-gradient(145deg,#283c32,#17251e);border:1px solid #62d98a88;border-radius:12px;box-shadow:0 16px 46px #000b;color:#f4fff6;font:12px/1.45 "Granse",sans-serif;display:none;cursor:pointer}
  .maunn-suite-updatecard.open{display:block;animation:maunn-card-in .25s ease}
  .maunn-suite-updatecard strong{display:block;font-size:12px;margin-bottom:4px}
  .maunn-suite-updatecard span{display:block;color:#c1e9cb;font-size:10px}
  .maunn-online-count{display:inline-flex;align-items:center;gap:7px;margin:0 0 12px;color:#66e992;font:700 10px "Granse",sans-serif;letter-spacing:.08em;text-shadow:0 0 12px #66e99266}
  .maunn-online-indicator{width:7px;height:7px;border-radius:50%;background:#47e37c;box-shadow:0 0 9px #47e37caa}

  .maunn-suite-modal{width:min(680px,100%);max-height:min(86vh,820px);overflow:auto;background:linear-gradient(150deg,#252833,#151821);border:1px solid #ffffff30;border-radius:16px;padding:23px;box-shadow:0 24px 90px #000b;color:#f0f1f5}
  .maunn-suite-modal h2{font:700 19px "Granse",sans-serif;margin:0 0 5px}
  .maunn-suite-muted{color:#9da4b3;font-size:11px}
  .maunn-suite-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:14px 0}
  .maunn-suite-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
  .maunn-suite-btn{border:1px solid #ffffff35;border-radius:7px;padding:9px 13px;background:#303542;color:#f3f4f7;font:700 10px "Granse",sans-serif;cursor:pointer}
  .maunn-suite-btn.primary{background:#daccb2;color:#281a1e;border-color:#daccb2}
  .maunn-suite-btn:disabled{opacity:.5;cursor:wait}
  .maunn-suite-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .maunn-suite-field{display:flex;flex-direction:column;gap:5px;margin:9px 0;min-width:0}
  .maunn-suite-field.full{grid-column:1/-1}
  .maunn-suite-field label{font-size:9px;letter-spacing:.1em;color:#c2c6d0;font-weight:700}
  .maunn-suite-field input,.maunn-suite-field textarea{width:100%;border:1px solid #ffffff28;border-radius:7px;padding:10px;background:#0e1119;color:#f3f4f8;font:12px "Granse",sans-serif;outline:none}
  .maunn-suite-field textarea{resize:vertical;min-height:76px}
  .maunn-suite-id{overflow-wrap:anywhere;border:1px solid #ffffff1a;border-radius:7px;padding:9px;background:#0e1119;font-size:10px;color:#c5b6e7}
  .maunn-suite-notice{border:1px solid #ffffff1c;border-radius:9px;padding:12px;background:#11151f;margin:8px 0}
  .maunn-suite-notice.unread{border-color:#ff536d88;background:#351e29}
  .maunn-suite-notice-title{font-weight:700;font-size:12px}
  .maunn-suite-notice-body{white-space:pre-wrap;color:#c1c5d0;font-size:11px;margin-top:4px}
  .maunn-suite-notice-meta{color:#858c9b;font-size:9px;margin-top:5px}
  .maunn-suite-card-alert{display:inline-flex;align-items:center;gap:6px;border:1px solid #ff536d66;background:#411d2b;color:#ffc1cb;border-radius:18px;padding:5px 9px;font-size:9px;font-weight:700;margin:0 0 10px}
  .maunn-suite-toast{position:fixed;right:20px;bottom:70px;z-index:8600;max-width:min(380px,calc(100vw - 40px));padding:12px 15px;background:#252a36;border:1px solid #ffffff30;border-radius:10px;color:#f4f5f8;font:12px "Granse",sans-serif;box-shadow:0 10px 35px #0009;display:none}
  .maunn-suite-toast.open{display:block}
  @media(max-width:560px){.maunn-suite-grid{grid-template-columns:1fr}.maunn-suite-field.full{grid-column:auto}.maunn-suite-toolbar{right:9px;bottom:9px}.maunn-suite-tool{padding:9px}.maunn-suite-modal{padding:16px}}
  `;
  const style = document.createElement('style'); style.id='maunnSuiteStyle'; style.textContent=css; document.head.appendChild(style);
  document.body.insertAdjacentHTML('beforeend', `
    <div class="maunn-suite-toolbar" id="maunnSuiteToolbar">
      <button class="maunn-suite-tool" id="maunnSuiteAccount" type="button" hidden>ACCOUNT SETTINGS</button>
      <button class="maunn-suite-tool" id="maunnSuiteNotifications" type="button" hidden>NOTIFICATIONS<span id="maunnSuiteCount" class="maunn-suite-count" hidden>0</span><i id="maunnSuiteDot" class="maunn-suite-dot" hidden></i></button>
      <button class="maunn-suite-tool" id="maunnSuiteUpdates" type="button">CHECK UPDATES</button>
    </div>
    <div class="maunn-suite-overlay" id="maunnSuiteAccountOverlay">
      <section class="maunn-suite-modal">
        <div class="maunn-suite-row"><div><h2>ACCOUNT SETTINGS</h2><div class="maunn-suite-muted">Your MAUNN account and public profile details.</div></div><button class="maunn-suite-btn" data-close-suite="account">CLOSE</button></div>
        <div class="maunn-suite-row"><strong id="maunnSuiteAccountName">MAUNN MEMBER</strong><span class="maunn-suite-muted" id="maunnSuiteAccountEmail"></span></div>
        <div class="maunn-suite-field full"><label>USER ID · PRIVATE ACCOUNT IDENTIFIER</label><div class="maunn-suite-id" id="maunnSuiteUserId">Loading…</div></div>
        <div class="maunn-suite-grid">
          <div class="maunn-suite-field full"><label>PROFILE LOGO (PNG, JPG OR WEBP · MAX 3 MB)</label><input id="maunnSuiteAvatar" type="file" accept="image/png,image/jpeg,image/webp"></div>
          <div class="maunn-suite-field full"><label>PROFILE DESCRIPTION (MAX 280 CHARACTERS)</label><textarea id="maunnSuiteDescription" maxlength="280" placeholder="Tell the MAUNN community about yourself…"></textarea></div>
          <div class="maunn-suite-field"><label>SOUNDCLOUD PROFILE</label><input id="maunnSuiteSoundCloud" placeholder="https://soundcloud.com/username"></div>
          <div class="maunn-suite-field"><label>SPOTIFY PROFILE</label><input id="maunnSuiteSpotify" placeholder="https://open.spotify.com/user/..."></div>
          <div class="maunn-suite-field"><label>TWITCH PROFILE</label><input id="maunnSuiteTwitch" placeholder="https://twitch.tv/username"></div>
          <div class="maunn-suite-field full"><label><input id="maunnSuiteSoundEnabled" type="checkbox" checked style="width:auto;margin-right:7px">PLAY A SOUND FOR NEW NOTIFICATIONS</label><div class="maunn-suite-muted">Controls notification sounds in every MAUNN app on this account.</div></div>
        </div>
        <div class="maunn-suite-actions"><button class="maunn-suite-btn primary" id="maunnSuiteSaveProfile">SAVE PROFILE</button><button class="maunn-suite-btn" id="maunnSuiteOpenSocial">OPEN SOCIAL CENTER</button><button class="maunn-suite-btn" id="maunnSuiteLogout">LOG OUT</button></div>
        <div class="maunn-suite-muted" id="maunnSuiteAccountStatus" role="status"></div>
      </section>
    </div>
    <div class="maunn-suite-overlay" id="maunnSuiteNotificationsOverlay">
      <section class="maunn-suite-modal">
        <div class="maunn-suite-row"><div><h2>NOTIFICATIONS</h2><div class="maunn-suite-muted">Friend requests, direct messages and MAUNN announcements.</div></div><button class="maunn-suite-btn" data-close-suite="notifications">CLOSE</button></div>
        <div id="maunnSuiteNoticeList"><div class="maunn-suite-muted">Loading notifications…</div></div>
        <div class="maunn-suite-actions"><button class="maunn-suite-btn" id="maunnSuiteMarkAll">MARK ALL AS READ</button><button class="maunn-suite-btn" id="maunnSuiteViewSocial">OPEN SOCIAL CENTER</button></div>
      </section>
    </div>
    <div class="maunn-suite-overlay" id="maunnSuiteAnnouncementOverlay">
      <section class="maunn-suite-modal">
        <div class="maunn-suite-muted">MAUNN COMMUNITY ANNOUNCEMENT</div>
        <h2 id="maunnSuiteAnnouncementTitle">Announcement</h2>
        <div class="maunn-suite-notice-body" id="maunnSuiteAnnouncementBody"></div>
        <div class="maunn-suite-actions"><button class="maunn-suite-btn primary" id="maunnSuiteAnnouncementRead">GOT IT</button></div>
      </section>
    </div>
    <div class="maunn-suite-toast" id="maunnSuiteToast"></div>
    <div class="maunn-suite-popcard" id="maunnSuiteNewNotice" role="status"><strong id="maunnSuiteNewNoticeTitle">NEW NOTIFICATION</strong><span id="maunnSuiteNewNoticeBody"></span></div>
    <div class="maunn-suite-updatecard" id="maunnSuiteUpdateCard" role="status"><strong id="maunnSuiteUpdateTitle">MAUNN UPDATE READY</strong><span id="maunnSuiteUpdateBody">A new version is ready to install. Click to install it.</span></div>
  `);
  function openOverlay(id){$(id)?.classList.add('open')}
  function closeOverlay(id){$(id)?.classList.remove('open')}
  document.querySelectorAll('[data-close-suite]').forEach(b=>b.addEventListener('click',()=>closeOverlay(b.dataset.closeSuite==='account'?'maunnSuiteAccountOverlay':'maunnSuiteNotificationsOverlay')));
  ['maunnSuiteAccountOverlay','maunnSuiteNotificationsOverlay','maunnSuiteAnnouncementOverlay'].forEach(id=>$(id).addEventListener('click',e=>{if(e.target.id===id)closeOverlay(id)}));
  function toast(message){const el=$('maunnSuiteToast');el.textContent=message;el.classList.add('open');clearTimeout(el._timer);el._timer=setTimeout(()=>el.classList.remove('open'),5000);}
  let notificationAudioContext=null;
  document.addEventListener('pointerdown',()=>{
    try{
      const AudioCtx=window.AudioContext||window.webkitAudioContext;
      if(AudioCtx&&!notificationAudioContext)notificationAudioContext=new AudioCtx();
      if(notificationAudioContext?.state==='suspended')notificationAudioContext.resume().catch(()=>{});
    }catch{}
  },{once:true});
  function playNotificationSound(){
    if(currentProfile?.notification_sound_enabled===false)return;
    try{
      const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;
      if(!notificationAudioContext)notificationAudioContext=new AudioCtx();
      const play=()=>{
        const context=notificationAudioContext,now=context.currentTime;
        [740,980].forEach((frequency,index)=>{
          const oscillator=context.createOscillator(),gain=context.createGain();
          oscillator.type='sine';oscillator.frequency.value=frequency;
          gain.gain.setValueAtTime(.0001,now+index*.13);
          gain.gain.exponentialRampToValueAtTime(.055,now+index*.13+.025);
          gain.gain.exponentialRampToValueAtTime(.0001,now+index*.13+.18);
          oscillator.connect(gain);gain.connect(context.destination);
          oscillator.start(now+index*.13);oscillator.stop(now+index*.13+.19);
        });
      };
      if(notificationAudioContext.state==='suspended')notificationAudioContext.resume().then(play).catch(()=>{});
      else play();
    }catch{}
  }
  function showNoticeCard(item){
    $('maunnSuiteNewNoticeTitle').textContent=item.title||'NEW NOTIFICATION';
    $('maunnSuiteNewNoticeBody').textContent=item.body||'You have a new MAUNN notification.';
    $('maunnSuiteNewNotice').classList.add('open');
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('maunnSuiteNewNotice').classList.remove('open'),6500);
  }
  let client=null, currentUser=null, currentProfile=null, notifications=[], notificationChannel=null, announcementNotification=null, updateReady=false, initialNotificationsLoaded=false;
  const knownNotificationIds=new Set();
  let noticeTimer=null;
  function getClient(){
    if(client)return client;
    if(!window.supabase?.createClient||!isConfigured())return null;
    client=window.supabase.createClient(cfg.url,cfg.publishableKey,{auth:{storage:{getItem:()=>window.maunnAuthStorage.getItem(),setItem:(_k,v)=>window.maunnAuthStorage.setItem(_k,v),removeItem:()=>window.maunnAuthStorage.removeItem()},storageKey:'maunn-app-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
    window.maunnSuiteClient=client;
    return client;
  }
  function isConfigured(){return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(cfg.url||''))&&String(cfg.publishableKey||'').startsWith('sb_publishable_')}
  async function refreshIdentity(){
    const c=getClient();if(!c)return null;
    const {data:{session},error}=await c.auth.getSession();if(error)throw error;
    currentUser=session?.user||null;
    $('maunnSuiteAccount').hidden=!currentUser;
    $('maunnSuiteNotifications').hidden=!currentUser;
    if(currentUser){
      const {data,error:profileError}=await c.from('profiles').select('id,username,avatar_url,description,soundcloud_url,spotify_url,twitch_url,notification_sound_enabled,is_admin').eq('id',currentUser.id).maybeSingle();
      if(profileError)throw profileError;
      currentProfile=data||null;
    }else{
      currentProfile=null;
    }
    const forumCard=$('forumCard');
    if(forumCard)forumCard.hidden=currentProfile?.is_admin!==true;
    return currentUser;
  }
  async function openAccountSettings(){
    try{
      if(!currentUser)await refreshIdentity();
      if(!currentUser){toast('Sign in to manage your MAUNN account.');return}
      $('maunnSuiteUserId').textContent=currentUser.id;
      $('maunnSuiteAccountEmail').textContent=currentUser.email||'';
      $('maunnSuiteAccountName').textContent=(currentProfile?.username||currentUser.email||'MAUNN MEMBER').toUpperCase();
      $('maunnSuiteDescription').value=currentProfile?.description||'';
      $('maunnSuiteSoundCloud').value=currentProfile?.soundcloud_url||'';
      $('maunnSuiteSpotify').value=currentProfile?.spotify_url||'';
      $('maunnSuiteTwitch').value=currentProfile?.twitch_url||'';
      $('maunnSuiteSoundEnabled').checked=currentProfile?.notification_sound_enabled!==false;
      $('maunnSuiteAvatar').value='';
      $('maunnSuiteAccountStatus').textContent='';
      openOverlay('maunnSuiteAccountOverlay');
    }catch(error){toast(error.message||'Could not load account settings.')}
  }
  async function saveProfile(){
    const c=getClient();if(!c||!currentUser)return;
    const button=$('maunnSuiteSaveProfile');button.disabled=true;
    try{
      let avatarUrl=currentProfile?.avatar_url||'';
      const file=$('maunnSuiteAvatar').files?.[0];
      if(file){
        if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>3*1024*1024)throw new Error('Choose a PNG, JPG or WEBP logo no larger than 3 MB.');
        const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
        const path=currentUser.id+'/'+crypto.randomUUID()+'.'+ext;
        const {error:uploadError}=await c.storage.from('profile-logos').upload(path,file,{contentType:file.type,upsert:false});
        if(uploadError)throw uploadError;
        avatarUrl=c.storage.from('profile-logos').getPublicUrl(path).data.publicUrl;
      }
      const payload={
        avatar_url:avatarUrl,
        description:$('maunnSuiteDescription').value.trim().slice(0,280),
        soundcloud_url:validUrl($('maunnSuiteSoundCloud').value,'soundcloud.com'),
        spotify_url:validUrl($('maunnSuiteSpotify').value,'spotify.com'),
        twitch_url:validUrl($('maunnSuiteTwitch').value,'twitch.tv'),
        notification_sound_enabled:$('maunnSuiteSoundEnabled').checked
      };
      const {data,error}=await c.from('profiles').update(payload).eq('id',currentUser.id).select('id,username,avatar_url,description,soundcloud_url,spotify_url,twitch_url,notification_sound_enabled').single();
      if(error)throw error;
      currentProfile=data;
      $('maunnSuiteAccountStatus').textContent='Profile saved successfully.';
      $('maunnSuiteAccountStatus').style.color='#91e4ad';
      document.dispatchEvent(new CustomEvent('maunn:profile-updated',{detail:data}));
      toast('Your MAUNN profile has been updated.');
    }catch(error){$('maunnSuiteAccountStatus').textContent=error.message||'Could not save your profile.';$('maunnSuiteAccountStatus').style.color='#ff9b9b'}
    finally{button.disabled=false}
  }
  async function loadNotifications(){
    const c=getClient();if(!c||!currentUser)return;
    try{
      const {data,error}=await c.from('user_notifications').select('id,actor_id,notification_type,title,body,entity_id,created_at,read_at').eq('recipient_id',currentUser.id).order('created_at',{ascending:false}).limit(60);
      if(error)throw error;
      notifications=data||[];
      const newItems=initialNotificationsLoaded?notifications.filter(n=>!knownNotificationIds.has(n.id)&&!n.read_at):[];
      notifications.forEach(n=>knownNotificationIds.add(n.id));
      if(initialNotificationsLoaded&&newItems.length){
        if(newItems[0].notification_type!=='announcement')showNoticeCard(newItems[0]);
        playNotificationSound();
      }
      initialNotificationsLoaded=true;
      renderNotificationState();
      renderNotificationList();
      const freshAnnouncements=notifications.filter(n=>n.notification_type==='announcement'&&!n.read_at);
      if(freshAnnouncements.length && !$('maunnSuiteAnnouncementOverlay').classList.contains('open')){
        announcementNotification=freshAnnouncements[0];
        $('maunnSuiteAnnouncementTitle').textContent=announcementNotification.title;
        $('maunnSuiteAnnouncementBody').textContent=announcementNotification.body;
        openOverlay('maunnSuiteAnnouncementOverlay');
      }
    }catch(error){
      console.warn('[MAUNN] Notification service unavailable:',error.message||error);
    }
  }
  function renderNotificationState(){
    const unread=notifications.filter(n=>!n.read_at);
    $('maunnSuiteCount').textContent=unread.length>99?'99+':String(unread.length);
    $('maunnSuiteCount').hidden=unread.length===0;
    $('maunnSuiteDot').hidden=unread.length===0;
    const requests=unread.filter(n=>n.notification_type==='friend_request').length;
    const messages=unread.filter(n=>n.notification_type==='direct_message').length;
    const friendTab=document.querySelector('.tab[data-tab="friends"]');
    const dmTab=document.querySelector('.tab[data-tab="direct"]');
    if(friendTab){let dot=friendTab.querySelector('.unread-dot');if(dot)dot.classList.toggle('hidden',requests===0);if(!dot&&requests){dot=document.createElement('i');dot.className='unread-dot';friendTab.appendChild(dot)}}
    if(dmTab){let dot=dmTab.querySelector('.unread-dot');if(dot)dot.classList.toggle('hidden',messages===0);if(!dot&&messages){dot=document.createElement('i');dot.className='unread-dot';dmTab.appendChild(dot)}}
    const card=document.querySelector('.social-card');
    if(card){
      let alert=card.querySelector('.maunn-suite-card-alert');
      if(unread.length){
        if(!alert){alert=document.createElement('div');alert.className='maunn-suite-card-alert';const h=card.querySelector('.app-name');if(h)h.insertAdjacentElement('afterend',alert);}
        alert.textContent=unread.length+' NEW SOCIAL NOTIFICATION'+(unread.length===1?'':'S');
      }else if(alert)alert.remove();
    }
  }
  function renderNotificationList(){
    const target=$('maunnSuiteNoticeList');
    if(!notifications.length){target.innerHTML='<div class="maunn-suite-muted">You are all caught up. No notifications yet.</div>';return}
    target.innerHTML=notifications.map(n=>'<button type="button" class="maunn-suite-notice '+(!n.read_at?'unread':'')+'" data-suite-notice="'+safeText(n.id)+'" style="display:block;width:100%;text-align:left;color:inherit;cursor:pointer"><div class="maunn-suite-notice-title">'+safeText(n.title)+'</div><div class="maunn-suite-notice-body">'+safeText(n.body)+'</div><div class="maunn-suite-notice-meta">'+safeText(n.notification_type.replace('_',' ').toUpperCase())+' · '+safeText(new Date(n.created_at).toLocaleString())+(!n.read_at?' · UNREAD':'')+'</div></button>').join('');
  }
  async function markNotificationRead(id){
    const c=getClient();const {error}=await c.from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('recipient_id',currentUser.id);
    if(error)throw error;
    notifications=notifications.map(n=>n.id===id?{...n,read_at:new Date().toISOString()}:n);renderNotificationState();renderNotificationList();
  }
  async function openNotifications(){
    await refreshIdentity();await loadNotifications();openOverlay('maunnSuiteNotificationsOverlay');
  }
  $('maunnSuiteAccount').addEventListener('click',openAccountSettings);
  $('maunnSuiteNotifications').addEventListener('click',openNotifications);
  let updateStatusTimer=null;
  function handleUpdaterStatus(data){
    if(!data||!data.state)return;
    const button=$('maunnSuiteUpdates');
    clearTimeout(updateStatusTimer);
    if(data.state==='downloaded'){
      updateReady=true;button.disabled=false;button.textContent='INSTALL UPDATE';button.title=data.message||'';
      $('maunnSuiteUpdateTitle').textContent='MAUNN UPDATE READY';
      $('maunnSuiteUpdateBody').textContent='Version '+(data.availableVersion||'new')+' is downloaded. Click to install and restart MAUNN.';
      $('maunnSuiteUpdateCard').classList.add('open');
    }else if(data.state==='installing'){
      button.disabled=true;button.textContent='RESTARTING…';
    }else if(data.state==='error'){
      updateReady=false;button.disabled=false;button.textContent='UPDATE FAILED';button.title=data.message||'';
      $('maunnSuiteUpdateCard').classList.remove('open');
      if(data.message)toast(data.message);
      updateStatusTimer=setTimeout(()=>{button.textContent='CHECK UPDATES';button.title='';},7000);
    }else if(data.state==='current'){
      updateReady=false;button.disabled=false;button.textContent='UP TO DATE';button.title=data.message||'';
      $('maunnSuiteUpdateCard').classList.remove('open');
      updateStatusTimer=setTimeout(()=>{button.textContent='CHECK UPDATES';button.title='';},4000);
    }else if(data.state==='checking'){
      updateReady=false;button.disabled=true;button.textContent='CHECKING…';button.title=data.message||'';
      $('maunnSuiteUpdateCard').classList.remove('open');
    }else if(data.state==='downloading'){
      updateReady=false;button.disabled=true;button.textContent='DOWNLOADING'+(Number.isFinite(data.percent)?' '+Math.round(data.percent)+'%':'…');
      button.title=data.message||'';
      $('maunnSuiteUpdateTitle').textContent='MAUNN UPDATE FOUND';
      $('maunnSuiteUpdateBody').textContent=data.message||'A new MAUNN version is downloading in the background.';
      $('maunnSuiteUpdateCard').classList.add('open');
    }else if(data.state==='dev'){
      updateReady=false;button.disabled=false;button.textContent='INSTALLED APP ONLY';button.title=data.message||'';
      $('maunnSuiteUpdateCard').classList.remove('open');
      updateStatusTimer=setTimeout(()=>{button.textContent='CHECK UPDATES';button.title='';},5000);
    }else{
      updateReady=false;button.disabled=false;button.textContent='CHECK UPDATES';button.title='';
    }
  }
  $('maunnSuiteUpdates').addEventListener('click',async()=>{
    const button=$('maunnSuiteUpdates');
    if(button.disabled)return;
    if(updateReady){
      try{button.disabled=true;button.textContent='RESTARTING…';await window.maunnUpdater.install()}
      catch(error){handleUpdaterStatus({state:'error',message:error.message||'Could not install the update.'})}
      return;
    }
    if(!window.maunnUpdater){toast('The MAUNN updater is unavailable in this window.');return}
    handleUpdaterStatus({state:'checking',message:'Checking GitHub for updates…'});
    try{
      const result=await window.maunnUpdater.check();
      if(result&&['dev','downloaded','downloading','current'].includes(result.state))handleUpdaterStatus(result);
      else if(result&&result.state==='checked')window.maunnUpdater.getStatus().then(handleUpdaterStatus).catch(()=>{});
    }catch(error){
      handleUpdaterStatus({state:'error',message:error.message||'Could not check for updates.'});
    }
  });
  window.maunnUpdater?.onStatus(handleUpdaterStatus);
  window.maunnUpdater?.getStatus().then(handleUpdaterStatus).catch(error=>console.warn('[MAUNN] Could not restore updater status:',error));
  $('maunnSuiteSaveProfile').addEventListener('click',saveProfile);
  $('maunnSuiteNewNotice').addEventListener('click',()=>{clearTimeout(noticeTimer);$('maunnSuiteNewNotice').classList.remove('open');openNotifications()});
  $('maunnSuiteUpdateCard').addEventListener('click',()=>{
    if(updateReady){$('maunnSuiteUpdates').click();return}
    $('maunnSuiteUpdates').click();
  });
  $('maunnSuiteOpenSocial').addEventListener('click',()=>window.maunnLauncher.openApp('social-center'));
  $('maunnSuiteLogout').addEventListener('click',async()=>{
    try{const c=getClient();if(c)await c.auth.signOut()}catch{}
    await window.maunnAuthStorage.removeItem();
    window.maunnLauncher.openApp('login');
  });
  $('maunnSuiteMarkAll').addEventListener('click',async()=>{
    const unread=notifications.filter(n=>!n.read_at);if(!unread.length)return;
    const ids=unread.map(n=>n.id);
    const {error}=await getClient().from('user_notifications').update({read_at:new Date().toISOString()}).in('id',ids).eq('recipient_id',currentUser.id);
    if(error){toast(error.message);return}
    notifications=notifications.map(n=>({...n,read_at:n.read_at||new Date().toISOString()}));renderNotificationState();renderNotificationList();
  });
  $('maunnSuiteViewSocial').addEventListener('click',()=>window.maunnLauncher.openApp('social-center'));
  $('maunnSuiteAnnouncementRead').addEventListener('click',async()=>{
    if(announcementNotification){try{await markNotificationRead(announcementNotification.id)}catch(e){console.warn(e)}}
    announcementNotification=null;closeOverlay('maunnSuiteAnnouncementOverlay');
    const next=notifications.find(n=>n.notification_type==='announcement'&&!n.read_at);
    if(next){
      announcementNotification=next;
      $('maunnSuiteAnnouncementTitle').textContent=next.title;
      $('maunnSuiteAnnouncementBody').textContent=next.body;
      openOverlay('maunnSuiteAnnouncementOverlay');
    }
  });
  $('maunnSuiteNoticeList').addEventListener('click',async e=>{
    const item=e.target.closest('[data-suite-notice]');if(!item)return;
    const notification=notifications.find(n=>n.id===item.dataset.suiteNotice);if(!notification)return;
    try{await markNotificationRead(notification.id)}catch(error){toast(error.message);return}
    if(notification.notification_type==='friend_request'||notification.notification_type==='direct_message')window.maunnLauncher.openApp('social-center');
    if(notification.notification_type==='announcement') {
      announcementNotification=notification;$('maunnSuiteAnnouncementTitle').textContent=notification.title;$('maunnSuiteAnnouncementBody').textContent=notification.body;openOverlay('maunnSuiteAnnouncementOverlay');
    }
  });
  function installSocialRoute(){
    window.maunnSuiteOpenSocialTab = name => {
      window.maunnLauncher.openApp('social-center');
    };
  }
  async function loadOnlineCount(){
    if(!document.querySelector('.social-card'))return;
    try{
      const c=getClient();if(!c)return;
      const {data,error}=await c.rpc('maunn_online_users');if(error)throw error;
      const card=document.querySelector('.social-card');if(!card)return;
      let count=card.querySelector('.maunn-online-count');
      if(!count){count=document.createElement('div');count.className='maunn-online-count';const desc=card.querySelector('.app-desc');if(desc)desc.insertAdjacentElement('afterend',count);}
      count.innerHTML='<span class="maunn-online-indicator"></span>'+(data||[]).length+' MEMBER'+((data||[]).length===1?'':'S')+' ONLINE';
    }catch(error){console.warn('[MAUNN] Online count unavailable:',error.message||error)}
  }
  async function init(){
    if(!isConfigured()||!window.supabase?.createClient||!window.maunnAuthStorage)return;
    try{
      const u=await refreshIdentity();
      if(u){
        const c=getClient();
        const heartbeat=()=>c.rpc('maunn_presence_heartbeat').then(({error})=>{if(error)console.warn('[MAUNN] Presence heartbeat:',error.message)});
        heartbeat();setInterval(heartbeat,45000);
        await loadNotifications();
        notificationChannel=c.channel('maunn-suite-notifications')
          .on('postgres_changes',{event:'INSERT',schema:'public',table:'user_notifications',filter:'recipient_id=eq.'+u.id},async()=>{await loadNotifications()})
          .subscribe();
      }
      if(document.querySelector('.social-card')){await loadOnlineCount();setInterval(loadOnlineCount,30000)}
    }catch(error){console.warn('[MAUNN] Suite services unavailable:',error.message||error)}
  }
  installSocialRoute();
  init();
  window.maunnSuite={openAccountSettings,openNotifications,refresh:loadNotifications};
})();