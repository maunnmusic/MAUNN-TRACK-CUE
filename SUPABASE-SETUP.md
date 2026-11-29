# MAUNN online accounts and Social Center setup

The desktop app now requires an authenticated account before opening the App Center. Online registration, friends, All Chat, ZIP sharing, and admin moderation use Supabase Auth, Postgres Row Level Security, Storage, Realtime, and Edge Functions.

MAUNN is connected to the Supabase project configured in `supabase-config.js`. The public publishable key is safe to distribute with the desktop app; all user data is protected by database policies. Do not add a secret/service-role key to the app.

## 1. Supabase project connection

MAUNN already contains the project's public URL and publishable key in `supabase-config.js`. No additional client key is required for this update.

Never put a Supabase **Secret** key or legacy **service_role** key in `supabase-config.js`, the renderer, or any public GitHub file. The admin Edge Functions use their server-side environment for privileged operations.

## 2. Create the Social Center database and storage buckets

1. In Supabase, open **SQL Editor → New query**.
2. Run the original migration `supabase/migrations/20261128_social_center.sql` if it has not already been applied.
3. Run `supabase/migrations/20261129_social_center_v2.sql`. This adds editable public profiles, profile-logo storage, admin role markers, persistent notifications, and announcement broadcasts.
4. Then run `supabase/migrations/20261130_social_center_v3.sql`. This adds administrator-managed coloured profile tags, online presence and time tracking, profile statistics, and the per-account notification sound preference.
5. Run `supabase/migrations/20261130_social_center_v4_admin_forum.sql`. This adds the private Forum categories, discussions and replies. Every Forum table is protected by Row Level Security and only accounts in `app_admins` can read or change Forum content.
6. Confirm all four migrations have completed successfully. The project should contain the original private `friend-zip-shares` bucket and the public `profile-logos` bucket.
6. In **Authentication → Providers → Email**, enable **Allow new users to sign up** and decide whether **Confirm email** should be enabled. With confirmation enabled, users click the email link, return to MAUNN, and sign in.
7. In **Authentication → URL Configuration**, set **Site URL** to:
   `https://github.com/maunnmusic/MAUNN-TRACK-CUE/releases/latest`
   Add this exact URL under **Redirect URLs** as well.
8. In **Authentication → Emails → SMTP Settings**, enable custom SMTP and enter your verified sender's SMTP credentials. Use the sender address that your provider has authorized.

The policies restrict profiles to signed-in members, restrict profile-logo uploads to each user's own folder, keep ZIP sharing private between friends, and restrict announcement publishing and custom profile tags to admins. The Forum has an additional Admin-only gate in the Electron main process and Admin-only Row Level Security on every Forum table; it is a private development preview and is not available to ordinary members. Direct messages and friend requests generate persistent unread notifications. Account presence refreshes every 45 seconds and is considered online for 120 seconds after the last heartbeat; online time is accumulated while MAUNN is open.

## 3. Deploy the admin Edge Functions

Two server-side functions are included:

- `social-admin-users`: lists registered users and their admin/ban status.
- `social-admin-action`: promotes/demotes admins and bans/unbans accounts.

They verify the caller's JWT and check the private `app_admins` table before doing any privileged work. The service/secret key is read only from Supabase's server environment; it is never shipped in the Electron app.

### Deploy through GitHub Actions (no local terminal)

1. In Supabase, create an access token in **Account → Access Tokens** and copy your project reference ID from the project's URL.
2. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**.
3. Add `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF`.
4. Open the GitHub **Actions** tab and run **Deploy MAUNN Social Center backend**.

Supabase's Edge Functions runtime supplies its own project URL and key environment variables. The functions support the current publishable/secret key maps, as well as the legacy environment variable names.

## 4. Give yourself the first Admin account

No account is made admin automatically, and a client cannot promote itself.

1. Register your own MAUNN account and confirm your email.
2. Sign in once so the user appears in Supabase **Authentication → Users**.
3. Open **SQL Editor** and run `SUPABASE-BOOTSTRAP-ADMIN.sql` after replacing `YOUR_REGISTERED_EMAIL@example.com` with your own registered email.
4. Reopen MAUNN Social Center. You will now see the **ADMIN** tab and can promote other users, ban users, or restore access.

After the first administrator is established, further role changes are made in the Social Center Admin page and are checked by the server-side Edge Functions.

## 5. Build the Windows app

After committing `supabase-config.js` and deploying the database/functions, run the repository's **Build and publish MAUNN TRACK CUE (Windows)** workflow from the GitHub Actions tab. The current planned suite release is **1.3.6** (code pushed to `main`; Windows release publication is a separate step). It includes the private Admin Forum workspace and login-time mandatory update checks. The resulting release contains all workspaces, shared account settings, profile editing, notifications and announcement pop-ups.

## What is stored

- Email/password authentication: Supabase Auth.
- User ID: Supabase Auth UUID, shown in the profile and friend search.
- Username: unique public profile name.
- Remember me: session data is encrypted by Electron safeStorage on Windows. If unchecked, the session remains in app memory only and is lost when the app closes.
- Global chat: visible to signed-in, non-banned accounts.
- Direct messages: visible only to the two friends in the conversation.
- ZIP files: private Storage objects; only the sender and named friend can create a short-lived download link.
- Admin/ban status: server-maintained tables and Auth admin actions. No service/secret key exists in the public desktop app.

## Important deployment note

The new login screen intentionally blocks App Center access while the Supabase URL/key or Social Center schema is missing. This avoids offering a fake local account system that would not work across devices or protect shared data. The public GitHub repository contains the application and backend setup code, not your provisioned Supabase project or its private credentials.


## Social Center v5 — Chat moderation

Apply `supabase/migrations/20261130_social_center_v5_chat_moderation.sql` in the Supabase SQL Editor after the existing Social Center v4 migration. This adds the database-side admin-only delete permission for chat messages. The UI hides delete controls from non-admins; the database policy is the security enforcement.
