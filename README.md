# Abaji Connect

Abaji Connect is a mobile-first community app for residents, local businesses, artisans and community leaders in Abaji, Abuja. Its interface is inspired by familiar messaging apps, with email/password sign-in, local marketplace and directory tools, and an emerald visual theme.

## Current implementation status

Supabase provides email/password authentication and shared profiles. Shared chats, messages, businesses, catalogs, directory listings, 24-hour updates, emergency contacts and moderation are backed by Supabase after applying the shared-community migration below. Messages are cached per account in localStorage and queued there while offline; Realtime refreshes open conversations and community listings. Legacy local-only chats are imported when opened (a direct chat can be imported only if its email belongs to an existing account); legacy business, directory and update records remain private to their original browser.

Direct chats require the recipient to have an Abaji Connect account; groups and channels can invite existing members by email. Business and artisan listings remain private until approved by an administrator. Message photo and voice payloads are currently stored in the RLS-protected message body, with a 6 MB row limit; profile photos use Cloudflare R2. Email notifications are not implemented. Empty states replace sample content; no demo conversations or directory listings are seeded. Emergency contact 112 is shown as a general Nigeria emergency number.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

### Email and password authentication

In the Supabase dashboard, open **Authentication → Providers → Email** and disable **Confirm email**. The app does not send confirmation links. If this setting is still enabled, Supabase returns no active session after signup and the app explains how to fix the configuration. Use strong passwords; without confirmation, Supabase does not verify that a person controls the email address they register.

### Shared community database

Apply [`supabase/migrations/20261208120000_shared_community.sql`](./supabase/migrations/20261208120000_shared_community.sql) in **Supabase → SQL Editor → New query**. It creates the shared chat, message, marketplace, directory, update, role and emergency-contact tables; enables row-level security; and adds the Realtime publication entries. Keep the existing profile migration applied first.

The admin UUID allowlist grants access to the admin route, while database moderation also requires an `admin` row in `public.user_roles`. After applying the migration, seed the first administrator in the SQL Editor using their Supabase Auth **User UID**:

```sql
INSERT INTO public.user_roles (user_id, role)
VALUES ('<SUPABASE_AUTH_USER_UUID>', 'admin')
ON CONFLICT (user_id, role) DO NOTHING;
```

Never put an email or password in `user_roles` or `ADMIN_USER_IDS`.

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

### Profile photo storage

Profile photos are compressed in the browser, then uploaded by an authenticated server function to Cloudflare R2. The public image URL is saved in the signed-in Supabase profile. Chat photo and voice attachments are currently stored in RLS-protected Supabase message bodies and queued locally while offline; they are not yet stored in R2.

Configure these server-side environment variables locally and on your hosting platform. Never use `VITE_` prefixes for R2 credentials:

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_BASE_URL` — the HTTPS public domain serving the avatar bucket

Create a dedicated R2 bucket for profile photos. In Cloudflare, create an R2 API token with **Object Read & Write** scoped only to that bucket, and enable public reads through a custom domain. Set `R2_PUBLIC_BASE_URL` to that domain's HTTPS base URL (without a path). Keep the access key and secret server-only. Uploads are restricted to each authenticated user's own `<user-id>/avatar.jpg` object and compressed JPEGs up to 2 MB.

### Admin panel

The authenticated `/admin` route checks access on the server. Admins can be configured with the server-only `ADMIN_USER_IDS` environment variable, a comma-separated list of Supabase Auth user UUIDs. To enable database moderation, also seed an admin role as described above. Moderators can be granted through the protected `user_roles` table. Email addresses and passwords are not accepted as admin credentials; localStorage and client-side role flags are never authorization.

The admin panel supports role assignment, business/artisan approval or rejection, update removal and emergency-contact management when the shared migration and admin role are in place. Resend notifications are not implemented; they will require a verified sender, `RESEND_API_KEY`, recipient preferences and moderation event handlers. Do not expose service-role credentials to the browser.

### Deploying on Render

This repository includes [`render.yaml`](./render.yaml) for a Render Blueprint deployment. In Render, choose **New → Blueprint**, connect `Ustaztech/abajiconnect`, select the `master` branch, and apply the Blueprint. When prompted, enter the Supabase project URL and publishable key in both the `VITE_` and server-side variables, the administrator's Supabase Auth UUID for `ADMIN_USER_IDS`, and the five R2 values from the profile photo section. The Blueprint sets the Node runtime, Frankfurt region, build/start commands, `NITRO_PRESET=node-server`, and automatic deploys from `master`.

If configuring a Web Service manually, use the **Node** runtime and set:

- **Build command:** `npm install && npm run build`
- **Start command:** `npm run start`

In the Render service's **Environment** settings, add `NITRO_PRESET` with value `node-server` so the production build targets Render's Node runtime. Also configure:

| Key                             | Value                                               |
| ------------------------------- | --------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Your Supabase project URL                           |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key                       |
| `SUPABASE_URL`                  | The same Supabase project URL, for server functions |
| `SUPABASE_PUBLISHABLE_KEY`      | The same publishable key, for server functions      |
| `ADMIN_USER_IDS`                | Comma-separated Supabase Auth user UUIDs for admins |

`DATABASE_URL` is only needed when running Drizzle migration tooling; it is not required by the app at runtime.

Add the `R2_*` variables from the photo-storage section in Render's Environment settings if profile uploads should work. Do not add a Supabase service-role key for the admin allowlist, and never prefix `ADMIN_USER_IDS` or R2 credentials with `VITE_`.

To grant admin access:

1. Sign up for the app with the account that should be an administrator.
2. In Supabase, open **Authentication → Users** and copy that account's **User UID**.
3. In Render, open the service's **Environment** page and add `ADMIN_USER_IDS` with that UUID as the value. For multiple admins, separate UUIDs with commas and no extra formatting.
4. Save the changes and let Render redeploy. Sign in with that Supabase account and open **Profile → Admin panel** (or `/admin`).

Use the Supabase **User UID**, not an email address, email/password, or a value supplied by the browser. Email confirmation is disabled in this project, so an email address by itself does not prove account ownership. Protect admin accounts with strong unique passwords and Supabase MFA where available. Removing a UUID from Render and redeploying revokes its allowlist access. Database moderation also depends on the corresponding `user_roles` row; remove that row to revoke its database privileges.
