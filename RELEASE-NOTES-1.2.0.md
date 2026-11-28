# MAUNN 1.2.0 — App Suite Update

## Social Center
- Added editable public profiles with a profile logo, short bio, SoundCloud, Spotify and Twitch links.
- Added a public Profile tab and profile viewing from user search, friend lists, chat messages and the admin directory.
- Added profile-to-DM shortcut for accepted friends.
- Usernames are displayed in uppercase without the @ prefix.
- Admin accounts are marked in public profiles and beside chat messages.
- Added red unread indicators for friend requests and direct messages.
- Added persistent notifications for friend requests, direct messages and announcements.
- Added admin-only community announcements, delivered as in-app announcement pop-ups across MAUNN workspaces.
- Added MAUNN logo to the Social Center header and App Center card.
- Social Center typography now uses Brigends only for the SOCIAL CENTER page title and Granse for other visible text.

## App Center
- Added shared account settings, notifications and manual update checks.
- Added an unread-notification indicator to the Social Center application card.
- Increased the size of the application chooser subtitle and set it in Brigends.
- Added the MAUNN logo above the cards and to the Social Center card.

## Production Tools and Track Cue
- Added shared account settings, notifications and update checks to Production Tools and Track Cue.
- Production Tools uses Brigends only for its page title and Granse for other content.
- Shifted Production Tools header and content layout left.
- All MAUNN windows launch fullscreen.

## Database update required
Before using the new profile, notification and announcement features, run:
`supabase/migrations/20261129_social_center_v2.sql`
in the connected Supabase project's SQL Editor, after the original Social Center migration has already been applied.
