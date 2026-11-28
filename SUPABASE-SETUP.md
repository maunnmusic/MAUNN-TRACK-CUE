# MAUNN online accounts and Social Center setup

The desktop app now requires an authenticated account before opening the App Center. Online registration, friends, All Chat, ZIP sharing, and admin moderation use Supabase Auth, Postgres Row Level Security, Storage, Realtime, and Edge Functions.

**The public GitHub repo does not contain a Supabase project URL/key yet.** The app will display a setup message until you connect your own Supabase project. This is intentional: online accounts and shared chat cannot be made real by client-only code.

## 1. Create a Supabase project

1. Create a project at https://supabase.com/dashboard.
2. In **Project Settings → API Keys**, copy the **Project URL** and the **Publishable key** (the key beginning with `sb_publishable_`).
3. Edit `supabase-config.js` in this repository and paste those two public values into `url` and `publishableKey`.
4. Commit the config file. The publishable key is designed for client apps and remains protected by the Row Level Security rules in the migration.

Never put a Supabase **Secret** key or legacy **service_role** key in `supabase-config.js`, the renderer, or any public GitHub file.

## 2. Create the Social Center database and private ZIP bucket

1. In Supabase, open **SQL Editor → New query**.
2. Copy the complete contents of `supabase/migrations/20261128_social_center.sql` from GitHub and run it.
3. Confirm the migration created `profiles`, `friend_requests`, `chat_messages`, `file_shares`, `app_admins`, `app_bans`, and the private `friend-zip-shares` Storage bucket.
4. In **Authentication → Providers → Email**, enable email signup and email confirmation. Configure a production SMTP sender before opening registration to the public. A new account must confirm the email before signing in.

The migration applies Row Level Security to profiles, friend requests, messages, file-share records and storage objects. All Chat is visible to signed-in, non-banned members. Direct messages and ZIP shares are restricted to accepted friends. ZIP uploads are limited to 25 MB.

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

After committing `supabase-config.js` and deploying the database/functions, run the repository's **Build and publish MAUNN TRACK CUE (Windows)** workflow from the GitHub Actions tab. The resulting release contains both desktop workspaces and the Social Center.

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
