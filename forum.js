'use strict';

const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const initials = value => String(value || 'M').trim().slice(0,2).toUpperCase();
const dateLabel = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently' : date.toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
};
const shortDate = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString([], {month:'short',day:'numeric'});
};

let db = null;
let currentUser = null;
let currentProfile = null;
let categories = [];
let topics = [];
let selectedCategory = null;
let activeTopic = null;
let nameCache = new Map();

function setStatus(id, message, type='') {
  const el=$(id);
  if(!el)return;
  el.textContent=message||'';
  el.className='status'+(type?' '+type:'');
}
function showModal(id){$(id).classList.remove('hidden')}
function hideModal(id){$(id).classList.add('hidden')}
function showIndex(){
  $('forumTopic').hidden=true;
  $('forumIndex').hidden=false;
  $('navForums').classList.add('active');
  $('navAllTopics').classList.toggle('active',selectedCategory===null);
  const label=selectedCategory ? categories.find(c=>c.id===selectedCategory)?.name : 'FORUM OVERVIEW';
  $('forumBreadcrumb').innerHTML='<span>MAUNN</span><span>›</span><span>FORUMS</span>'+(selectedCategory?'<span>›</span><span>'+escapeHtml(label)+'</span>':'');
}
function showDenied(message) {
  $('forumWorkspace').hidden=true;
  $('forumDenied').hidden=false;
  if(message)setStatus('globalStatus',message,'error');
}
async function getNameMap(ids) {
  const unique=[...new Set((ids||[]).filter(Boolean))];
  const missing=unique.filter(id=>!nameCache.has(id));
  if(missing.length){
    const {data,error}=await db.from('profiles').select('id,username,is_admin').in('id',missing);
    if(error)throw error;
    (data||[]).forEach(row=>nameCache.set(row.id,{name:row.username||'MAUNN Admin',admin:row.is_admin===true}));
  }
  return new Map(unique.map(id=>[id,nameCache.get(id)||{name:'MAUNN Admin',admin:true}]));
}
function renderCategories(){
  const counts={};
  topics.forEach(topic=>{counts[topic.category_id]=(counts[topic.category_id]||0)+1});
  const active=selectedCategory;
  const nav=[];
  nav.push('<button type="button" class="side-link '+(!active?'active':'')+'" data-category=""><span class="side-icon">⌂</span><span>All discussions</span><span class="side-count">'+topics.length+'</span></button>');
  categories.forEach((category,index)=>{
    nav.push('<button type="button" class="side-link '+(active===category.id?'active':'')+'" data-category="'+escapeHtml(category.id)+'"><span class="side-icon">'+escapeHtml(String(index+1).padStart(2,'0'))+'</span><span>'+escapeHtml(category.name)+'</span><span class="side-count">'+(counts[category.id]||0)+'</span></button>');
  });
  $('categoryNav').innerHTML=nav.join('') || '<div class="empty">No categories yet.</div>';
  if(!categories.length)$('categoryNav').innerHTML+='<div class="side-note">Use + ADD to create the first forum category.</div>';
  $('categoryGrid').innerHTML=categories.length?categories.map((category,index)=>
    '<button type="button" class="category-card" data-category="'+escapeHtml(category.id)+'">'+
      '<span class="category-icon">'+escapeHtml(String(index+1).padStart(2,'0'))+'</span>'+
      '<span><span class="category-name">'+escapeHtml(category.name)+'</span>'+
      '<span class="category-desc">'+escapeHtml(category.description||'A space for MAUNN discussions.')+'</span>'+
      '<span class="category-meta">'+(counts[category.id]||0)+' RECENT TOPICS · OPEN CATEGORY</span></span></button>'
  ).join(''):'<div class="empty" style="grid-column:1/-1"><strong>No forum categories yet</strong>Create a category to start organising discussions.</div>';
  const selected=$('newTopicCategory').value;
  $('newTopicCategory').innerHTML=categories.map(category=>'<option value="'+escapeHtml(category.id)+'">'+escapeHtml(category.name)+'</option>').join('');
  if(categories.some(category=>category.id===selected))$('newTopicCategory').value=selected;
}
async function loadCategories(){
  const {data,error}=await db.from('forum_categories').select('id,name,description,sort_order,created_at').order('sort_order',{ascending:true}).order('name',{ascending:true});
  if(error)throw error;
  categories=data||[];
}
async function loadTopics(){
  let query=db.from('forum_topics').select('id,category_id,title,opening_post,created_by,created_at,updated_at,last_activity_at,is_pinned,is_locked').order('is_pinned',{ascending:false}).order('last_activity_at',{ascending:false}).limit(100);
  if(selectedCategory)query=query.eq('category_id',selectedCategory);
  const {data,error}=await query;
  if(error)throw error;
  topics=data||[];
  renderCategories();
  renderTopics();
}
function renderTopics(){
  const query=String($('topicSearch').value||'').trim().toLowerCase();
  const filtered=topics.filter(topic=>{
    const category=categories.find(c=>c.id===topic.category_id);
    const haystack=(topic.title+' '+topic.opening_post+' '+(category?.name||'')).toLowerCase();
    return !query||haystack.includes(query);
  });
  const category=selectedCategory?categories.find(c=>c.id===selectedCategory):null;
  $('pageTitle').textContent=category?category.name.toUpperCase():'FORUM OVERVIEW';
  $('pageDescription').textContent=category?(category.description||'Discussions in '+category.name+'.'):'Private discussions for the MAUNN Admin team.';
  $('topicListHeading').textContent=category?'DISCUSSIONS · '+category.name.toUpperCase():'LATEST DISCUSSIONS';
  if(!filtered.length){
    $('topicList').innerHTML='<div class="empty"><strong>'+(query?'No matching discussions':'No discussions here yet')+'</strong>'+(query?'Try a different search phrase.':'Start the first conversation in this forum category.')+'</div>';
    return;
  }
  const categoryMap=new Map(categories.map(c=>[c.id,c.name]));
  getNameMap(filtered.map(t=>t.created_by)).then(names=>{
    $('topicList').innerHTML=filtered.map(topic=>{
      const author=names.get(topic.created_by)?.name||'MAUNN Admin';
      const excerpt=String(topic.opening_post||'').replace(/\s+/g,' ').slice(0,180);
      const flags=(topic.is_pinned?'<span class="flag pinned">PINNED</span>':'')+(topic.is_locked?'<span class="flag locked">LOCKED</span>':'');
      return '<div class="topic-row"><button type="button" class="topic-open" data-topic="'+escapeHtml(topic.id)+'">'+
        '<span class="topic-title">'+escapeHtml(topic.title)+'<span class="topic-flags">'+flags+'</span></span>'+
        '<span class="topic-excerpt">'+escapeHtml(excerpt)+'</span>'+
        '<span class="topic-meta">'+escapeHtml(categoryMap.get(topic.category_id)||'Forum')+' · Started by '+escapeHtml(author)+' · '+escapeHtml(shortDate(topic.created_at))+'</span>'+
        '</button><div class="topic-last">LAST ACTIVE<br>'+escapeHtml(dateLabel(topic.last_activity_at||topic.updated_at||topic.created_at))+'</div></div>';
    }).join('');
  }).catch(error=>setStatus('forumStatus',error.message||'Could not load discussion authors.','error'));
}
async function loadTopic(topicId){
  setStatus('topicStatus','Loading discussion…');
  const {data:topic,error}=await db.from('forum_topics').select('id,category_id,title,opening_post,created_by,created_at,updated_at,last_activity_at,is_pinned,is_locked').eq('id',topicId).single();
  if(error)throw error;
  activeTopic=topic;
  const category=categories.find(c=>c.id===topic.category_id);
  const {data:replies,error:replyError}=await db.from('forum_posts').select('id,topic_id,author_id,body,created_at,updated_at').eq('topic_id',topicId).order('created_at',{ascending:true});
  if(replyError)throw replyError;
  const rows=[{id:'opening',author_id:topic.created_by,body:topic.opening_post,created_at:topic.created_at,opening:true},...(replies||[])];
  const names=await getNameMap(rows.map(row=>row.author_id));
  $('forumIndex').hidden=true;
  $('forumTopic').hidden=false;
  $('navForums').classList.remove('active');
  $('navAllTopics').classList.add('active');
  $('forumBreadcrumb').innerHTML='<span>MAUNN</span><span>›</span><span>FORUMS</span><span>›</span><span>'+escapeHtml(category?.name||'Discussion')+'</span><span>›</span><span>'+escapeHtml(topic.title)+'</span>';
  $('topicCategoryName').textContent=category?.name||'MAUNN FORUM';
  $('topicTitle').textContent=topic.title;
  $('topicOpened').textContent='STARTED BY '+(names.get(topic.created_by)?.name||'MAUNN ADMIN')+' · '+dateLabel(topic.created_at);
  $('topicPostCount').textContent=(replies||[]).length+' REPL'+((replies||[]).length===1?'Y':'IES');
  $('topicAdminTools').innerHTML=
    '<button class="btn small" id="togglePin">'+(topic.is_pinned?'UNPIN DISCUSSION':'PIN DISCUSSION')+'</button>'+
    '<button class="btn small" id="toggleLock">'+(topic.is_locked?'UNLOCK REPLIES':'LOCK REPLIES')+'</button>'+
    '<button class="btn danger small" id="deleteTopic">DELETE DISCUSSION</button>';
  $('topicPosts').innerHTML=rows.map(row=>{
    const author=names.get(row.author_id)||{name:'MAUNN Admin',admin:true};
    return '<article class="post '+(row.opening?'post-opening':'')+'">'+
      '<div class="post-author"><div class="author-avatar">'+escapeHtml(initials(author.name))+'</div><div><div class="author-name">'+escapeHtml(author.name)+'</div><div class="author-role">MAUNN ADMIN</div></div></div>'+
      '<div class="post-content"><div class="post-head"><span>'+(row.opening?'ORIGINAL POST':'REPLY')+'</span><span>'+escapeHtml(dateLabel(row.created_at))+'</span></div>'+
      '<div class="post-body">'+escapeHtml(row.body)+'</div></div></article>';
  }).join('');
  $('replyBox').hidden=topic.is_locked;
  if(topic.is_locked)setStatus('topicStatus','Replies are locked for this discussion.');
  else setStatus('topicStatus','');
  $('togglePin').addEventListener('click',()=>updateTopic({is_pinned:!activeTopic.is_pinned}));
  $('toggleLock').addEventListener('click',()=>updateTopic({is_locked:!activeTopic.is_locked}));
  $('deleteTopic').addEventListener('click',deleteTopic);
}
async function updateTopic(changes){
  if(!activeTopic)return;
  try{
    const {error}=await db.from('forum_topics').update({...changes,updated_at:new Date().toISOString()}).eq('id',activeTopic.id);
    if(error)throw error;
    setStatus('topicStatus','Discussion settings saved.','good');
    await loadTopic(activeTopic.id);
    await loadTopics();
  }catch(error){setStatus('topicStatus',error.message||'Could not update the discussion.','error')}
}
async function deleteTopic(){
  if(!activeTopic||!confirm('Delete this discussion and all of its replies? This cannot be undone.'))return;
  const id=activeTopic.id;
  try{
    const {error}=await db.from('forum_topics').delete().eq('id',id);
    if(error)throw error;
    activeTopic=null;
    await loadTopics();
    showIndex();
    setStatus('forumStatus','Discussion deleted.','good');
  }catch(error){setStatus('topicStatus',error.message||'Could not delete the discussion.','error')}
}
async function createCategory(event){
  event.preventDefault();
  const name=$('categoryName').value.trim();
  const description=$('categoryDescription').value.trim();
  if(!name)return;
  try{
    const nextOrder=categories.reduce((max,item)=>Math.max(max,Number(item.sort_order)||0),0)+10;
    const {error}=await db.from('forum_categories').insert({name,description,sort_order:nextOrder,created_by:currentUser.id});
    if(error)throw error;
    $('categoryForm').reset();
    hideModal('categoryModal');
    await loadCategories();
    await loadTopics();
    setStatus('forumStatus','Category created.','good');
  }catch(error){setStatus('globalStatus',error.message||'Could not create category.','error')}
}
async function createTopic(event){
  event.preventDefault();
  const categoryId=$('newTopicCategory').value;
  const title=$('newTopicTitle').value.trim();
  const openingPost=$('newTopicBody').value.trim();
  if(!categoryId||!title||!openingPost)return;
  try{
    const {data,error}=await db.from('forum_topics').insert({
      category_id:categoryId,title,opening_post:openingPost,created_by:currentUser.id,
      updated_at:new Date().toISOString(),last_activity_at:new Date().toISOString()
    }).select('id').single();
    if(error)throw error;
    $('topicForm').reset();
    hideModal('topicModal');
    await loadTopics();
    await loadTopic(data.id);
    setStatus('topicStatus','Discussion published.','good');
  }catch(error){setStatus('globalStatus',error.message||'Could not publish the discussion.','error')}
}
async function createReply(event){
  event.preventDefault();
  if(!activeTopic||activeTopic.is_locked)return;
  const body=$('replyBody').value.trim();
  if(!body)return;
  $('replySubmit').disabled=true;
  try{
    const now=new Date().toISOString();
    const {error}=await db.from('forum_posts').insert({topic_id:activeTopic.id,author_id:currentUser.id,body});
    if(error)throw error;
    const {error:updateError}=await db.from('forum_topics').update({updated_at:now,last_activity_at:now}).eq('id',activeTopic.id);
    if(updateError)throw updateError;
    $('replyBody').value='';
    await loadTopic(activeTopic.id);
    await loadTopics();
    setStatus('topicStatus','Your reply has been posted.','good');
  }catch(error){setStatus('topicStatus',error.message||'Could not post your reply.','error')}
  finally{$('replySubmit').disabled=false}
}
async function openTopicFromClick(id){
  try{
    await loadTopic(id);
    setStatus('topicStatus','');
  }catch(error){
    setStatus('forumStatus',error.message||'Could not open this discussion.','error');
  }
}
async function selectCategory(categoryId){
  selectedCategory=categoryId||null;
  activeTopic=null;
  showIndex();
  try{
    await loadTopics();
    showIndex();
  }catch(error){setStatus('forumStatus',error.message||'Could not load discussions.','error')}
}
async function initForum(){
  if(!window.supabase?.createClient){showDenied('The local Supabase library did not load. Reinstall MAUNN.');return}
  const cfg=window.MAUNN_SUPABASE_CONFIG||{};
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(cfg.url||''))||!String(cfg.publishableKey||'').startsWith('sb_publishable_')){
    showDenied('The MAUNN account service is not configured.');
    return;
  }
  try{
    db=window.supabase.createClient(cfg.url,cfg.publishableKey,{
      auth:{storage:{getItem:()=>window.maunnAuthStorage.getItem(),setItem:(_key,value)=>window.maunnAuthStorage.setItem(_key,value),removeItem:()=>window.maunnAuthStorage.removeItem()},storageKey:'maunn-app-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
    });
    const {data:{session},error:sessionError}=await db.auth.getSession();
    if(sessionError)throw sessionError;
    if(!session?.user){showDenied('Please sign in with a MAUNN Admin account.');return}
    currentUser=session.user;
    const {data:isAdmin,error:adminError}=await db.rpc('is_current_user_admin');
    if(adminError)throw new Error('Could not verify Admin permissions. Run the original MAUNN database migrations first.');
    if(isAdmin!==true){showDenied('This Forum workspace is restricted to MAUNN Admin accounts.');return}
    const {data:profile,error:profileError}=await db.from('profiles').select('id,username,is_admin').eq('id',currentUser.id).single();
    if(profileError)throw profileError;
    currentProfile=profile;
    $('forumUsername').textContent=(profile.username||currentUser.email||'MAUNN ADMIN').toUpperCase();
    $('forumWorkspace').hidden=false;
    await loadCategories();
    await loadTopics();
    showIndex();
    setStatus('forumStatus','Admin preview is ready. Only Admin accounts can access this workspace.','good');
  }catch(error){
    const message=String(error.message||error);
    if(/forum_categories|forum_topics|forum_posts|schema cache|does not exist/i.test(message)){
      showDenied('The Forum database is not installed yet. Run supabase/migrations/20261130_social_center_v4_admin_forum.sql in the Supabase SQL Editor after the existing MAUNN migrations.');
    }else{
      showDenied(message);
    }
  }
}

