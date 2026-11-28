-- MAUNN Social Center v2: profiles, notifications and announcements.
-- Run after 20261128_social_center.sql in the Supabase SQL Editor.

alter table public.profiles
  add column if not exists avatar_url text not null default '',
  add column if not exists description text not null default '',
  add column if not exists soundcloud_url text not null default '',
  add column if not exists spotify_url text not null default '',
  add column if not exists twitch_url text not null default '',
  add column if not exists is_admin boolean not null default false;

alter table public.profiles
  drop constraint if exists profiles_description_length;
alter table public.profiles
  add constraint profiles_description_length check (char_length(description) <= 280);


-- Public role marker used for chat badges; users cannot edit this field.
create or replace function public.sync_maunn_profile_admin_marker()
returns trigger
language plpgsql
security definer
set search_path = public
as $maunn$
begin
  if tg_op = 'INSERT' then
    update public.profiles set is_admin = true where id = new.user_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.profiles set is_admin = false where id = old.user_id;
    return old;
  end if;
  return null;
end;
$maunn$;

update public.profiles p
set is_admin = exists(select 1 from public.app_admins a where a.user_id = p.id);

drop trigger if exists maunn_sync_admin_profile_insert on public.app_admins;
create trigger maunn_sync_admin_profile_insert
after insert on public.app_admins
for each row execute function public.sync_maunn_profile_admin_marker();

drop trigger if exists maunn_sync_admin_profile_delete on public.app_admins;
create trigger maunn_sync_admin_profile_delete
after delete on public.app_admins
for each row execute function public.sync_maunn_profile_admin_marker();


create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 100),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists announcements_created_idx on public.announcements(created_at desc);

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  notification_type text not null check (notification_type in ('friend_request','direct_message','announcement')),
  title text not null,
  body text not null default '',
  entity_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists user_notifications_unread_idx
  on public.user_notifications(recipient_id,created_at desc) where read_at is null;

alter table public.announcements enable row level security;
alter table public.user_notifications enable row level security;

drop policy if exists "Members can read announcements" on public.announcements;
create policy "Members can read announcements" on public.announcements
for select to authenticated
using (not public.is_current_user_banned());

drop policy if exists "Only admins can publish announcements" on public.announcements;
create policy "Only admins can publish announcements" on public.announcements
for insert to authenticated
with check (created_by = auth.uid() and public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Users can read their notifications" on public.user_notifications;
create policy "Users can read their notifications" on public.user_notifications
for select to authenticated
using (recipient_id = auth.uid() and not public.is_current_user_banned());

drop policy if exists "Users can mark their notifications as read" on public.user_notifications;
create policy "Users can mark their notifications as read" on public.user_notifications
for update to authenticated
using (recipient_id = auth.uid() and not public.is_current_user_banned())
with check (recipient_id = auth.uid() and not public.is_current_user_banned());

grant select on public.announcements to authenticated;
grant insert (title,body,created_by) on public.announcements to authenticated;
grant select on public.user_notifications to authenticated;
revoke update on public.user_notifications from authenticated;
grant update (read_at) on public.user_notifications to authenticated;

revoke update on public.profiles from authenticated;
grant update (username,avatar_url,description,soundcloud_url,spotify_url,twitch_url) on public.profiles to authenticated;

-- Notification creation is server-side (trigger security definer); users cannot forge alerts.
create or replace function public.notify_maunn_friend_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare sender_name text;
begin
  select username into sender_name from public.profiles where id = new.from_user;
  insert into public.user_notifications(recipient_id,actor_id,notification_type,title,body,entity_id)
  values(new.to_user,new.from_user,'friend_request','NEW FRIEND REQUEST',coalesce(upper(sender_name),'A MAUNN MEMBER') || ' sent you a friend request.',new.id);
  return new;
end;
$$;

drop trigger if exists maunn_notify_friend_request on public.friend_requests;
create trigger maunn_notify_friend_request
after insert on public.friend_requests
for each row when (new.status = 'pending')
execute function public.notify_maunn_friend_request();

create or replace function public.notify_maunn_direct_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare sender_name text;
begin
  if new.recipient_id is null then return new; end if;
  select username into sender_name from public.profiles where id = new.sender_id;
  insert into public.user_notifications(recipient_id,actor_id,notification_type,title,body,entity_id)
  values(new.recipient_id,new.sender_id,'direct_message','NEW DIRECT MESSAGE',
    coalesce(upper(sender_name),'A MAUNN MEMBER') || ' sent you a message.',new.id);
  return new;
end;
$$;

drop trigger if exists maunn_notify_direct_message on public.chat_messages;
create trigger maunn_notify_direct_message
after insert on public.chat_messages
for each row when (new.recipient_id is not null)
execute function public.notify_maunn_direct_message();

create or replace function public.notify_maunn_announcement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_notifications(recipient_id,actor_id,notification_type,title,body,entity_id)
  select p.id,new.created_by,'announcement',new.title,new.body,new.id
  from public.profiles p;
  return new;
end;
$$;

drop trigger if exists maunn_notify_announcement on public.announcements;
create trigger maunn_notify_announcement
after insert on public.announcements
for each row execute function public.notify_maunn_announcement();

revoke all on function public.notify_maunn_friend_request() from public, anon, authenticated;
revoke all on function public.notify_maunn_direct_message() from public, anon, authenticated;
revoke all on function public.notify_maunn_announcement() from public, anon, authenticated;
revoke all on function public.sync_maunn_profile_admin_marker() from public, anon, authenticated;


-- Public profile logos; only the authenticated owner can upload, replace or remove their own file.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('profile-logos','profile-logos',true,3145728,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set
  public=true,
  file_size_limit=3145728,
  allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop policy if exists "Profile logos are public" on storage.objects;
create policy "Profile logos are public" on storage.objects
for select to public
using(bucket_id='profile-logos');

drop policy if exists "Users upload their own profile logos" on storage.objects;
create policy "Users upload their own profile logos" on storage.objects
for insert to authenticated
with check(
  bucket_id='profile-logos'
  and (storage.foldername(name))[1]=auth.uid()::text
  and not public.is_current_user_banned()
);

drop policy if exists "Users update their own profile logos" on storage.objects;
create policy "Users update their own profile logos" on storage.objects
for update to authenticated
using(bucket_id='profile-logos' and (storage.foldername(name))[1]=auth.uid()::text and not public.is_current_user_banned())
with check(bucket_id='profile-logos' and (storage.foldername(name))[1]=auth.uid()::text and not public.is_current_user_banned());

drop policy if exists "Users delete their own profile logos" on storage.objects;
create policy "Users delete their own profile logos" on storage.objects
for delete to authenticated
using(bucket_id='profile-logos' and (storage.foldername(name))[1]=auth.uid()::text and not public.is_current_user_banned());

alter table public.user_notifications replica identity full;
do $$
begin
  alter publication supabase_realtime add table public.user_notifications;
exception when duplicate_object then null;
end $$;

