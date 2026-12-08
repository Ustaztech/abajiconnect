# Abaji Connect

Abaji Connect is a mobile-first community app for residents, local businesses, artisans and community leaders in Abaji, Abuja. Its interface is inspired by familiar messaging apps, with email/password sign-in, local marketplace and directory tools, and an emerald visual theme.

## Current implementation status

The app is currently a local-first prototype, not a connected multi-user messaging service. Supabase is used for email/password authentication and profiles, with email confirmation disabled; chats, contacts, businesses, catalog items, directory listings and updates are stored in browser localStorage, partitioned by the signed-in Supabase user ID. They are available only in the same browser profile and do not sync to another device or account.

Users can create local chats, write and save text/voice/photo messages, create business listings and catalog items, save product enquiries, add directory entries, and post 24-hour updates. The app does not deliver messages to other people, send invitations, provide remote delivery/read receipts, verify businesses or professionals, or publish listings. Empty states replace sample content; no demo conversations or directory listings are seeded. Emergency contact 112 is shown as a general Nigeria emergency number.

The goals below describe the intended product, not features that are already connected to shared backend services. Supabase chat tables, row-level security, realtime delivery and shared media storage still need to be designed and deployed before multi-user functionality can be enabled.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

### Email and password authentication

In the Supabase dashboard, open **Authentication → Providers → Email** and disable **Confirm email**. The app does not send confirmation links. If this setting is still enabled, Supabase returns no active session after signup and the app explains how to fix the configuration. Use strong passwords; without confirmation, Supabase does not verify that a person controls the email address they register.

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

### Profile photo storage

Profile photos are compressed in the browser, then uploaded by an authenticated server function to Cloudflare R2. The public image URL is saved in the signed-in Supabase profile. Chat photo attachments continue to use the local offline message store.

Configure these server-side environment variables locally and on your hosting platform. Never use `VITE_` prefixes for R2 credentials:

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_BASE_URL` — the HTTPS public domain serving the avatar bucket

Use an R2 bucket dedicated to profile photos, enable public reads through a custom domain, and keep R2 credentials server-only. Uploads are restricted to each authenticated user's own `<user-id>/avatar.jpg` object and compressed JPEGs up to 2 MB.

### Admin panel

The authenticated `/admin` route checks access on the server. Admins can be configured with the server-only `ADMIN_USER_IDS` environment variable, a comma-separated list of Supabase Auth user UUIDs. The server compares these IDs with the user ID from the validated Supabase session. Moderators can alternatively be granted through a database `has_role(_user_id, _role)` function. Email addresses and passwords are not accepted as environment-variable admin credentials; localStorage and client-side role flags are never authorization.

The admin UI is a secure, read-only shell until shared admin data and protected server operations exist. Adding a UUID grants entry to the admin panel only; it does not enable business verification, artisan or update moderation, emergency contact management, role editing, or email delivery. These features need shared tables, row-level security and server operations. Resend notifications are not implemented yet; when added, they will require a verified sender, `RESEND_API_KEY`, recipient preferences and moderation event handlers. Do not expose service-role credentials to the browser.

### Deploying on Render

Create a **Web Service** for this repository using the **Node** runtime. Set:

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

Add the existing `R2_*` variables from the photo-storage section if profile uploads should work. Do not add a Supabase service-role key for the admin allowlist, and never prefix `ADMIN_USER_IDS` or R2 credentials with `VITE_`.

To grant admin access:

1. Sign up for the app with the account that should be an administrator.
2. In Supabase, open **Authentication → Users** and copy that account's **User UID**.
3. In Render, open the service's **Environment** page and add `ADMIN_USER_IDS` with that UUID as the value. For multiple admins, separate UUIDs with commas and no extra formatting.
4. Save the changes and let Render redeploy. Sign in with that Supabase account and open **Profile → Admin panel** (or `/admin`).

Use the Supabase **User UID**, not an email address, email/password, or a value supplied by the browser. Email confirmation is disabled in this project, so an email address by itself does not prove account ownership. Protect admin accounts with strong unique passwords and Supabase MFA where available. Removing a UUID from Render and redeploying revokes its allowlist access. The allowlist only unlocks the current admin shell; the management tools remain disabled until their shared backend is implemented.
