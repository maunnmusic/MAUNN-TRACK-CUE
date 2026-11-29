# MAUNN Forum · Admin Preview

The Forum is a separate Electron workspace being developed privately before it is made available to regular MAUNN members.

## Access control

The preview is Admin-only in three layers:

1. The App Center displays the Forum card only when the signed-in profile has the Admin marker.
2. The Electron main process checks the signed-in account against the private `app_admins` table before opening `forum.html`.
3. Supabase Row Level Security protects every Forum table. Non-admin accounts cannot read, create, update or delete forum categories, discussions or replies, even if they bypass the user interface.

The Forum uses the existing MAUNN Admin table and authentication. It does not introduce a second login system.

## First-time database setup

After the original three MAUNN migrations have run, apply:

```
supabase/migrations/20261130_social_center_v4_admin_forum.sql
```

This creates:

- `forum_categories`: category name, description and ordering.
- `forum_topics`: discussion title, opening post, category, pin and lock state.
- `forum_posts`: replies to discussions.

The migration depends on `public.is_current_user_admin()` and `public.is_current_user_banned()` from the original Social Center migration. Apply the migrations in the order documented in `SUPABASE-SETUP.md`.

## Current preview features

- Browse all categories and latest discussions.
- Create forum categories.
- Start discussions with an opening post.
- Read replies and post new replies.
- Pin or unpin discussions.
- Lock or unlock replies.
- Delete discussions.

This is a development preview, not a complete public forum system yet. Member-facing permissions, moderation queues, attachments, reactions, topic subscriptions, notifications and public rollout controls are intentionally not enabled.

## Villain 4.7.8 visual reference

The uploaded `Villain 4.7.8.xml` is an IPSFocus theme export for Invision Community 4.7.8. It contains theme CSS and global templates; it is not an exported Forum application or a database/backend package.

The MAUNN preview uses a native Villain-inspired port of the theme CSS and global-template structure:

- A sticky primary header with 8px backdrop blur, dark lower border and subtle shadow.
- A separate translucent user bar with inset shadow treatment.
- A near-black translucent content surface.
- Dark breadcrumbs with 38px height and square corners.
- Translucent navigation hover and active states.
- Flat, compact bordered category and topic rows.
- Section headings separated from list boxes.
- Topic post headers at 42px and 14px body text with 1.6 line height.
- Square controls and boxes with subtle borders and restrained shadows.

The theme stylesheet is `forum-villain.css`, linked by `forum.html` and included in the Windows application build. The packaging step validates that the stylesheet is present, so the themed Forum loads in packaged builds as well as development.

The Forum remains a native MAUNN Electron workspace using the existing MAUNN dark UI palette. No IPS PHP application code or theme-owned image resources are required.