$('forumHome').addEventListener('click',()=>window.maunnLauncher.openApp('home').catch(error=>setStatus('globalStatus',error.message||'Could not open App Center.','error')));
$('deniedHome').addEventListener('click',()=>window.maunnLauncher.openApp('home').catch(()=>{}));
$('addCategoryBtn').addEventListener('click',()=>showModal('categoryModal'));
$('newTopicBtn').addEventListener('click',()=>{
  if(!categories.length){setStatus('forumStatus','Create a forum category before starting a discussion.','error');return}
  $('newTopicCategory').value=selectedCategory||categories[0].id;
  showModal('topicModal');
});
$('navForums').addEventListener('click',()=>selectCategory(null));
$('navAllTopics').addEventListener('click',()=>selectCategory(null));
$('categoryNav').addEventListener('click',event=>{
  const button=event.target.closest('[data-category]');
  if(button)selectCategory(button.dataset.category);
});
$('categoryGrid').addEventListener('click',event=>{
  const button=event.target.closest('[data-category]');
  if(button)selectCategory(button.dataset.category);
});
$('topicList').addEventListener('click',event=>{
  const button=event.target.closest('[data-topic]');
  if(button)openTopicFromClick(button.dataset.topic);
});
$('topicSearch').addEventListener('input',renderTopics);
$('categoryForm').addEventListener('submit',createCategory);
$('topicForm').addEventListener('submit',createTopic);
$('replyForm').addEventListener('submit',createReply);
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>hideModal(button.dataset.close)));
['categoryModal','topicModal'].forEach(id=>$(id).addEventListener('click',event=>{if(event.target.id===id)hideModal(id)}));

initForum();
