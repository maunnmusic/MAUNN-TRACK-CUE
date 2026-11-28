-- MAUNN Social Center schema
-- Run this file in the Supabase SQL Editor before allowing registration.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$')
);
create unique index if not exists profiles_username_lower_uq on public.profiles (lower(username));

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  granted_by uuid references auth.users(id)
);

create table if not exists public.app_bans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text not null default 'App access suspended',
  banned_at timestamptz not null default now(),
  banned_by uuid references auth.users(id)
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_not_self check (from_user <> to_user),
  constraint friend_requests_unique_pair unique (from_user,to_user)
);
create index if not exists friend_requests_to_status_idx on public.friend_requests(to_user,status);
create index if not exists friend_requests_from_status_idx on public.friend_requests(from_user,status);

create table if not exists public.file_shares (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 26214400),
  created_at timestamptz not null default now(),
  constraint file_shares_not_self check (sender_id <> recipient_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid references auth.users(id) on delete cascade,
  body text not null default '',
  attachment_id uuid references public.file_shares(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint chat_messages_body_size check (char_length(body) <= 3000),
  constraint chat_messages_has_content check (char_length(trim(body)) > 0 or attachment_id is not null)
);
create index if not exists chat_messages_global_idx on public.chat_messages(created_at desc) where recipient_id is null;
create index if not exists chat_messages_direct_idx on public.chat_messages(sender_id,recipient_id,created_at desc) where recipient_id is not null;

create or replace function public.is_current_user_banned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.app_bans where user_id = auth.uid());
$$;

create or replace function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid());
$$;

create or replace function public.are_friends(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friend_requests
    where status = 'accepted'
      and (user_a = auth.uid() or user_b = auth.uid())
      and ((from_user = user_a and to_user = user_b) or (from_user = user_b and to_user = user_a))
  );
$$;

revoke all on function public.is_current_user_banned() from public;
revoke all on function public.is_current_user_admin() from public;
revoke all on function public.are_friends(uuid,uuid) from public;
grant execute on function public.is_current_user_banned() to authenticated;
grant execute on function public.is_current_user_admin() to authenticated;
grant execute on function public.are_friends(uuid,uuid) to authenticated;

create or replace function public.handle_new_maunn_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  desired_username text;
begin
  desired_username := lower(coalesce(new.raw_user_meta_data->>'username',''));
  if desired_username !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'Username must be 3-24 characters using letters, numbers or underscore.';
  end if;
  insert into public.profiles(id,username) values(new.id,desired_username);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_maunn on auth.users;
create trigger on_auth_user_created_maunn
  after insert on auth.users
  for each row execute procedure public.handle_new_maunn_user();

alter table public.profiles enable row level security;
alter table public.app_admins enable row level security;
alter table public.app_bans enable row level security;
alter table public.friend_requests enable row level security;
alter table public.file_shares enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "Active users can find profiles" on public.profiles;
create policy "Active users can find profiles" on public.profiles
for select to authenticated
using (not public.is_current_user_banned());

drop policy if exists "Users can edit their own profile" on public.profiles;
create policy "Users can edit their own profile" on public.profiles
for update to authenticated
using (id = auth.uid() and not public.is_current_user_banned())
with check (id = auth.uid() and not public.is_current_user_banned() and username ~ '^[a-z0-9_]{3,24}$');

drop policy if exists "Users can see own admin marker and admins can see all" on public.app_admins;
create policy "Users can see own admin marker and admins can see all" on public.app_admins
for select to authenticated
using (user_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "Users can see own ban marker and admins can see all" on public.app_bans;
create policy "Users can see own ban marker and admins can see all" on public.app_bans
for select to authenticated
using (user_id = auth.uid() or public.is_current_user_admin());

drop policy if exists "Participants can read friend requests" on public.friend_requests;
create policy "Participants can read friend requests" on public.friend_requests
for select to authenticated
using ((from_user = auth.uid() or to_user = auth.uid()) and not public.is_current_user_banned());

drop policy if exists "Users can send friend requests" on public.friend_requests;
create policy "Users can send friend requests" on public.friend_requests
for insert to authenticated
with check (from_user = auth.uid() and to_user <> auth.uid() and status = 'pending' and not public.is_current_user_banned());

drop policy if exists "Recipient can accept or reject friend requests" on public.friend_requests;
create policy "Recipient can accept or reject friend requests" on public.friend_requests
for update to authenticated
using (to_user = auth.uid() and status = 'pending' and not public.is_current_user_banned())
with check (to_user = auth.uid() and status in ('accepted','rejected') and not public.is_current_user_banned());

drop policy if exists "Participants can read file shares" on public.file_shares;
create policy "Participants can read file shares" on public.file_shares
for select to authenticated
using ((sender_id = auth.uid() or recipient_id = auth.uid()) and not public.is_current_user_banned());

drop policy if exists "Friends can share zip metadata" on public.file_shares;
create policy "Friends can share zip metadata" on public.file_shares
for insert to authenticated
with check (
  sender_id = auth.uid()
  and recipient_id <> auth.uid()
  and public.are_friends(sender_id,recipient_id)
  and storage_path like auth.uid()::text || '/%'
  and lower(file_name) like '%.zip'
  and file_size <= 26214400
  and not public.is_current_user_banned()
);

drop policy if exists "Active users can read community and friend messages" on public.chat_messages;
create policy "Active users can read community and friend messages" on public.chat_messages
for select to authenticated
using (
  not public.is_current_user_banned()
  and (
    recipient_id is null
    or (
      (sender_id = auth.uid() or recipient_id = auth.uid())
      and public.are_friends(sender_id,recipient_id)
    )
  )
);

drop policy if exists "Active users can send community and friend messages" on public.chat_messages;
create policy "Active users can send community and friend messages" on public.chat_messages
for insert to authenticated
with check (
  sender_id = auth.uid()
  and not public.is_current_user_banned()
  and char_length(body) <= 3000
  and (
    recipient_id is null
    or (
      recipient_id <> auth.uid()
      and public.are_friends(sender_id,recipient_id)
    )
  )
  and (
    attachment_id is null
    or exists (
      select 1 from public.file_shares fs
      where fs.id = attachment_id
        and fs.sender_id = auth.uid()
        and fs.recipient_id = recipient_id
    )
  )
);

grant select on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (username) on public.profiles to authenticated;

grant select on public.app_admins, public.app_bans to authenticated;
grant select, insert on public.friend_requests to authenticated;
revoke update on public.friend_requests from authenticated;
grant update (status, updated_at) on public.friend_requests to authenticated;

grant select, insert on public.file_shares to authenticated;
grant select, insert on public.chat_messages to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('friend-zip-shares','friend-zip-shares',false,26214400,array['application/zip','application/x-zip-compressed','application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = 26214400, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users upload their own friend zip files" on storage.objects;
create policy "Users upload their own friend zip files" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'friend-zip-shares'
  and (storage.foldername(name))[1] = auth.uid()::text
  and not public.is_current_user_banned()
);

drop policy if exists "Only owners and named recipients can read friend zip files" on storage.objects;
create policy "Only owners and named recipients can read friend zip files" on storage.objects
for select to authenticated
using (
  bucket_id = 'friend-zip-shares'
  and not public.is_current_user_banned()
  and (
    owner_id = auth.uid()::text
    or exists (
      select 1 from public.file_shares fs
      where fs.storage_path = name and fs.recipient_id = auth.uid()
    )
  )
);

alter table public.chat_messages replica identity full;
do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then
  null;
end $$;
