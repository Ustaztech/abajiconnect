# Abaji Connect

Abaji Connect is a mobile-first community app for residents, local businesses, artisans and community leaders in Abaji, Abuja. Its interface is inspired by familiar messaging apps, with email/password sign-in, local marketplace and directory tools, and an emerald visual theme.

## Current implementation status

Supabase provides email/password authentication and shared profiles. Shared chats, messages, businesses, catalogs, directory listings, 24-hour personal statuses, public community notices, emergency contacts, reports and moderation are backed by Supabase after applying the migrations below. Messages are cached per account in localStorage and queued there while offline; Realtime refreshes open conversations and community listings. Legacy local-only chats are imported when opened (a direct chat can be imported only if its email belongs to an existing account); legacy business, directory and update records remain private to their original browser.

Direct chats require the recipient to have an Abaji Connect account; groups and channels can invite existing members by email. Business and artisan listings remain private until approved by an administrator. Chat photos and voice notes, plus 24-hour text, photo, voice, or MP4 video statuses (media up to 10 MB), use the private Supabase `community-media` bucket with membership/expiry checks and short-lived signed URLs. Message metadata remains in the RLS-protected database. Expired status media becomes inaccessible but is not yet automatically purged from storage. Profile photos use a separate Supabase bucket. Voice/video calls are not connected to a calling provider yet. Resend sends business/artisan moderation decisions; bulk announcements are disabled until recipient consent and unsubscribe controls are implemented. Empty states replace sample content; no demo conversations or directory listings are seeded. Emergency contact 112 is shown as a general Nigeria emergency number.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

### Email and password authentication

In the Supabase dashboard, open **Authentication → Providers → Email** and disable **Confirm email**. The app does not send confirmation links. If this setting is still enabled, Supabase returns no active session after signup and the app explains how to fix the configuration. Use strong passwords; without confirmation, Supabase does not verify that a person controls the email address they register.

### Shared community database

Apply [`supabase/migrations/20261208120000_shared_community.sql`](./supabase/migrations/20261208120000_shared_community.sql), [`supabase/migrations/20261209220000_supabase_profile_avatars.sql`](./supabase/migrations/20261209220000_supabase_profile_avatars.sql), [`supabase/migrations/20261209230000_conversation_and_status_media.sql`](./supabase/migrations/20261209230000_conversation_and_status_media.sql), [`supabase/migrations/20261209233100_admin_moderation_email.sql`](./supabase/migrations/20261209233100_admin_moderation_email.sql), [`supabase/migrations/20261210000100_audio_status_updates.sql`](./supabase/migrations/20261210000100_audio_status_updates.sql), and [`supabase/migrations/20261210020000_community_trust_privacy.sql`](./supabase/migrations/20261210020000_community_trust_privacy.sql) in **Supabase → SQL Editor → New query**, in that order. The first creates shared community tables and Realtime policies; the second creates the profile-avatar bucket; the third creates a private bucket for member-only chat media and active status media; the fourth adds admin-only owner-email lookup for moderation emails; the fifth permits media-only statuses; the sixth adds reports, approved community posters, seller contact, privacy enforcement, private profile-photo access, and admin user lookup. Keep the existing `drizzle/migrations/0000_create_account_profiles.sql` profile migration applied first.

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

Profile photos are compressed in the browser, uploaded by an authenticated server function, and stored in the private `profile-avatars` Supabase Storage bucket. A short-lived signed URL is issued only when the viewer's privacy preference permits access; photos can be limited to existing direct-chat contacts or hidden from everyone else. The privacy migration switches the bucket from public to private, so apply it before relying on photo visibility settings. Previously shared public image URLs may remain cached until their existing cache expires. Chat photos and voice notes are queued locally while offline, uploaded to the private `community-media` bucket when online, and shared through expiring signed URLs. Text, photo, voice, and MP4 video statuses use the same private bucket where applicable and are signed only until their update expires. Apply the community-media and audio-status migrations before using chat or status media.

No additional storage credentials or environment variables are required; uploads use the signed-in Supabase session and Storage RLS. Profile photos are JPEGs up to 2 MB.

### Admin panel

The authenticated `/admin` route checks access on the server. Admins can be configured with the server-only `ADMIN_USER_IDS` environment variable, a comma-separated list of Supabase Auth user UUIDs. To enable database moderation, also seed an admin role as described above. Moderators can be granted through the protected `user_roles` table. Email addresses and passwords are not accepted as admin credentials; localStorage and client-side role flags are never authorization.

The admin panel supports account details, admin/moderator/approved-poster role assignment, business/artisan review, report review/removal, update moderation, emergency-contact management, and password-reset email requests. Listing badges mean an administrator reviewed the listing; they are not a guarantee of work quality. Business and artisan owners are emailed after a moderation decision. Configure the server-only `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (an address verified by Resend); email delivery failure is reported without reverting the moderation decision. Admin announcements remain disabled until recipient opt-in and unsubscribe handling are implemented. Do not expose service-role credentials to the browser.

Password reset emails use Supabase Auth. In **Authentication → URL Configuration**, add `https://abaji-connect.onrender.com/reset-password` to the allowed redirect URLs (replace the host with your production domain if different). The `/welcome` sign-in screen can send a reset link; administrators can request one from the user list. Users can choose who sees their profile photo/status and who can start or continue a direct chat. “Contacts” means people already in a direct chat; defaults preserve the app's existing everyone-visible behavior.

### Deploying on Render

This repository includes [`render.yaml`](./render.yaml) for a Render Blueprint deployment. In Render, choose **New → Blueprint**, connect `Ustaztech/abajiconnect`, select the `master` branch, and apply the Blueprint. When prompted, enter the Supabase project URL and publishable key in both the `VITE_` and server-side variables, plus the administrator's Supabase Auth UUID for `ADMIN_USER_IDS`. The Blueprint sets the Node runtime, Frankfurt region, build/start commands, `NITRO_PRESET=node-server`, and automatic deploys from `master`.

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
| `PUBLIC_APP_URL`                | Public app origin used for administrator password-reset emails |
| `RESEND_API_KEY`                | Resend API key; server-only secret                  |
| `RESEND_FROM_EMAIL`             | Sender address verified in Resend                   |

`DATABASE_URL` is only needed when running Drizzle migration tooling; it is not required by the app at runtime.

No extra Render storage variables are needed. Do not add a Supabase service-role key to the app or expose it in the browser.

To grant admin access:

1. Sign up for the app with the account that should be an administrator.
2. In Supabase, open **Authentication → Users** and copy that account's **User UID**.
3. In Render, open the service's **Environment** page and add `ADMIN_USER_IDS` with that UUID as the value. For multiple admins, separate UUIDs with commas and no extra formatting.
4. Save the changes and let Render redeploy. Sign in with that Supabase account and open **Profile → Admin panel** (or `/admin`).

Use the Supabase **User UID**, not an email address, email/password, or a value supplied by the browser. Email confirmation is disabled in this project, so an email address by itself does not prove account ownership. Protect admin accounts with strong unique passwords and Supabase MFA where available. Removing a UUID from Render and redeploying revokes its allowlist access. Database moderation also depends on the corresponding `user_roles` row; remove that row to revoke its database privileges.
