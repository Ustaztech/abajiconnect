# Abaji Connect

Abaji Connect is a mobile-first community app for residents, local businesses, artisans and community leaders in Abaji, Abuja. Its interface is inspired by familiar messaging apps, with email/password sign-in, local marketplace and directory tools, and a blue-and-gold visual theme.

## Current implementation status

Supabase provides email/password authentication and shared profiles. Shared chats, messages, businesses, catalogs, directory listings, 24-hour personal statuses, public community notices, emergency contacts, reports and moderation are backed by Supabase after applying the migrations below. Business owners can update listing details (which sends the listing back for review), upload a store logo and product pictures, edit prices and stock, remove catalog items, and review cart enquiries in chat. Owner previews of private business images use a server-signed URL after verifying the authenticated account owns the business. Customers can search businesses and filter by ward or category, then build a cart and send one order enquiry to the owner. The cart does not collect payment. Messages are cached per account in localStorage and queued there while offline; Realtime refreshes open conversations and community listings. Replies quote the original sender and message preview and sync with the message body; right-swiping a message starts a reply, and emoji reactions sync in real time. Direct conversations can be muted per account or contacts blocked; blocking is enforced for direct messages and status/profile visibility. Chats support private photos, voice notes, MP4 video and PDF attachments. Photos and voice notes can queue offline; video and PDF files upload directly to private storage while online and must be selected again if their upload fails. The chat list includes a dismissible welcome notice linking to public community updates.

Direct chats require the recipient to have an Abaji Connect account; groups and channels can invite up to 50 existing members by email and include a description. Channel posting is restricted to owners and admins; group members can all post. Business and artisan listings remain private until approved by an administrator. Chat photos and voice notes, plus 24-hour text, photo, voice, or MP4 video statuses (media up to 10 MB), use the private Supabase `community-media` bucket with membership/expiry checks and short-lived signed URLs. Status viewers show timed progress and automatically advance through text/photo updates; audio/video statuses stay under manual control. Expired statuses and their media are purged daily by an authenticated Vercel Cron job. Profile photos use a separate Supabase bucket. Voice/video calls are not connected to a calling provider yet. Resend sends branded signup welcome emails and business/artisan moderation decisions; bulk announcements are disabled until recipient consent and unsubscribe controls are implemented. Empty states replace sample content; no demo conversations or directory listings are seeded. Emergency contact 112 is shown as a general Nigeria emergency number.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

### Email and password authentication

In the Supabase dashboard, open **Authentication → Providers → Email** and disable **Confirm email**. The app does not send confirmation links. If this setting is still enabled, Supabase returns no active session after signup and the app explains how to fix the configuration. Use strong passwords; without confirmation, Supabase does not verify that a person controls the email address they register.

### Shared community database

Apply [`supabase/migrations/20261208120000_shared_community.sql`](./supabase/migrations/20261208120000_shared_community.sql), [`supabase/migrations/20261209220000_supabase_profile_avatars.sql`](./supabase/migrations/20261209220000_supabase_profile_avatars.sql), [`supabase/migrations/20261209230000_conversation_and_status_media.sql`](./supabase/migrations/20261209230000_conversation_and_status_media.sql), [`supabase/migrations/20261209233100_admin_moderation_email.sql`](./supabase/migrations/20261209233100_admin_moderation_email.sql), [`supabase/migrations/20261210000100_audio_status_updates.sql`](./supabase/migrations/20261210000100_audio_status_updates.sql), [`supabase/migrations/20261210020000_community_trust_privacy.sql`](./supabase/migrations/20261210020000_community_trust_privacy.sql), [`supabase/migrations/20261210030000_admin_email_lockdown.sql`](./supabase/migrations/20261210030000_admin_email_lockdown.sql), [`supabase/migrations/20261210040000_unread_message_counts.sql`](./supabase/migrations/20261210040000_unread_message_counts.sql), [`supabase/migrations/20261210210000_primary_admin_role.sql`](./supabase/migrations/20261210210000_primary_admin_role.sql), and [`supabase/migrations/20261210220000_chat_typing_presence.sql`](./supabase/migrations/20261210220000_chat_typing_presence.sql) in **Supabase → SQL Editor → New query**, in that order. The first creates shared community tables and Realtime policies; the second creates the profile-avatar bucket; the third creates a private bucket for member-only chat media and active status media; the fourth adds admin-only owner-email lookup for moderation emails; the fifth permits media-only statuses; the sixth adds reports, approved community posters, seller contact, privacy enforcement, private profile-photo access, and admin user lookup; the seventh restricts admin and moderator authorization to the single configured administrator email; the eighth adds a secure unread-count RPC for conversation badges; the ninth grants the `admin` role to the existing Supabase Auth account `yahayazaid2021@gmail.com`; the tenth authorizes private typing presence only for chat members. Create the Auth account before applying the primary-admin migration. Keep the existing `drizzle/migrations/0000_create_account_profiles.sql` profile migration applied first, and disable **Realtime → Settings → Allow public access** so private-channel authorization is enforced.

