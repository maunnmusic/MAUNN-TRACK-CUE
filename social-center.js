'use strict';

const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const setStatus = (id,message,type='') => {
  const el=$(id);if(!el)return;
  el.textContent=message;el.className='status'+(type?' '+type:'');
};
const cfg=window.MAUNN_SUPABASE_CONFIG||{};
let supabaseClient=null,user=null,profile=null,currentFriendId='',isAdmin=false,viewedProfileId=null;
let globalChannel=null,directChannel=null;
const onlineUserIds=new Set();
const storage={
  getItem:()=>window.maunnAuthStorage.getItem(),
  setItem:(_key,value)=>window.maunnAuthStorage.setItem(_key,value),
  removeItem:()=>window.maunnAuthStorage.removeItem()
};
function isConfigured(){
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(cfg.url||''))&&String(cfg.publishableKey||'').startsWith('sb_publishable_');
}
function showTab(name){
  document.querySelectorAll('.tab[data-tab]').forEach(tab=>tab.classList.toggle('active',tab.dataset.tab===name));
  document.querySelectorAll('.panel').forEach(panel=>panel.classList.toggle('active',panel.id==='panel-'+(name==='other-profile'?'profile':name)));
  $('otherProfileTab').classList.toggle('hidden',name!=='other-profile');
  if(name==='all-chat')loadGlobalMessages();
  if(name==='direct')loadDirectMessages();
  if(name==='profile'&&user){viewedProfileId=user.id;viewProfile(user.id);}
  if(name==='other-profile'&&user&&viewedProfileId)viewProfile(viewedProfileId);
  if(name==='online')loadOnlineUsers();
  if(name==='admin'&&isAdmin){loadAdminUsers();loadAnnouncements();}
  if(name==='friends')markNotificationsRead('friend_request');
}
document.querySelectorAll('.tab[data-tab]').forEach(tab=>tab.addEventListener('click',()=>showTab(tab.dataset.tab)));
$('socialHome').addEventListener('click',()=>window.maunnLauncher.openApp('home'));
$('currentUsername').addEventListener('click',()=>showTab('profile'));
$('yourProfileTab').addEventListener('click',()=>showTab('profile'));
$('otherProfileTab').addEventListener('click',()=>showTab('other-profile'));
$('socialLogout').addEventListener('click',async()=>{
  try{await supabaseClient.auth.signOut()}catch{}
  await window.maunnAuthStorage.removeItem();
  window.maunnLauncher.openApp('login');
});

async function guardSession(){
  const {data:{session},error}=await supabaseClient.auth.getSession();
  if(error)throw error;
  if(!session?.user){window.maunnLauncher.openApp('login');return false}
  user=session.user;
  const {data:ban,error:banError}=await supabaseClient.from('app_bans').select('reason').eq('user_id',user.id).maybeSingle();
  if(banError)throw new Error('Social database is not ready. Apply supabase/migrations/20261128_social_center.sql.');
  if(ban){
    await supabaseClient.auth.signOut();await window.maunnAuthStorage.removeItem();
    setStatus('friendsStatus','Your account is suspended: '+ban.reason,'error');
    window.maunnLauncher.openApp('login');return false;
  }
  const {data:profileRow,error:profileError}=await supabaseClient.from('profiles').select('id,username,avatar_url,description,soundcloud_url,spotify_url,twitch_url,is_admin,created_at,notification_sound_enabled').eq('id',user.id).single();
  if(profileError)throw new Error('Your profile could not be loaded. Run the Social Center v2 SQL migration.');
  profile=profileRow;
  isAdmin=!!profile.is_admin;
  $('currentUsername').textContent=String(profile.username||'MAUNN MEMBER').toUpperCase();
  $('profileUsername').textContent=String(profile.username||'MAUNN MEMBER').toUpperCase();
  $('profileSummary').textContent=profile.description||'Customize your logo, bio and music/social links in Account Settings.';
  const ownLogo=profileLogoUrl(profile.avatar_url);
  if(ownLogo)$('userAvatar').innerHTML='<img src="'+escapeHtml(ownLogo)+'" alt=""><span class="presence-dot offline" id="ownPresenceDot"></span>';
  else $('userAvatar').innerHTML=escapeHtml((profile.username[0]||'M').toUpperCase())+'<span class="presence-dot offline" id="ownPresenceDot"></span>';
  $('adminTabButton').classList.toggle('hidden',!isAdmin);
  $('onlineTab').classList.remove('hidden');
  return true;
}

