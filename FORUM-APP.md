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

The MAUNN preview now uses a closer Villain-style port of the uploaded theme CSS and global-template structure:

- A sticky primary header with the source theme's 8px backdrop blur, dark lower border and 1px/5px shadow.
- A separate translucent user bar with the Villain 0.84 opacity and inset shadow treatment.
- The content wrapper uses the source's near-black 0.93 opacity surface and inset shadow.
- Breadcrumbs use the Villain dark-scheme treatment, 38px height and square corners.
- Navigation hover/active states use the source's translucent black fills and inset active shadow.
- Forum category/topic lists are flat, compact bordered rows rather than rounded gradient cards.
- Section headings are separated from their list boxes, matching the Villain section-title option.
- Topic posts use 42px headers and 14px body text with 1.6 line height.
- Inputs, boxes and navigation use square corners, with subtle 1px borders and restrained shadows.

The Forum is implemented as a native MAUNN Electron workspace and uses the existing MAUNN dark UI palette. No IPS PHP application code or theme-owned image resources are required by the preview.
