-- MAUNN Social Center v3: custom member tags, live presence, profile stats and sound preference.
-- Run after 20261129_social_center_v2.sql.

alter table public.profiles
  add column if not exists notification_sound_enabled boolean not null default true;

create table if not exists public.user_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  total_online_seconds bigint not null default 0 check(total_online_seconds >= 0)
);
alter table public.user_presence enable row level security;
drop policy if exists "Members can view presence" on public.user_presence;
create policy "Members can view presence" on public.user_presence
for select to authenticated
using(not public.is_current_user_banned());
grant select on public.user_presence to authenticated;

create table if not exists public.profile_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tag_text text not null check(char_length(trim(tag_text)) between 1 and 28),
  color text not null default '#b49cff' check(color ~ '^#[0-9a-fA-F]{6}$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists profile_tags_user_idx on public.profile_tags(user_id,created_at);
alter table public.profile_tags enable row level security;
drop policy if exists "Members can view profile tags" on public.profile_tags;
create policy "Members can view profile tags" on public.profile_tags
for select to authenticated
using(not public.is_current_user_banned());
drop policy if exists "Only admins can add profile tags" on public.profile_tags;
create policy "Only admins can add profile tags" on public.profile_tags
for insert to authenticated
with check(created_by=auth.uid() and public.is_current_user_admin() and not public.is_current_user_banned());
drop policy if exists "Only admins can remove profile tags" on public.profile_tags;
create policy "Only admins can remove profile tags" on public.profile_tags
for delete to authenticated
using(public.is_current_user_admin() and not public.is_current_user_banned());
grant select on public.profile_tags to authenticated;
grant insert(user_id,tag_text,color,created_by) on public.profile_tags to authenticated;
grant delete on public.profile_tags to authenticated;

revoke update on public.profiles from authenticated;
grant update (username,avatar_url,description,soundcloud_url,spotify_url,twitch_url,notification_sound_enabled) on public.profiles to authenticated;

create or replace function public.maunn_presence_heartbeat()
returns void
language plpgsql
security definer
set search_path=public
as $maunn$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if public.is_current_user_banned() then raise exception 'Account suspended'; end if;
  insert into public.user_presence(user_id,last_seen_at,total_online_seconds)
  values(uid,now(),0)
  on conflict(user_id) do update set
    total_online_seconds=public.user_presence.total_online_seconds
      + least(90::numeric,greatest(0::numeric,extract(epoch from (now()-public.user_presence.last_seen_at))))::bigint,
    last_seen_at=now();
end;
$maunn$;

create or replace function public.maunn_profile_stats(target_user_id uuid)
returns table(account_created timestamptz,friend_count bigint,total_online_seconds bigint,is_online boolean,last_seen_at timestamptz)
language plpgsql
stable
security definer
set search_path=public
as $maunn$
begin
  if auth.uid() is null or public.is_current_user_banned() then raise exception 'Authentication required'; end if;
  return query
  select p.created_at,
    (select count(distinct case when fr.from_user=target_user_id then fr.to_user else fr.from_user end)
       from public.friend_requests fr
      where fr.status='accepted' and (fr.from_user=target_user_id or fr.to_user=target_user_id)),
    coalesce(up.total_online_seconds,0)
      + case when up.last_seen_at >= now()-interval '120 seconds'
             then least(120::numeric,greatest(0::numeric,extract(epoch from(now()-up.last_seen_at))))::bigint
             else 0 end,
    coalesce(up.last_seen_at >= now()-interval '120 seconds',false),
    up.last_seen_at
  from public.profiles p
  left join public.user_presence up on up.user_id=p.id
  where p.id=target_user_id;
end;
$maunn$;

create or replace function public.maunn_online_users()
returns table(user_id uuid,username text,avatar_url text,is_admin boolean,last_seen_at timestamptz)
language sql
stable
security definer
set search_path=public
as $maunn$
  select p.id,p.username,p.avatar_url,p.is_admin,up.last_seen_at
  from public.user_presence up
  join public.profiles p on p.id=up.user_id
  where up.last_seen_at >= now()-interval '120 seconds'
    and auth.uid() is not null
    and not public.is_current_user_banned()
  order by up.last_seen_at desc;
$maunn$;

revoke all on function public.maunn_presence_heartbeat() from public,anon;
revoke all on function public.maunn_profile_stats(uuid) from public,anon;
revoke all on function public.maunn_online_users() from public,anon;
grant execute on function public.maunn_presence_heartbeat() to authenticated;
grant execute on function public.maunn_profile_stats(uuid) to authenticated;
grant execute on function public.maunn_online_users() to authenticated;

alter table public.user_presence replica identity full;
do $maunn$
begin
  alter publication supabase_realtime add table public.user_presence;
exception when duplicate_object then null;
end;
$maunn$;