async function queryProfiles(ids){
  const unique=[...new Set(ids.filter(Boolean))];
  if(!unique.length)return new Map();
  const {data,error}=await supabaseClient.from('profiles').select('id,username,avatar_url,description,soundcloud_url,spotify_url,twitch_url,is_admin,created_at').in('id',unique);
  if(error)throw error;
  return new Map((data||[]).map(row=>[row.id,row]));
}
function profileLogoUrl(value){
  try{
    const url=new URL(String(value||''));
    const allowed=String(cfg.url||'').replace(/\/$/,'')+'/storage/v1/object/public/profile-logos/';
    return url.protocol==='https:'&&url.href.startsWith(allowed)?url.href:'';
  }catch{return ''}
}
function externalProfileUrl(value,domain){
  try{
    const url=new URL(String(value||''));
    const host=url.hostname.toLowerCase().replace(/^www\./,'');
    return url.protocol==='https:'&&(host===domain||host.endsWith('.'+domain))?url.href:'';
  }catch{return ''}
}
function formatOnlineTime(seconds){
  const total=Math.max(0,Number(seconds)||0);
  const hours=Math.floor(total/3600),minutes=Math.floor((total%3600)/60);
  if(hours>=24){const days=Math.floor(hours/24);return days+'D '+(hours%24)+'H'}
  if(hours>0)return hours+'H '+minutes+'M';
  return minutes+'M';
}
function setPresenceDot(el,online){
  if(!el)return;el.classList.toggle('online',!!online);el.classList.toggle('offline',!online);
}
function avatarMarkup(row,small=true){
  const logo=profileLogoUrl(row?.avatar_url);
  const initial=escapeHtml((row?.username||'M').slice(0,1).toUpperCase());
  const online=onlineUserIds.has(row?.id);
  return '<div class="'+(small?'avatar':'profile-public-avatar')+' presence-avatar" data-presence-user="'+escapeHtml(row?.id||'')+'">'+(logo?'<img src="'+escapeHtml(logo)+'" alt="">':initial)+'<span class="presence-dot '+(online?'online':'offline')+'"></span></div>';
}
async function refreshOnlineIds(){
  try{
    const {data,error}=await supabaseClient.rpc('maunn_online_users');
    if(error)throw error;
    onlineUserIds.clear();(data||[]).forEach(row=>onlineUserIds.add(row.user_id));
    setPresenceDot($('ownPresenceDot'),onlineUserIds.has(user.id));
    document.querySelectorAll('[data-presence-user]').forEach(el=>setPresenceDot(el.querySelector('.presence-dot'),onlineUserIds.has(el.dataset.presenceUser)));
    if(viewedProfileId){const online=onlineUserIds.has(viewedProfileId);setPresenceDot($('profilePresenceDot'),online);if($('profilePresenceText')){$('profilePresenceText').className='profile-presence '+(online?'online':'offline');$('profilePresenceText').innerHTML=online?'<b>THIS USER IS ONLINE</b>':'<b>THIS USER IS OFFLINE</b>';}}
  }catch(error){console.warn('Online presence is unavailable until the v3 migration is applied:',error.message||error)}
}
async function loadOnlineUsers(){
  if(!user)return;
  try{
    const {data,error}=await supabaseClient.rpc('maunn_online_users');
    if(error)throw error;
    onlineUserIds.clear();(data||[]).forEach(row=>onlineUserIds.add(row.user_id));
    setPresenceDot($('ownPresenceDot'),onlineUserIds.has(user.id));
    document.querySelectorAll('[data-presence-user]').forEach(el=>setPresenceDot(el.querySelector('.presence-dot'),onlineUserIds.has(el.dataset.presenceUser)));
    if(viewedProfileId){const online=onlineUserIds.has(viewedProfileId);setPresenceDot($('profilePresenceDot'),online);if($('profilePresenceText')){$('profilePresenceText').className='profile-presence '+(online?'online':'offline');$('profilePresenceText').innerHTML=online?'<b>THIS USER IS ONLINE</b>':'<b>THIS USER IS OFFLINE</b>';}}
    $('onlineUsers').innerHTML=(data||[]).length?(data||[]).map(row=>'<div class="online-row">'+avatarMarkup({id:row.user_id,username:row.username,avatar_url:row.avatar_url})+'<div class="row-info"><div class="row-title">'+userNameButton(row.user_id,row.username)+(row.is_admin?'<span class="badge admin">ADMIN</span>':'')+'</div><div class="row-meta"><span style="color:#58eb8b">ONLINE NOW</span></div></div><button class="mini" data-view-profile="'+row.user_id+'">PROFILE</button></div>').join(''):'<div class="empty">No members are online right now.</div>';
    setStatus('onlineStatus',(data||[]).length+' member(s) online.','good');
  }catch(error){setStatus('onlineStatus',error.message||'Could not load online members. Run the v3 SQL migration.','error')}
}
function userNameButton(id,name){
  return '<button class="profile-name-button" type="button" data-view-profile="'+id+'">'+escapeHtml(String(name||'MAUNN MEMBER').toUpperCase())+'</button>';
}
async function markNotificationsRead(type,actorId){
  if(!user)return;
  try{
    let query=supabaseClient.from('user_notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',user.id).eq('notification_type',type).is('read_at',null);
    if(actorId)query=query.eq('actor_id',actorId);
    const {error}=await query;
    if(error)throw error;
    window.maunnSuite?.refresh?.();
  }catch(error){console.warn('Could not mark notifications read:',error.message||error)}
}
function openFriendConversation(id){
  currentFriendId=id;$('directFriend').value=id;showTab('direct');loadDirectMessages();
}
async function viewProfile(profileId){
  if(!user||!profileId)return;
  try{
    const row=profileId===user.id?profile:(await queryProfiles([profileId])).get(profileId);
    if(!row)throw new Error('This profile could not be found.');
    viewedProfileId=profileId;
    if(profileId===user.id){
      $('otherProfileTab').classList.add('hidden');
    }else{
      $('otherProfileTab').textContent=String(row.username||'MEMBER').toUpperCase()+"'S PROFILE";
      $('otherProfileTab').classList.remove('hidden');
      $('otherProfileTab').classList.add('active');
      $('yourProfileTab').classList.remove('active');
    }
    $('profilePublicName').textContent=String(row.username||'MAUNN MEMBER').toUpperCase();
    $('profilePublicRole').textContent=row.is_admin?'MAUNN ADMIN':'MAUNN MEMBER';
    $('profilePublicDescription').textContent=row.description||'This member has not added a description yet.';
    const logoUrl=profileLogoUrl(row.avatar_url);
    $('profilePublicAvatar').innerHTML=(logoUrl?'<img src="'+escapeHtml(logoUrl)+'" alt="">':escapeHtml((row.username||'M').slice(0,1).toUpperCase()))+'<span class="presence-dot offline" id="profilePresenceDot"></span>';
    const links=[];
    const soundcloudUrl=externalProfileUrl(row.soundcloud_url,'soundcloud.com');
    const spotifyUrl=externalProfileUrl(row.spotify_url,'spotify.com');
    const twitchUrl=externalProfileUrl(row.twitch_url,'twitch.tv');
    if(soundcloudUrl)links.push('<a class="profile-link soundcloud" href="'+escapeHtml(soundcloudUrl)+'" target="_blank" rel="noreferrer">SOUNDCLOUD</a>');
    if(spotifyUrl)links.push('<a class="profile-link spotify" href="'+escapeHtml(spotifyUrl)+'" target="_blank" rel="noreferrer">SPOTIFY</a>');
    if(twitchUrl)links.push('<a class="profile-link twitch" href="'+escapeHtml(twitchUrl)+'" target="_blank" rel="noreferrer">TWITCH</a>');
    $('profilePublicLinks').innerHTML=links.length?links.join(''):'<span class="row-meta">No connected profiles added yet.</span>';
    try{
      const [{data:tags,error:tagError},{data:statsData,error:statsError}]=await Promise.all([
        supabaseClient.from('profile_tags').select('id,tag_text,color').eq('user_id',profileId).order('created_at',{ascending:true}),
        supabaseClient.rpc('maunn_profile_stats',{target_user_id:profileId})
      ]);
      if(tagError)throw tagError;
      if(statsError)throw statsError;
      $('profilePublicTags').innerHTML=(tags||[]).map(tag=>{
        const color=/^#[0-9a-f]{6}$/i.test(tag.color)?tag.color:'#b49cff';
        return '<span class="profile-tag" style="background:'+color+'">'+escapeHtml(tag.tag_text)+'</span>';
      }).join('');
      const stats=Array.isArray(statsData)?statsData[0]:statsData;
      const isOnline=!!stats?.is_online;
      $('profilePresenceText').className='profile-presence '+(isOnline?'online':'offline');
      $('profilePresenceText').innerHTML=isOnline?'<b>THIS USER IS ONLINE</b>':'<b>THIS USER IS OFFLINE</b>';
      setPresenceDot($('profilePresenceDot'),isOnline);
      const created=stats?.account_created?new Date(stats.account_created).toLocaleDateString():'Unknown';
      const friends=Number(stats?.friend_count||0);
      const onlineTime=formatOnlineTime(stats?.total_online_seconds||0);
      $('profileStats').innerHTML='<div class="profile-stat"><strong>'+escapeHtml(created)+'</strong><span>ACCOUNT CREATED</span></div><div class="profile-stat"><strong>'+escapeHtml(onlineTime)+'</strong><span>TOTAL ONLINE TIME</span></div><div class="profile-stat"><strong>'+friends+'</strong><span>FRIENDS</span></div>';
    }catch(statsError){
      $('profilePublicTags').innerHTML='';
      $('profilePresenceText').className='profile-presence offline';
      $('profilePresenceText').innerHTML='<b>THIS USER IS OFFLINE</b>';
      setPresenceDot($('profilePresenceDot'),false);
      $('profileStats').innerHTML='<div class="row-meta">Run the Social Center v3 SQL migration to enable profile tags, live status and statistics.</div>';
    }
    $('editOwnProfile').classList.toggle('hidden',profileId!==user.id);
    $('profileMessage').classList.add('hidden');
    $('profileAddFriend').classList.add('hidden');
    $('profileStatus').textContent='';
    if(profileId!==user.id){
      const {data:rows,error}=await supabaseClient.from('friend_requests').select('id,from_user,to_user,status').or('from_user.eq.'+user.id+',to_user.eq.'+user.id).limit(500);
      if(error)throw error;
      const relation=(rows||[]).find(x=>(x.from_user===user.id?x.to_user:x.from_user)===profileId);
      if(relation?.status==='accepted')$('profileMessage').classList.remove('hidden');
      else{
        $('profileAddFriend').classList.remove('hidden');
        $('profileAddFriend').textContent=relation?.status==='pending'?'REQUEST PENDING':relation?.status==='rejected'?'REQUEST CLOSED':'ADD FRIEND';
        $('profileAddFriend').disabled=!!relation;
      }
    }
  }catch(error){setStatus('profileStatus',error.message||'Could not load profile.','error')}
}