Then apply [`supabase/migrations/20261212120000_message_edit_delete.sql`](./supabase/migrations/20261212120000_message_edit_delete.sql), [`supabase/migrations/20261212130000_message_reactions.sql`](./supabase/migrations/20261212130000_message_reactions.sql), [`supabase/migrations/20261212140000_group_member_management.sql`](./supabase/migrations/20261212140000_group_member_management.sql), [`supabase/migrations/20261212150000_chat_group_profiles.sql`](./supabase/migrations/20261212150000_chat_group_profiles.sql), [`supabase/migrations/20261212160000_strict_profile_photo_privacy.sql`](./supabase/migrations/20261212160000_strict_profile_photo_privacy.sql), [`supabase/migrations/20261212200000_profile_photo_visible_by_default.sql`](./supabase/migrations/20261212200000_profile_photo_visible_by_default.sql), and [`supabase/migrations/20261212210000_admin_user_management.sql`](./supabase/migrations/20261212210000_admin_user_management.sql), in order. The first adds secure text-message editing and deletion; the second adds chat reactions; the third manages group membership; the fourth adds group descriptions; the fifth applies profile-photo privacy; the sixth makes photos visible by default unless hidden in privacy settings; the seventh enables assigned administrators and moderators, protects the primary administrator, and adds account status to the admin user list.

The primary administrator is `yahayazaid2021@gmail.com`. After that account is set up, an administrator can give other members administrator, moderator, or notice-publisher access. The primary administrator cannot be demoted or deactivated.

After the migrations above, apply [`supabase/migrations/20261217100000_business_catalog_media.sql`](./supabase/migrations/20261217100000_business_catalog_media.sql), then [`supabase/migrations/20261217100001_fix_business_catalog_media_upload_rls.sql`](./supabase/migrations/20261217100001_fix_business_catalog_media_upload_rls.sql). The first adds private business-logo and product-image storage, owner-only uploads, approved-listing image access, and the owner-checked logo update function. The second fixes storage upload authorization by checking business ownership through a restricted database function. Product pictures are compressed in the browser to JPEG and limited to 2 MB.

Then apply [`supabase/migrations/20261217100002_business_profile_management.sql`](./supabase/migrations/20261217100002_business_profile_management.sql), followed by [`supabase/migrations/20261220100000_media_and_channel_completion.sql`](./supabase/migrations/20261220100000_media_and_channel_completion.sql), [`supabase/migrations/20261220100001_business_catalog_media_owner_read.sql`](./supabase/migrations/20261220100001_business_catalog_media_owner_read.sql), and [`supabase/migrations/20261221100000_chat_privacy_controls.sql`](./supabase/migrations/20261221100000_chat_privacy_controls.sql). The first migration reapplies owner-only business-media upload policies and adds server-side channel posting checks; the second lets owners read their private catalog images. The final migration adds per-user conversation mute, contact blocks, and direct-message/status/privacy enforcement for blocks. Existing public access remains limited to approved business listings. Business owners can edit listing details; each change returns the listing to review before updated details are shown publicly. Business image uploads verify ownership before signing previews with the server-only service role.

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

### Profile photo storage

Profile photos are compressed in the browser, uploaded by an authenticated server function, and stored in the private `profile-avatars` Supabase Storage bucket. A short-lived signed URL is issued only when the viewer's privacy preference permits access; photos can be limited to existing direct-chat contacts or hidden from everyone else. The privacy migration switches the bucket from public to private, so apply it before relying on photo visibility settings. Previously shared public image URLs may remain cached until their existing cache expires. Chat photos and voice notes are queued locally while offline, uploaded to the private `community-media` bucket when online, and shared through expiring signed URLs. Text, photo, voice, and MP4 video statuses use the same private bucket where applicable and are signed only until their update expires. Apply the community-media and audio-status migrations before using chat or status media.

