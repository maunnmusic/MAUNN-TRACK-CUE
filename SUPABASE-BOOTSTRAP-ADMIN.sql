-- Run this in Supabase SQL Editor only after registering and confirming your own MAUNN account.
-- Replace the email with the email address you registered with.
insert into public.app_admins (user_id)
select id
from auth.users
where lower(email) = lower('YOUR_REGISTERED_EMAIL@example.com')
on conflict (user_id) do nothing;

-- Verify the first Admin account:
select p.username, u.email, a.user_id, a.created_at
from public.app_admins a
join auth.users u on u.id = a.user_id
join public.profiles p on p.id = a.user_id;