async function refreshFriends(){
  try{
    const {data:requests,error}=await supabaseClient.from('friend_requests').select('id,from_user,to_user,status,created_at').or('from_user.eq.'+user.id+',to_user.eq.'+user.id).order('created_at',{ascending:false}).limit(100);
    if(error)throw error;
    const rows=requests||[];
    const peerIds=rows.map(row=>row.from_user===user.id?row.to_user:row.from_user);
    const profiles=await queryProfiles(peerIds);
    await refreshOnlineIds();
    const incoming=rows.filter(row=>row.to_user===user.id&&row.status==='pending');
    const accepted=rows.filter(row=>row.status==='accepted');
    $('incomingRequests').innerHTML=incoming.length?incoming.map(row=>{
      const peer=profiles.get(row.from_user);
      return '<div class="request-row"><div class="row-info"><div class="row-title">'+userNameButton(row.from_user,peer?.username||'Unknown user')+'</div><div class="row-meta">Friend request</div></div><div class="row-actions"><button class="mini green" data-accept="'+row.id+'">ACCEPT</button><button class="mini red" data-reject="'+row.id+'">DECLINE</button></div></div>';
    }).join(''):'<div class="empty">No pending requests.</div>';
    $('friendList').innerHTML=accepted.length?accepted.map(row=>{
      const friendId=row.from_user===user.id?row.to_user:row.from_user;
      const peer=profiles.get(friendId);
      return '<div class="friend-row">'+avatarMarkup({...peer,id:friendId})+'<div class="row-info"><div class="row-title">'+userNameButton(friendId,peer?.username||'Unknown user')+(peer?.is_admin?'<span class="badge admin">ADMIN</span>':'')+'</div><div class="row-meta">MAUNN FRIEND</div></div><div class="row-actions"><button class="mini" data-view-profile="'+friendId+'">PROFILE</button><button class="mini purple" data-open-dm="'+friendId+'">MESSAGE</button></div></div>';
    }).join(''):'<div class="empty">You have not added any friends yet.</div>';
    $('incomingRequests').onclick=async event=>{
      const accept=event.target.closest('[data-accept]'),reject=event.target.closest('[data-reject]');
      const target=accept||reject;if(!target)return;
      const nextStatus=accept?'accepted':'rejected';
      const {error}=await supabaseClient.from('friend_requests').update({status:nextStatus,updated_at:new Date().toISOString()}).eq('id',target.dataset[accept?'accept':'reject']).eq('to_user',user.id);
      if(error)setStatus('friendsStatus',error.message,'error');else{setStatus('friendsStatus',nextStatus==='accepted'?'Friend request accepted.':'Request declined.','good');await refreshFriends();}
    };
    $('friendList').onclick=event=>{
      const btn=event.target.closest('[data-open-dm]');if(btn){openFriendConversation(btn.dataset.openDm);return}
      const view=event.target.closest('[data-view-profile]');if(view){viewedProfileId=view.dataset.viewProfile;showTab(viewedProfileId===user.id?'profile':'other-profile');}
    };
    const select=$('directFriend'),selected=select.value;
    select.innerHTML='<option value="">Select a friend…</option>'+accepted.map(row=>{
      const id=row.from_user===user.id?row.to_user:row.from_user,peer=profiles.get(id);
      return '<option value="'+id+'">'+escapeHtml(String(peer?.username||'Unknown user').toUpperCase())+'</option>';
    }).join('');
    select.value=accepted.some(row=>(row.from_user===user.id?row.to_user:row.from_user)===selected)?selected:'';
    currentFriendId=select.value;
    if(currentFriendId)loadDirectMessages();
    if(document.querySelector('.tab[data-tab="friends"]').classList.contains('active'))markNotificationsRead('friend_request');
  }catch(error){setStatus('friendsStatus',error.message||'Could not load friends.','error')}
}
$('viewOwnProfile').addEventListener('click',()=>showTab('profile'));
$('editOwnProfile').addEventListener('click',()=>window.maunnSuite?.openAccountSettings?.());
$('profileMessage').addEventListener('click',()=>{if(viewedProfileId)openFriendConversation(viewedProfileId)});
$('profileAddFriend').addEventListener('click',async()=>{
  if(!viewedProfileId||$('profileAddFriend').disabled)return;
  const button=$('profileAddFriend');button.disabled=true;
  try{
    const {error}=await supabaseClient.from('friend_requests').insert({from_user:user.id,to_user:viewedProfileId,status:'pending'});
    if(error)throw error;
    button.textContent='REQUEST SENT';setStatus('profileStatus','Friend request sent.','good');await refreshFriends();
  }catch(error){setStatus('profileStatus',error.message||'Could not send friend request.','error');button.disabled=false}
});
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-view-profile]');
  if(button){viewedProfileId=button.dataset.viewProfile;showTab(viewedProfileId===user?.id?'profile':'other-profile')}
});
$('searchFriends').addEventListener('click',async()=>{
  const term=$('friendSearch').value.trim().toLowerCase();
  if(term.length<3){setStatus('friendSearchStatus','Enter at least 3 characters.','error');return}
  try{
    const {data,error}=await supabaseClient.from('profiles').select('id,username,is_admin,avatar_url').ilike('username',term.replace(/[%_]/g,'')).neq('id',user.id).limit(15);
    if(error)throw error;
    if(!data?.length){$('searchResults').innerHTML='<div class="empty">No users found for that username.</div>';return}
    const ids=new Set(data.map(row=>row.id));
    const {data:existing,error:requestError}=await supabaseClient.from('friend_requests').select('id,from_user,to_user,status').or('from_user.eq.'+user.id+',to_user.eq.'+user.id).order('created_at',{ascending:false}).limit(500);
    if(requestError)throw requestError;
    const map=new Map((existing||[]).filter(row=>ids.has(row.from_user===user.id?row.to_user:row.from_user)).map(row=>[row.from_user===user.id?row.to_user:row.from_user,row]));
    await refreshOnlineIds();
    $('searchResults').innerHTML=data.map(row=>{
      const request=map.get(row.id);
      let action='';
      if(request?.status==='accepted')action='<span class="badge">FRIENDS</span>';
      else if(request?.status==='pending'&&request.to_user===user.id)action='<button class="mini green" data-accept-search="'+request.id+'">ACCEPT</button>';
      else if(request?.status==='pending')action='<span class="badge">PENDING</span>';
      else if(request?.status==='rejected')action='<span class="badge">REQUEST CLOSED</span>';
      else action='<button class="mini purple" data-add-friend="'+row.id+'">ADD FRIEND</button>';
      return '<div class="result-row">'+avatarMarkup(row)+'<div class="row-info"><div class="row-title">'+userNameButton(row.id,row.username)+(row.is_admin?'<span class="badge admin">ADMIN</span>':'')+'</div><div class="row-meta">MAUNN MEMBER</div></div><div class="row-actions"><button class="mini" data-view-profile="'+row.id+'">VIEW PROFILE</button>'+action+'</div></div>';
    }).join('');
    setStatus('friendSearchStatus',data.length+' matching user(s).','good');
  }catch(error){setStatus('friendSearchStatus',error.message||'User search failed.','error')}
});
$('searchResults').addEventListener('click',async event=>{
  const add=event.target.closest('[data-add-friend]'),accept=event.target.closest('[data-accept-search]');
  if(!add&&!accept)return;
  try{
    let result;
    if(add)result=await supabaseClient.from('friend_requests').insert({from_user:user.id,to_user:add.dataset.addFriend,status:'pending'});
    else result=await supabaseClient.from('friend_requests').update({status:'accepted',updated_at:new Date().toISOString()}).eq('id',accept.dataset.acceptSearch).eq('to_user',user.id);
    if(result.error)throw result.error;
    setStatus('friendSearchStatus',add?'Friend request sent.':'Friend request accepted.','good');
    await refreshFriends();
  }catch(error){setStatus('friendSearchStatus',error.message||'Could not update friend request.','error')}
});

