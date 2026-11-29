-- MAUNN Forum v1: private Admin-only forum workspace.
-- Run after 20261130_social_center_v3.sql.
-- This first development release is deliberately restricted to MAUNN Admins.

create table if not exists public.forum_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 240),
  sort_order integer not null default 0,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create unique index if not exists forum_categories_name_lower_uq
  on public.forum_categories (lower(name));
create index if not exists forum_categories_sort_idx
  on public.forum_categories (sort_order, name);

create table if not exists public.forum_topics (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.forum_categories(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 140),
  opening_post text not null check (char_length(trim(opening_post)) between 1 and 12000),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  is_pinned boolean not null default false,
  is_locked boolean not null default false
);
create index if not exists forum_topics_category_activity_idx
  on public.forum_topics(category_id, is_pinned desc, last_activity_at desc);
create index if not exists forum_topics_activity_idx
  on public.forum_topics(last_activity_at desc);

create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.forum_topics(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 12000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists forum_posts_topic_created_idx
  on public.forum_posts(topic_id, created_at asc);

alter table public.forum_categories enable row level security;
alter table public.forum_topics enable row level security;
alter table public.forum_posts enable row level security;

-- Categories: only active MAUNN Admins can view or manage the private forum structure.
drop policy if exists "Forum admins can read categories" on public.forum_categories;
create policy "Forum admins can read categories" on public.forum_categories
for select to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Forum admins can create categories" on public.forum_categories;
create policy "Forum admins can create categories" on public.forum_categories
for insert to authenticated
with check (created_by = auth.uid() and public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Forum admins can update categories" on public.forum_categories;
create policy "Forum admins can update categories" on public.forum_categories
for update to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned())
with check (public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Forum admins can delete categories" on public.forum_categories;
create policy "Forum admins can delete categories" on public.forum_categories
for delete to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned());

-- Topics: all forum records are private to Admins during development.
drop policy if exists "Forum admins can read topics" on public.forum_topics;
create policy "Forum admins can read topics" on public.forum_topics
for select to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Forum admins can create topics" on public.forum_topics;
create policy "Forum admins can create topics" on public.forum_topics
for insert to authenticated
with check (
  created_by = auth.uid()
  and public.is_current_user_admin()
  and not public.is_current_user_banned()
  and exists (
    select 1 from public.forum_categories c where c.id = category_id
  )
);

drop policy if exists "Forum admins can update topics" on public.forum_topics;
create policy "Forum admins can update topics" on public.forum_topics
for update to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned())
with check (public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Forum admins can delete topics" on public.forum_topics;
create policy "Forum admins can delete topics" on public.forum_topics
for delete to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned());

-- Replies: only Admins can read or contribute, and locked topics cannot receive replies.
drop policy if exists "Forum admins can read posts" on public.forum_posts;
create policy "Forum admins can read posts" on public.forum_posts
for select to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Forum admins can reply to unlocked topics" on public.forum_posts;
create policy "Forum admins can reply to unlocked topics" on public.forum_posts
for insert to authenticated
with check (
  author_id = auth.uid()
  and public.is_current_user_admin()
  and not public.is_current_user_banned()
  and exists (
    select 1 from public.forum_topics t
    where t.id = topic_id and not t.is_locked
  )
);

drop policy if exists "Forum admins can update posts" on public.forum_posts;
create policy "Forum admins can update posts" on public.forum_posts
for update to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned())
with check (public.is_current_user_admin() and not public.is_current_user_banned());

drop policy if exists "Forum admins can delete posts" on public.forum_posts;
create policy "Forum admins can delete posts" on public.forum_posts
for delete to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned());

grant select, insert, update, delete on public.forum_categories to authenticated;
grant select, insert, update, delete on public.forum_topics to authenticated;
grant select, insert, update, delete on public.forum_posts to authenticated;

-- Keep topic activity current whenever a reply is published.
create or replace function public.maunn_forum_touch_topic()
returns trigger
language plpgsql
security definer
set search_path = public
as $maunn$
begin
  update public.forum_topics
  set updated_at = now(), last_activity_at = now()
  where id = new.topic_id;
  return new;
end;
$maunn$;

drop trigger if exists maunn_forum_post_activity on public.forum_posts;
create trigger maunn_forum_post_activity
after insert on public.forum_posts
for each row execute function public.maunn_forum_touch_topic();

revoke all on function public.maunn_forum_touch_topic() from public, anon, authenticated;
