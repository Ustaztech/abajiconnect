# Abaji Connect

Abaji Connect is a mobile-first community app for residents, local businesses, artisans and community leaders in Abaji, Abuja. Its interface is inspired by familiar messaging apps, with email/password sign-in, local marketplace and directory tools, and a blue-and-gold visual theme.

## Current implementation status

Supabase provides email/password authentication and shared profiles. Shared chats, messages, businesses, catalogs, directory listings, 24-hour personal statuses, public community notices, emergency contacts, reports and moderation are backed by Supabase after applying the migrations below. Messages are cached per account in localStorage and queued there while offline; Realtime refreshes open conversations and community listings. Replies quote the original sender and message preview and sync with the message body; text messages can be copied to the clipboard. The chat list includes a dismissible welcome notice linking to public community updates.

Direct chats require the recipient to have an Abaji Connect account; groups and channels can invite existing members by email. Business and artisan listings remain private until approved by an administrator. Chat photos and voice notes, plus 24-hour text, photo, voice, or MP4 video statuses (media up to 10 MB), use the private Supabase `community-media` bucket with membership/expiry checks and short-lived signed URLs. Message metadata remains in the RLS-protected database. Expired status media becomes inaccessible but is not yet automatically purged from storage. Profile photos use a separate Supabase bucket. Voice/video calls are not connected to a calling provider yet. Resend sends branded signup welcome emails and business/artisan moderation decisions; bulk announcements are disabled until recipient consent and unsubscribe controls are implemented. Empty states replace sample content; no demo conversations or directory listings are seeded. Emergency contact 112 is shown as a general Nigeria emergency number.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

### Email and password authentication

In the Supabase dashboard, open **Authentication → Providers → Email** and disable **Confirm email**. The app does not send confirmation links. If this setting is still enabled, Supabase returns no active session after signup and the app explains how to fix the configuration. Use strong passwords; without confirmation, Supabase does not verify that a person controls the email address they register.

### Shared community database

Apply [`supabase/migrations/20261208120000_shared_community.sql`](./supabase/migrations/20261208120000_shared_community.sql), [`supabase/migrations/20261209220000_supabase_profile_avatars.sql`](./supabase/migrations/20261209220000_supabase_profile_avatars.sql), [`supabase/migrations/20261209230000_conversation_and_status_media.sql`](./supabase/migrations/20261209230000_conversation_and_status_media.sql), [`supabase/migrations/20261209233100_admin_moderation_email.sql`](./supabase/migrations/20261209233100_admin_moderation_email.sql), [`supabase/migrations/20261210000100_audio_status_updates.sql`](./supabase/migrations/20261210000100_audio_status_updates.sql), [`supabase/migrations/20261210020000_community_trust_privacy.sql`](./supabase/migrations/20261210020000_community_trust_privacy.sql), [`supabase/migrations/20261210030000_admin_email_lockdown.sql`](./supabase/migrations/20261210030000_admin_email_lockdown.sql), [`supabase/migrations/20261210040000_unread_message_counts.sql`](./supabase/migrations/20261210040000_unread_message_counts.sql), [`supabase/migrations/20261210210000_primary_admin_role.sql`](./supabase/migrations/20261210210000_primary_admin_role.sql), and [`supabase/migrations/20261210220000_chat_typing_presence.sql`](./supabase/migrations/20261210220000_chat_typing_presence.sql) in **Supabase → SQL Editor → New query**, in that order. The first creates shared community tables and Realtime policies; the second creates the profile-avatar bucket; the third creates a private bucket for member-only chat media and active status media; the fourth adds admin-only owner-email lookup for moderation emails; the fifth permits media-only statuses; the sixth adds reports, approved community posters, seller contact, privacy enforcement, private profile-photo access, and admin user lookup; the seventh restricts admin and moderator authorization to the single configured administrator email; the eighth adds a secure unread-count RPC for conversation badges; the ninth grants the `admin` role to the existing Supabase Auth account `yahayazaid2021@gmail.com`; the tenth authorizes private typing presence only for chat members. Create the Auth account before applying the primary-admin migration. Keep the existing `drizzle/migrations/0000_create_account_profiles.sql` profile migration applied first, and disable **Realtime → Settings → Allow public access** so private-channel authorization is enforced.

Then apply [`supabase/migrations/20261212120000_message_edit_delete.sql`](./supabase/migrations/20261212120000_message_edit_delete.sql), [`supabase/migrations/20261212130000_message_reactions.sql`](./supabase/migrations/20261212130000_message_reactions.sql), [`supabase/migrations/20261212140000_group_member_management.sql`](./supabase/migrations/20261212140000_group_member_management.sql), [`supabase/migrations/20261212150000_chat_group_profiles.sql`](./supabase/migrations/20261212150000_chat_group_profiles.sql), and [`supabase/migrations/20261212160000_strict_profile_photo_privacy.sql`](./supabase/migrations/20261212160000_strict_profile_photo_privacy.sql). The first adds server-validated text-message editing (up to 15 minutes after sending) and deletion functions that only act on the authenticated sender's own text messages; edits preserve reply metadata. The second adds member-only emoji reactions with chat-scoped Realtime updates. The third restricts group/channel invitations to regular-member roles and routes role changes, member removal, leaving, and ownership transfers through a server-validated RPC. The fourth adds group descriptions and owner/admin-only group profile updates; it revokes direct chat-table updates. The fifth enforces profile-photo visibility without an administrator override.