function renderMessages(target,messages,profiles,shares,tagsByUser){
  target.innerHTML=messages.length?messages.map(row=>{
    const sender=profiles.get(row.sender_id)||{username:'MAUNN MEMBER'};
    const name=userNameButton(row.sender_id,sender.username);
    const role=sender.is_admin?'<span class="badge admin">ADMIN</span>':'';
    const customTags=(tagsByUser.get(row.sender_id)||[]).map(tag=>{
      const color=/^#[0-9a-f]{6}$/i.test(tag.color)?tag.color:'#b49cff';
      return '<span class="message-tag" style="background:'+color+'">'+escapeHtml(tag.tag_text)+'</span>';
    }).join('');
    const time=new Date(row.created_at).toLocaleString();
    const attachment=shares.get(row.attachment_id);
    const deleteButton=isAdmin?'<button type="button" class="message-delete" data-delete-message="'+row.id+'" aria-label="Delete this message">DELETE</button>':'';
    return '<article class="message '+(row.sender_id===user.id?'mine':'')+'"><div class="message-meta"><strong>'+name+role+'</strong><span class="message-tags">'+customTags+'</span><span>'+escapeHtml(time)+'</span>'+deleteButton+'</div><div class="message-body">'+escapeHtml(row.body)+'</div>'+(attachment?'<a class="attachment" href="#" data-download-share="'+attachment.id+'">DOWNLOAD ZIP · '+escapeHtml(attachment.file_name)+'</a>':'')+'</article>';
  }).join(''):'<div class="empty">No messages yet. Say hello.</div>';
  target.scrollTop=target.scrollHeight;
}
async function enrichMessages(messages){
  const profiles=await queryProfiles(messages.map(row=>row.sender_id));
  const attachmentIds=messages.map(row=>row.attachment_id).filter(Boolean);
  const senderIds=[...new Set(messages.map(row=>row.sender_id).filter(Boolean))];
  let shares=new Map(),tagsByUser=new Map();
  if(attachmentIds.length){
    const {data,error}=await supabaseClient.from('file_shares').select('id,storage_path,file_name').in('id',attachmentIds);
    if(error)throw error;
    shares=new Map((data||[]).map(row=>[row.id,row]));
  }
  if(senderIds.length){
    const {data,error}=await supabaseClient.from('profile_tags').select('user_id,tag_text,color').in('user_id',senderIds).order('created_at',{ascending:true});
    if(error)throw error;
    (data||[]).forEach(tag=>{const list=tagsByUser.get(tag.user_id)||[];list.push(tag);tagsByUser.set(tag.user_id,list)});
  }
  return {profiles,shares,tagsByUser};
}
async function loadGlobalMessages(){
  if(!user)return;
  try{
    const {data,error}=await supabaseClient.from('chat_messages').select('id,sender_id,recipient_id,body,attachment_id,created_at').is('recipient_id',null).order('created_at',{ascending:true}).limit(120);
    if(error)throw error;
    const info=await enrichMessages(data||[]);
    renderMessages($('globalMessages'),data||[],info.profiles,info.shares,info.tagsByUser);
    setStatus('globalStatus','Live community chat.','good');
  }catch(error){setStatus('globalStatus',error.message||'Could not load All Chat.','error')}
}
async function loadDirectMessages(){
  currentFriendId=$('directFriend').value||currentFriendId;
  if(!user||!currentFriendId){$('directMessages').innerHTML='<div class="empty">Choose a friend to open a conversation.</div>';$('directChatTitle').textContent='YOUR CONVERSATION';return}
  try{
    const {data:friend}=await supabaseClient.from('profiles').select('username').eq('id',currentFriendId).single();
    $('directChatTitle').textContent=friend?'CHAT WITH '+String(friend.username).toUpperCase():'YOUR CONVERSATION';
    const filter='and(sender_id.eq.'+user.id+',recipient_id.eq.'+currentFriendId+'),and(sender_id.eq.'+currentFriendId+',recipient_id.eq.'+user.id+')';
    const {data,error}=await supabaseClient.from('chat_messages').select('id,sender_id,recipient_id,body,attachment_id,created_at').or(filter).order('created_at',{ascending:true}).limit(120);
    if(error)throw error;
    const info=await enrichMessages(data||[]);
    renderMessages($('directMessages'),data||[],info.profiles,info.shares,info.tagsByUser);
    setStatus('directStatus','Private conversation with '+String(friend?.username||'friend').toUpperCase()+'.','good');
    markNotificationsRead('direct_message',currentFriendId);
  }catch(error){setStatus('directStatus',error.message||'Could not load conversation.','error')}
}
$('directFriend').addEventListener('change',()=>{currentFriendId=$('directFriend').value;loadDirectMessages();if(currentFriendId)markNotificationsRead('direct_message',currentFriendId)});
async function sendGlobalMessage(){
  const body=$('globalMessageText').value.trim();if(!body)return;
  $('sendGlobal').disabled=true;
  try{
    const {error}=await supabaseClient.from('chat_messages').insert({sender_id:user.id,recipient_id:null,body});
    if(error)throw error;
    $('globalMessageText').value='';await loadGlobalMessages();
  }catch(error){setStatus('globalStatus',error.message||'Message was not sent.','error')}
  finally{$('sendGlobal').disabled=false}
}
async function sendDirectMessage(){
  const recipientId=$('directFriend').value,body=$('directMessageText').value.trim();
  if(!recipientId){setStatus('directStatus','Choose a friend first.','error');return}
  if(!body)return;
  $('sendDirect').disabled=true;
  try{
    const {error}=await supabaseClient.from('chat_messages').insert({sender_id:user.id,recipient_id:recipientId,body});
    if(error)throw error;
    $('directMessageText').value='';await loadDirectMessages();
  }catch(error){setStatus('directStatus',error.message||'Message was not sent.','error')}
  finally{$('sendDirect').disabled=false}
}
$('sendGlobal').addEventListener('click',sendGlobalMessage);
$('sendDirect').addEventListener('click',sendDirectMessage);
function bindEnterToSend(textareaId,send){
  $(textareaId).addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.shiftKey||event.isComposing)return;
    event.preventDefault();send();
  });
}
bindEnterToSend('globalMessageText',sendGlobalMessage);
bindEnterToSend('directMessageText',sendDirectMessage);
$('sendZip').addEventListener('click',async()=>{
  const recipientId=$('directFriend').value,file=$('zipFile').files?.[0];
  if(!recipientId){setStatus('directStatus','Choose a friend before sharing a ZIP.','error');return}
  if(!file){setStatus('directStatus','Choose a ZIP file first.','error');return}
  if(!file.name.toLowerCase().endsWith('.zip')||file.size>25*1024*1024||file.size===0){setStatus('directStatus','Choose a non-empty ZIP file no larger than 25 MB.','error');return}
  $('sendZip').disabled=true;
  try{
    const header=new Uint8Array(await file.slice(0,4).arrayBuffer());
    if(header[0]!==0x50||header[1]!==0x4b)throw new Error('That file does not have a ZIP archive signature.');
    const path=user.id+'/'+crypto.randomUUID()+'.zip';
    const {error:uploadError}=await supabaseClient.storage.from('friend-zip-shares').upload(path,file,{contentType:'application/zip',upsert:false});
    if(uploadError)throw uploadError;
    const {data:share,error:shareError}=await supabaseClient.from('file_shares').insert({
      sender_id:user.id,recipient_id:recipientId,storage_path:path,file_name:file.name,file_size:file.size
    }).select('id').single();
    if(shareError){await supabaseClient.storage.from('friend-zip-shares').remove([path]);throw shareError}
    const {error:messageError}=await supabaseClient.from('chat_messages').insert({
      sender_id:user.id,recipient_id:recipientId,body:'Shared a ZIP file: '+file.name,attachment_id:share.id
    });
    if(messageError)throw messageError;
    $('zipFile').value='';await loadDirectMessages();setStatus('directStatus','ZIP shared privately with your friend.','good');
  }catch(error){setStatus('directStatus',error.message||'ZIP sharing failed.','error')}
  finally{$('sendZip').disabled=false}
});
async function downloadShare(id){
  try{
    const {data:share,error}=await supabaseClient.from('file_shares').select('storage_path,file_name').eq('id',id).single();
    if(error)throw error;
    const {data:link,error:linkError}=await supabaseClient.storage.from('friend-zip-shares').createSignedUrl(share.storage_path,120);
    if(linkError)throw linkError;
    await window.maunnLauncher.openUrl(link.signedUrl);
  }catch(error){setStatus('directStatus',error.message||'Could not create secure download link.','error')}
}
document.addEventListener('click',event=>{
  const link=event.target.closest('[data-download-share]');
  if(link){event.preventDefault();downloadShare(link.dataset.downloadShare)}
});

