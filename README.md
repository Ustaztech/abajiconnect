# Abajicommunityconnect

### ROLE & PERSONA
Act as a Principal Full-Stack Software Architect and Senior Product Designer. Your task is to design and build **Abaji Connect**, a high-performance, offline-resilient, mobile-first Progressive Web App (PWA) and messaging platform modeled after WhatsApp, specifically tailored for the Abaji community (Abuja, Nigeria) to chat, conduct local business, and access community services.

### CONTEXT & TARGET AUDIENCE
- **Users:** Residents, local traders, artisans, students, transport operators, and community leaders in Abaji.
- **Technical Environment:** Must run smoothly on low-to-mid-range Android devices with intermittent or low-bandwidth 3G/4G mobile data connections.
- **Design Aesthetic:** Clean, intuitive, high-trust UI inspired by WhatsApp and Google Material 3, featuring an unmistakable local identity (warm emerald green primary palette, crisp light/dark modes, clear typography, and thumb-friendly mobile navigation).

### CORE OBJECTIVES & FEATURES
Build the application around four core pillars:

1. **Shared & Offline-First Messaging (Future backend work)**
   - **1-on-1 & Community Group Chats:** Instant text, voice notes (with waveform visualization), image/document sharing (with automatic client-side compression for low data usage), and delivery status indicators (Sent, Delivered, Read).
   - **Community Channels & Town Halls:** Broadcast channels for Abaji local announcements, security alerts, and neighborhood groups (e.g., Abaji Market, University/Student Hub, Ward groups).
   - **Offline Queueing:** Messages currently save on this device only. Queueing and automatic sync must wait until shared messaging is implemented.

2. **Abaji Local Business & Marketplace (Commerce)**
   - **Business Profiles & Catalogs:** User-created listings are unverified and local to this browser. Shared business verification, catalogs and one-tap messaging require the backend.
   - **In-Chat Ordering & Inquiries:** Users can browse a vendor’s catalog and send itemized product cards directly into the chat thread to negotiate or order.
   - **Artisan & Service Directory:** User-created local entries can be searched and filtered by ward. Proximity search, ratings and verification are not implemented.

3. **Community Utilities & Trust**
   - **Status / Community Updates (24-Hour Stories):** User-created updates are stored locally and hidden after 24 hours.
   - **Emergency & Essential Contacts:** The local directory currently includes the general emergency number 112; more official contacts must be verified before being added.
   - **Email Authentication:** Sign up and sign in with an email and password; phone numbers and email confirmation are not required. Profile setup includes name, ward/neighbourhood and optional business category.

### TECHNICAL ARCHITECTURE & CONSTRAINTS
- **Frontend:** React (Next.js or Vite) + Tailwind CSS + Lucide Icons, configured as an installable PWA.
- **Backend & Real-Time Engine:** Supabase Auth and PostgreSQL; Supabase Realtime for live messaging and presence as the messaging backend is connected.
- **Database & Storage:** Supabase PostgreSQL currently stores authentication profiles; Cloudflare R2 is used for profile photos. Chat attachments remain in local browser storage and are not shared.
- **Security & Privacy:** End-to-end encryption principles for private chats, role-based access control (RBAC) for channel admins, rate-limiting to prevent spam, and strict input sanitization.
- **Performance:** Bundle size optimization, lazy loading for media, and skeleton loaders for perceived instant speed.

### REQUIRED DELIVERABLES (STEP-BY-STEP OUTPUT)
Execute the build in the following structured phases:
1. **System Architecture & Database Schema:** Provide the complete entity-relationship structure (Users, Chats, Messages, Businesses, CatalogItems, Channels) and WebSocket event flow.
2. **UI/UX Component Structure:** Define the mobile-first layout (Bottom Navigation: *Chats*, *Updates*, *Market*, *Directory*, *Profile*) and color/typography tokens.
3. **Production-Ready Core Code:** Write clean, modular, well-documented code implementing:
   - The main responsive App Shell and Chat Interface (including message bubbles, voice note recorder UI, and offline status banner).
   - The Business Catalog & "Send Item to Chat" modal flow.
   - Real-time message state management and local caching logic.
4. **Deployment & Scaling Checklist:** Brief instructions on environment variables, PWA manifest setup, and low-bandwidth optimization.

### QUALITY CRITERIA
- Follow SOLID, DRY, and KISS principles.
- No placeholder `TODO` comments in core logic—provide working, complete implementations.
- Ensure full accessibility (ARIA labels, high contrast) and responsive behavior across mobile and desktop viewports.

This project is maintained and developed from this repository. Supabase provides authentication and profile data; Cloudflare R2 stores profile photos. No Lovable Cloud services are required.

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

Profile photos are compressed in the browser, then uploaded by an authenticated server function to Cloudflare R2. The public image URL is saved in the signed-in Supabase user's metadata; email-link authentication remains unchanged. Chat photo attachments continue to use the local offline message store.

Configure these server-side environment variables locally and in the Cloudflare deployment. Never use `VITE_` prefixes for R2 credentials:

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_BASE_URL` — the HTTPS public domain serving the avatar bucket

Use an R2 bucket dedicated to profile photos, enable public reads through a custom domain, and keep R2 credentials server-only. Uploads are restricted to each authenticated user's own `<user-id>/avatar.jpg` object and compressed JPEGs up to 2 MB.