Uploads use the signed-in account and storage access rules. Profile photos are JPEGs up to 2 MB.

### Admin panel

The signed-in `/admin` page is available to members with administrator or moderator access. Administrators can promote or demote members, restore deactivated accounts, review listings and reports, manage emergency contacts, and send individual emails. Deactivation blocks sign-in but keeps the account and its content so an administrator can restore it later. The primary administrator cannot be deactivated or demoted.

Approved businesses and artisans display a Verified badge. It confirms that a community administrator reviewed the listing; it does not guarantee service quality. New members receive a welcome email, and business and artisan owners receive an email after a listing decision. The Email section can send a delivery check to the primary administrator or an individual message to one recipient. Set `RESEND_FROM_EMAIL` to an address on the domain verified in Resend, for example `no-reply@www.abajiconnect.name.ng`, and keep `RESEND_API_KEY` on the server. If Resend reports that another domain is unverified, update `RESEND_FROM_EMAIL` in Render → Environment and redeploy. `PUBLIC_APP_URL` should be the public app address. Deactivating accounts also requires the server-only `SUPABASE_SERVICE_ROLE_KEY`; never expose it in browser settings or client code. Group emails are unavailable until members can choose to receive them and unsubscribe.

Password reset emails use the account provider. Add the production `/reset-password` address to its allowed redirect URLs. Members can choose who sees their profile photo and status, and who can start a direct chat. “People I’ve chatted with” means people already in a direct chat.

### Deploying on Render

This repository includes [`render.yaml`](./render.yaml) for a Render Blueprint deployment. In Render, choose **New → Blueprint**, connect `Ustaztech/abajiconnect`, select the `master` branch, and apply the Blueprint. When prompted, enter the Supabase project URL and publishable key in both the `VITE_` and server-side variables. The Blueprint sets the Node runtime, Frankfurt region, build/start commands, `NITRO_PRESET=node-server`, and automatic deploys from `master`.

If configuring a Web Service manually, use the **Node** runtime and set:

- **Build command:** `npm install && npm run build`
- **Start command:** `npm run start`

In the Render service's **Environment** settings, add `NITRO_PRESET` with value `node-server` so the production build targets Render's Node runtime. Also configure:

| Key                             | Value                                                                                           |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Your Supabase project URL                                                                       |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key                                                                   |
| `SUPABASE_URL`                  | The same Supabase project URL, for server functions                                             |
| `SUPABASE_PUBLISHABLE_KEY`      | The same publishable key, for server functions                                                  |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server-only key used for account administration and scheduled status-media cleanup             |
| `PUBLIC_APP_URL`                | Public app origin used in email links and test messages                                         |
| `RESEND_API_KEY`                | Resend API key; server-only secret                                                              |
| `RESEND_FROM_EMAIL`             | Sender address on the exact domain verified in Resend, e.g. `no-reply@www.abajiconnect.name.ng` |

`DATABASE_URL` is only needed when running Drizzle migration tooling; it is not required by the app at runtime.

No extra Render storage variables are needed. Keep the service-role key in the server's environment only; never expose it in browser code.

Create the primary administrator account before applying the primary admin role migration. The primary administrator cannot be demoted or deactivated. Remove the obsolete `ADMIN_USER_IDS` variable from the Render service if it is still configured; it is no longer used. Protect the account with a strong unique password and multi-factor sign-in where available.

### Deploying on Vercel

The app uses TanStack Start with Nitro. For the Vercel project, set `NITRO_PRESET=vercel` for Production, Preview, and Development. Add the same Supabase and email environment variables listed above; set `PUBLIC_APP_URL` to the Vercel production URL. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only and do not prefix it with `VITE_`. Set a strong random `CRON_SECRET` in the Vercel project environment; Vercel Cron sends it to the daily `/api/cron/cleanup-status-media` job configured in `vercel.json`, which purges expired status rows and media in bounded batches. Connect `Ustaztech/abajiconnect` to the Vercel project for Git-based deployments, or run `vercel deploy --prod` from this repository after adding the variables. The account provider's allowed redirect URLs must include the Vercel `/reset-password` URL.

The `vercel.json` schedule runs daily at 03:00 UTC. On Render or another host, configure an external daily scheduler to make an HTTPS `GET` request to `/api/cron/cleanup-status-media` with `Authorization: Bearer <CRON_SECRET>`. Do not expose the cron secret or service-role key to browser code.