async function deleteChatMessage(messageId,source){
  if(!isAdmin||!messageId)return;
  if(!window.confirm('Delete this chat message? This cannot be undone.'))return;
  const button=document.querySelector('[data-delete-message="'+messageId+'"]');
  if(button)button.disabled=true;
  try{
    const {error}=await supabaseClient.from('chat_messages').delete().eq('id',messageId);
    if(error)throw error;
    await Promise.all([loadGlobalMessages(),currentFriendId?loadDirectMessages():Promise.resolve()]);
  }catch(error){
    setStatus(source==='global'?'globalStatus':'directStatus',error.message||'Message could not be deleted. Apply the chat moderation migration if needed.','error');
    if(button)button.disabled=false;
  }
}
['globalMessages','directMessages'].forEach(id=>{
  $(id).addEventListener('click',event=>{
    const button=event.target.closest('[data-delete-message]');
    if(button)deleteChatMessage(button.dataset.deleteMessage,id==='globalMessages'?'global':'direct');
  });
});

function startRealtime(){
  if(globalChannel)supabaseClient.removeChannel(globalChannel);
  if(directChannel)supabaseClient.removeChannel(directChannel);
  globalChannel=supabaseClient.channel('maunn-global-chat')
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages',filter:'recipient_id=is.null'},loadGlobalMessages)
    .subscribe();
  directChannel=supabaseClient.channel('maunn-direct-chat')
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages'},payload=>{
      const row=payload.new||{};
      if(row.sender_id===user.id||row.recipient_id===user.id)loadDirectMessages();
    })
    .subscribe();

}

