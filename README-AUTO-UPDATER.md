# MAUNN APP SUITE — GitHub Auto-Updater

Repository: https://github.com/maunnmusic/MAUNN-TRACK-CUE

## Version 1.0.6

The desktop app now starts at **MAUNN LOGIN**. After authentication it opens the **MAUNN APP CENTER**, where members can choose:

- **MAUNN TRACK CUE** — the existing cue list, review desk, Discord import and Twitch chat.
- **MAUNN PRODUCTION TOOLS** — the green/purple/grey production workspace using the same Granse, Brigends Expanded and Phonk fonts as Track Cue.
- **MAUNN SOCIAL CENTER** — friends, direct messages, All Chat, ZIP sharing and an Admin page for authorised administrators.

### Production Tools MIDI Generator

The MIDI content selector creates one of five original arrangements:
- **Chords**
- **Bassline**
- **Melody**
- **Arpeggio**
- **Chords + Melody**

Set BPM, key, length in bars, genre and an optional artist mood reference. The MIDI contains only the selected musical parts. The artist field is a variation seed/reference and does not copy an existing artist's melodies.

The WAV/MP3-to-MIDI tool remains a best-effort monophonic pitch-line detector, not full polyphonic stem separation. It analyses up to the first 45 seconds. The FL Studio shortcut reference contains 222 searchable entries and includes a link to Image-Line's reference.

## Supabase project configured in version 1.0.7

The public Supabase project URL and publishable key are now configured. The database migration, email provider settings, GitHub deployment secrets, and Edge Function deployment still need to be completed before registration and Social Center are live.

## Important: online accounts require your Supabase project

The account, friendship, chat, file-sharing and moderation services use Supabase. The public repository contains the client and secure database/Edge Function setup, but **does not contain your Supabase project URL or publishable key**. Until you connect and configure your own project, registration and Social Center will show a setup message and will not enable App Center access.

Follow **[SUPABASE-SETUP.md](SUPABASE-SETUP.md)**:
1. Create a Supabase project and fill in `supabase-config.js` with its project URL and `sb_publishable_...` key.
2. Run `supabase/migrations/20261128_social_center.sql` in the Supabase SQL Editor.
3. Enable email signup/confirmation and configure a production SMTP sender.
4. Add GitHub Actions secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF`, then run **Deploy MAUNN Social Center backend**.
5. Register your own account, confirm your email, and use `SUPABASE-BOOTSTRAP-ADMIN.sql` to grant the first Admin role.

Never put a Supabase Secret/service-role key in this public repository or desktop client. Admin functions use privileged keys only in Supabase's server-side environment.

## Security model

- Passwords are handled by Supabase Auth; they are not stored in the app's files.
- User ID is the Supabase Auth UUID.
- Remember Me stores the auth session using Electron's encrypted `safeStorage`; with Remember Me off, session data remains in memory only until the app closes.
- The main Electron process checks the signed-in session and ban status before opening workspaces, and rechecks while a workspace is open.
- Profiles, friend requests, chats and file shares use Postgres Row Level Security.
- Direct messages and ZIP shares are only available between accepted friends. ZIP files are limited to 25 MB and stored in a private bucket.
- Admin role changes and bans are verified in server-side Edge Functions. A client cannot grant itself Admin privileges.

## Publish the Windows installer

After configuring Supabase, open GitHub **Actions** and run **Build and publish MAUNN TRACK CUE (Windows)** on `main`. GitHub Actions builds and publishes `MAUNN-TRACK-CUE-Setup-1.0.6.exe`, `latest.yml` and the blockmap to release `v1.0.6`.

Existing updater-enabled installations can then detect the new release. Older 1.0.0 installations did not include the updater and must first install the 1.0.1 bootstrap version manually.
