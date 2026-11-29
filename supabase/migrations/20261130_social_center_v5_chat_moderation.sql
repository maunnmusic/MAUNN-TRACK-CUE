-- MAUNN Social Center v5: admin chat moderation
-- Apply after Social Center v4. Restrict chat deletion to current admins.

drop policy if exists "Admins can delete chat messages" on public.chat_messages;
create policy "Admins can delete chat messages" on public.chat_messages
for delete to authenticated
using (public.is_current_user_admin() and not public.is_current_user_banned());

grant delete on public.chat_messages to authenticated;