async function loadAnnouncements(){
  if(!isAdmin)return;
  try{
    const {data,error}=await supabaseClient.from('announcements').select('id,title,body,created_at').order('created_at',{ascending:false}).limit(10);
    if(error)throw error;
    $('announcementList').innerHTML=(data||[]).length?(data||[]).map(item=>'<div class="user-row"><div class="row-info"><div class="row-title">'+escapeHtml(item.title)+'</div><div class="row-meta">'+escapeHtml(item.body)+'</div><div class="row-meta">'+escapeHtml(new Date(item.created_at).toLocaleString())+'</div></div><span class="badge admin">SENT</span></div>').join(''):'<div class="empty">No announcements have been published yet.</div>';
  }catch(error){$('announcementList').innerHTML='<div class="empty">Could not load announcements: '+escapeHtml(error.message||'Unknown error')+'</div>'}
}
$('publishAnnouncement').addEventListener('click',async()=>{
  const title=$('announcementTitle').value.trim(),body=$('announcementBody').value.trim();
  if(!title||!body){setStatus('announcementStatus','Add both a title and message.','error');return}
  const button=$('publishAnnouncement');button.disabled=true;
  try{
    const {error}=await supabaseClient.from('announcements').insert({title,body,created_by:user.id});
    if(error)throw error;
    $('announcementTitle').value='';$('announcementBody').value='';
    setStatus('announcementStatus','Announcement published to MAUNN members.','good');
    await loadAnnouncements();
  }catch(error){setStatus('announcementStatus',error.message||'Could not publish announcement.','error')}
  finally{button.disabled=false}
});

