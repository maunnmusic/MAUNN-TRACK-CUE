# MAUNN 1.3.0 — Social Center and App Center Update

## Social Center
- Enlarged the signed-in username in the header; clicking it opens YOUR PROFILE.
- YOUR PROFILE always opens the signed-in member's own profile.
- Other member profiles use a temporary, username-specific profile tab.
- Navigation tabs share the full available application width.
- Added the ONLINE USERS tab with clickable member profiles.
- Added green online and grey offline dots to profile and member avatars.
- Added online/offline profile status, account creation date, friend count, and accumulated online time.
- Added admin-managed custom coloured profile tags shown on public profiles.
- Moved profile links to the profile header and styled SoundCloud orange, Spotify green and Twitch purple with hover effects.
- Added per-account notification sound controls.

## Notifications and updates
- Changed announcements and notification alerts to compact pop-up cards.
- Added a dedicated update-ready card when an update finishes downloading.
- Added a shared online-member count to the Social Center App Center card.

## App Center
- Removed feature tag chips from application cards.
- Added a light sweep hover effect to application cards.
- Added a subtle hover glow to the MAUNN logo.
- Changed application buttons to larger, bold Granse text.
- Set the chooser description to white: “Choose which MAUNN application to open”.

## Required Supabase migration
After the v2 migration has been applied, run:
`supabase/migrations/20261130_social_center_v3.sql`
This adds profile tags, presence tracking, profile statistics and notification-sound preferences.