Only `yahayazaid2021@gmail.com` can access the admin panel or perform administrator actions. Access is checked against the signed-in Supabase Auth email and enforced again in database role checks. The final migration grants this account the `admin` role using its Auth UID; it never stores an email or password in `user_roles`.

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

The authenticated `/admin` route checks the signed-in Supabase Auth email on the server and requires the account to have the `admin` role. Only `yahayazaid2021@gmail.com` is allowed. Other accounts cannot gain admin access by being assigned an `admin` or `moderator` database role. Approved posters can still be managed through `user_roles`. LocalStorage and client-side role flags are never authorization.

The admin panel supports account details, approved-poster role assignment, business/artisan review, report review/removal, update moderation, emergency-contact management, and password-reset email requests. Listing badges mean an administrator reviewed the listing; they are not a guarantee of work quality. New accounts receive a blue-and-gold welcome email; a failed delivery can be retried during the first 24 hours after signup. Business and artisan owners are emailed after a moderation decision. The Email section lets the primary admin send a branded test to their own address or a one-off plain-text email to one recipient at a time. Configure server-only `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (an address on a domain verified by Resend), and `PUBLIC_APP_URL`; the API key alone is not enough because Resend requires a verified sender. For local testing, set `PUBLIC_APP_URL` to the exact local app origin, then restart the dev server; on Render, set the three variables on the web service and redeploy. Use **Admin → Email → Send test email** to verify delivery and see Resend's provider diagnostic if it rejects the sender or recipient. Email delivery failure does not undo account creation or a moderation decision. Bulk announcements remain disabled until recipient opt-in and unsubscribe handling are implemented. Do not expose service-role credentials to the browser.

Password reset emails use Supabase Auth. In **Authentication → URL Configuration**, add `https://abaji-connect.onrender.com/reset-password` to the allowed redirect URLs (replace the host with your production domain if different). The `/welcome` sign-in screen can send a reset link; administrators can request one from the user list. Users can choose who sees their profile photo/status and who can start or continue a direct chat. “Contacts” means people already in a direct chat; defaults preserve the app's existing everyone-visible behavior.

### Deploying on Render

This repository includes [`render.yaml`](./render.yaml) for a Render Blueprint deployment. In Render, choose **New → Blueprint**, connect `Ustaztech/abajiconnect`, select the `master` branch, and apply the Blueprint. When prompted, enter the Supabase project URL and publishable key in both the `VITE_` and server-side variables. The Blueprint sets the Node runtime, Frankfurt region, build/start commands, `NITRO_PRESET=node-server`, and automatic deploys from `master`.

If configuring a Web Service manually, use the **Node** runtime and set:

- **Build command:** `npm install && npm run build`
- **Start command:** `npm run start`

In the Render service's **Environment** settings, add `NITRO_PRESET` with value `node-server` so the production build targets Render's Node runtime. Also configure:

| Key                             | Value                                                   |
| ------------------------------- | ------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Your Supabase project URL                               |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key                           |
| `SUPABASE_URL`                  | The same Supabase project URL, for server functions     |
| `SUPABASE_PUBLISHABLE_KEY`      | The same publishable key, for server functions          |
| `PUBLIC_APP_URL`                | Public app origin used in email links and test messages |
| `RESEND_API_KEY`                | Resend API key; server-only secret                      |
| `RESEND_FROM_EMAIL`             | Sender address verified in Resend                       |

`DATABASE_URL` is only needed when running Drizzle migration tooling; it is not required by the app at runtime.

No extra Render storage variables are needed. Do not add a Supabase service-role key to the app or expose it in the browser.

The only allowed administrator is `yahayazaid2021@gmail.com`. Apply the primary admin role migration after this account exists in Supabase Auth. Remove the obsolete `ADMIN_USER_IDS` variable from the Render service if it is still configured; it is no longer used. Protect the account with a strong unique password and Supabase MFA where available.

### Deploying on Vercel

The app uses TanStack Start with Nitro. For the Vercel project, set `NITRO_PRESET=vercel` for Production, Preview, and Development. Add the same Supabase and Resend environment variables listed above; set `PUBLIC_APP_URL` to the Vercel production URL. Do not configure a Supabase service-role key. Connect `Ustaztech/abajiconnect` to the Vercel project for Git-based deployments, or run `vercel deploy --prod` from this repository after adding the variables. Supabase Auth's allowed redirect URLs must include the Vercel `/reset-password` URL.