async function loadAdminUsers(){
  if(!isAdmin)return;
  $('adminUsers').innerHTML='<div class="empty">Loading registered accounts…</div>';
  try{
    const {data,error}=await supabaseClient.functions.invoke('social-admin-users',{body:{}});
    if(error)throw error;
    const users=data?.users||[];
    const ids=users.map(item=>item.id);
    let tagRows=[];
    if(ids.length){
      const {data:tagData,error:tagError}=await supabaseClient.from('profile_tags').select('id,user_id,tag_text,color').in('user_id',ids).order('created_at',{ascending:true});
      if(tagError)throw tagError;
      tagRows=tagData||[];
    }
    const tagsByUser=new Map();
    tagRows.forEach(tag=>{const list=tagsByUser.get(tag.user_id)||[];list.push(tag);tagsByUser.set(tag.user_id,list)});
    $('adminUsers').innerHTML=users.length?users.map(item=>{
      const badges=(item.is_admin?'<span class="badge admin">ADMIN</span>':'')+(item.banned?'<span class="badge banned">BANNED</span>':'');
      const roleAction=item.is_admin?'demote':'promote';
      const banAction=item.banned?'unban':'ban';
      const tags=tagsByUser.get(item.id)||[];
      const tagsHtml=tags.map(tag=>{
        const color=/^#[0-9a-f]{6}$/i.test(tag.color)?tag.color:'#b49cff';
        return '<span class="profile-tag" style="background:'+color+'">'+escapeHtml(tag.tag_text)+' <button type="button" class="tag-remove" data-remove-tag="'+tag.id+'" aria-label="Remove tag">×</button></span>';
      }).join('');
      return '<div class="user-row '+(item.banned?'banned':'')+'"><div class="row-info"><div class="row-title">'+userNameButton(item.id,item.username||'NO USERNAME')+badges+'</div><div class="row-meta">'+escapeHtml(item.email)+'</div><div class="row-meta">Registered '+escapeHtml(new Date(item.created_at).toLocaleDateString())+(item.banned?' · '+escapeHtml(item.ban_reason):'')+'</div><div class="profile-tags">'+tagsHtml+'</div><div class="tag-editor"><input type="text" maxlength="28" placeholder="CUSTOM USER TAG" data-tag-name="'+item.id+'"><input type="color" value="#b49cff" data-tag-color="'+item.id+'" aria-label="Tag color"><button class="mini purple" data-add-tag="'+item.id+'">ADD TAG</button></div></div><div class="row-actions">'+(item.id===user.id?'<span class="badge">YOU</span>':'')+'<button class="mini purple" data-admin-action="'+roleAction+'" data-user-id="'+item.id+'" '+(item.id===user.id?'disabled':'')+'>'+(item.is_admin?'REMOVE ADMIN':'MAKE ADMIN')+'</button><button class="mini '+(item.banned?'green':'red')+'" data-admin-action="'+banAction+'" data-user-id="'+item.id+'" '+(item.id===user.id?'disabled':'')+'>'+(item.banned?'UNBAN':'BAN')+'</button></div></div>';
    }).join(''):'<div class="empty">No registered users were found.</div>';
    setStatus('adminStatus',users.length+' account(s) loaded.','good');
  }catch(error){$('adminUsers').innerHTML='<div class="empty">Admin list unavailable.</div>';setStatus('adminStatus',error.message||'Admin function is unavailable. Deploy the Supabase Edge Functions.','error')}
}
$('adminTabButton').addEventListener('click',()=>{if(isAdmin)loadAdminUsers()});
$('refreshAdmin').addEventListener('click',loadAdminUsers);
$('adminUsers').addEventListener('click',async event=>{
  const addTag=event.target.closest('[data-add-tag]');
  const removeTag=event.target.closest('[data-remove-tag]');
  if(addTag){
    const targetUserId=addTag.dataset.addTag;
    const name=$('adminUsers').querySelector('[data-tag-name="'+targetUserId+'"]')?.value.trim();
    const color=$('adminUsers').querySelector('[data-tag-color="'+targetUserId+'"]')?.value||'#b49cff';
    if(!name){setStatus('adminStatus','Enter a tag name first.','error');return}
    addTag.disabled=true;
    try{
      const {error}=await supabaseClient.from('profile_tags').insert({user_id:targetUserId,tag_text:name,color,created_by:user.id});
      if(error)throw error;
      setStatus('adminStatus','Custom profile tag added.','good');await loadAdminUsers();
    }catch(error){setStatus('adminStatus',error.message||'Could not add tag. Run the Social Center v3 migration.','error');addTag.disabled=false}
    return;
  }
  if(removeTag){
    removeTag.disabled=true;
    try{
      const {error}=await supabaseClient.from('profile_tags').delete().eq('id',removeTag.dataset.removeTag);
      if(error)throw error;
      setStatus('adminStatus','Custom profile tag removed.','good');await loadAdminUsers();
    }catch(error){setStatus('adminStatus',error.message||'Could not remove tag.','error');removeTag.disabled=false}
    return;
  }
  const button=event.target.closest('[data-admin-action]');if(!button||button.disabled)return;
  const action=button.dataset.adminAction,targetUserId=button.dataset.userId;
  let reason='App access suspended';
  if(action==='ban'){reason=window.prompt('Reason for banning this account:','App access suspended')||'';if(!reason)return}
  const promptText=action==='ban'?'Ban this user from MAUNN?':action==='unban'?'Restore this user’s app access?':action==='promote'?'Give this user admin privileges?':'Remove this user’s admin privileges?';
  if(!window.confirm(promptText))return;
  button.disabled=true;
  try{
    const {data,error}=await supabaseClient.functions.invoke('social-admin-action',{body:{action,targetUserId,reason}});
    if(error)throw error;
    if(data?.error)throw new Error(data.error);
    setStatus('adminStatus','Admin action completed.','good');await loadAdminUsers();
  }catch(error){setStatus('adminStatus',error.message||'Admin action failed.','error');button.disabled=false}
});

