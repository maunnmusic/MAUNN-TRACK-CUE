# MAUNN v1.3.6 — Suite polish and chat improvements

- Added a smooth return-to-App-Center exit transition from Production Tools and Social Center.
- Added animated panel transitions and theme-matched glow-sweep tab hover effects.
- Replaced default scrollbars with green Production Tools and purple Social Center scrollbars.
- Anchored both suite footers to the bottom of the viewport on short pages.
- Social Center chat now sends with Enter; Shift+Enter inserts a line break.
- Custom profile tags appear alongside chat authors.
- Enlarged chat message cards and added admin-only message deletion controls.
- Added a Supabase migration that grants chat-message deletion only to current admins.

Apply `supabase/migrations/20261130_social_center_v5_chat_moderation.sql` in Supabase SQL Editor before using admin message deletion.
