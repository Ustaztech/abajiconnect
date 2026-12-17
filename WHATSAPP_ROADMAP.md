# Abaji Connect Messaging Roadmap

The goal is a community-first, email-account-based messaging app with familiar WhatsApp-style interaction patterns—not a literal copy. Build each phase as a usable, tested increment. Preserve Abaji Connect's public directory/market routes, account-scoped offline queue, Supabase RLS, privacy controls, and low-bandwidth behavior.

## Current foundation

- Shared direct, group, and channel chats; text, photo, voice, MP4 video, and PDF messages; local offline outbox for text, photo, and voice; sent/delivered/read indicators; unread counts; ephemeral typing presence; per-chat themes.
- 24-hour text/photo/voice/video statuses, grouped status viewer, private media, profile-photo visibility, and everyone/contacts/nobody privacy preferences.
- Email/password identity, private-by-membership data, public directory and market, trusted moderation, and admin-only management.
- Voice/video calling is not connected to a calling provider. Expired status media is not automatically purged.

## Phases

### 1. Message interactions — implemented; migration pending

- Add reply-to-message with a sender label and quoted preview; preserve it in offline and shared message bodies. **Implemented.**
- Add copy for text messages and explicit feedback when clipboard access fails. **Implemented.**
- Add safe edit/delete behavior with ownership and time-window rules enforced by database functions, not only the UI. **Text edit (15 minutes) and own-text deletion implemented in the current work.**
- Add message reactions with member-only storage and Realtime updates. **Implemented and covered by focused tests.**
- Validate direct chats, groups, offline retries, and older messages with no reply metadata. **Existing and new automated tests pass; live Supabase behavior still requires applying both Phase 1 migrations.**

Edit/delete is currently limited to text messages; attachments need a storage-cleanup strategy before the same delete action can be safely offered for media.

### 2. Group and channel management

- Existing: group/channel creation and registered-member invitations by email. Implemented in this phase: post-creation invites, owner/admin role controls, member removal, member leave, ownership transfer, and editable group name/ward/description.
- Member list shows profile photos only when the existing privacy-aware avatar RPC permits them.
- Verify Realtime access after removals and ownership changes against the applied Supabase migration.

### 3. Status and profile privacy

- Profile photos use the visibility-aware RPC and private storage policy; the latest migration removes the administrator bypass so contacts/nobody settings apply consistently. **Migration pending.**
- Static policy audit: status rows use `can_view_status`, private media is selectable only while its status row is visible and unexpired, and signed URLs expire no later than the update. **Live checks still require applying the migrations.**
- Add audience selection/exceptions and status-view receipts only with clear privacy semantics.
- Keep media private, signed briefly, and inaccessible after expiry; plan safe storage cleanup.

### 4. Rich chat media

- Add private MP4 video playback and PDF downloads with signature, type, 10 MB size, and per-chat membership checks. **Implemented; uses the existing private `community-media` storage policies.**
- Video and PDF uploads require an internet connection and show a retryable error if the upload fails; text, photos, and voice notes retain the existing offline queue. **Implemented.**
- Remaining: upload progress/cancel controls, dedicated offline persistence for file uploads, safe media cleanup when a message is removed, and live RLS checks after the required migrations are applied.

### 5. Calling and presence

- Select a voice/video provider and agree on expected costs and credentials before implementation.
- Implement authenticated call signaling, incoming-call handling, permissions, timeout/failure states, and mobile/browser compatibility.
- Do not show call buttons until a real provider-backed call can connect.

### 6. Release validation

- Run focused tests plus build/type/lint checks for each completed phase.
- Apply and verify Supabase migrations and required Realtime settings before claiming production behavior.
- Confirm Render/Vercel environment configuration, Auth redirect allowlists, and live smoke tests; document any remaining provider or configuration prerequisites.

## Out of scope by design

- Do not trust localStorage for identity or authorization.
- Do not store message content or private media in public buckets.
- Do not add a service worker that can leave previews serving stale caches.
- Do not send bulk email without recipient consent and unsubscribe handling.