async function init(){
  if(!window.supabase?.createClient||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(cfg.url||''))||!String(cfg.publishableKey||'').startsWith('sb_publishable_')){
    setStatus('friendsStatus','Configure the Supabase URL and publishable key, then apply the Social Center SQL migration.','error');return;
  }
  supabaseClient=window.maunnSuiteClient||window.supabase.createClient(cfg.url,cfg.publishableKey,{
    auth:{storage,storageKey:'maunn-app-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
  });
  try{
    const valid=await guardSession();
    if(!valid)return;
    const {error:presenceError}=await supabaseClient.rpc('maunn_presence_heartbeat');
    if(presenceError)console.warn('Presence heartbeat:',presenceError.message);
    await refreshOnlineIds();
    await refreshFriends();
    viewedProfileId=user.id;
    await viewProfile(user.id);
    await loadOnlineUsers();
    setInterval(()=>{
      loadOnlineUsers();
      const active=document.querySelector('.panel.active');
      if(active?.id==='panel-profile')viewProfile(viewedProfileId||user.id);
    },30000);
    startRealtime();
    loadGlobalMessages();
    if(isAdmin)loadAnnouncements();
  }catch(error){setStatus('friendsStatus',error.message||'Could not load Social Center.','error')}
}
document.addEventListener('maunn:profile-updated',event=>{
  if(!event.detail||event.detail.id!==user?.id)return;
  profile={...profile,...event.detail};
  $('currentUsername').textContent=String(profile.username||'MAUNN MEMBER').toUpperCase();
  $('profileUsername').textContent=String(profile.username||'MAUNN MEMBER').toUpperCase();
  $('profileSummary').textContent=profile.description||'Customize your logo, bio and music/social links in Account Settings.';
  const updatedLogo=profileLogoUrl(profile.avatar_url);
  if(updatedLogo)$('userAvatar').innerHTML='<img src="'+escapeHtml(updatedLogo)+'" alt=""><span class="presence-dot '+(onlineUserIds.has(user.id)?'online':'offline')+'" id="ownPresenceDot"></span>';
  else $('userAvatar').innerHTML=escapeHtml((profile.username[0]||'M').toUpperCase())+'<span class="presence-dot '+(onlineUserIds.has(user.id)?'online':'offline')+'" id="ownPresenceDot"></span>';
  if(viewedProfileId===user.id)viewProfile(user.id);
});
init();
