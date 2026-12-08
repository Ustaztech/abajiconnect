## Abaji Connect
- Messages live in `src/lib/chat-store.ts` (localStorage plus an offline outbox flushed on `online`); use a realtime channel when a shared backend is available.
- Local community content is in `src/lib/abaji-data.ts` and account-scoped stores until shared tables exist.
- The PWA is manifest-only; do not add a service worker that can leave previews serving stale caches.
- `/` is public; `/welcome` uses Supabase email/password sign-up and sign-in, then owner-only profiles for shared account fields. Never accept localStorage accounts as authentication because browser data is user-editable.
- Chats, conversations and profile live under the client-only `_authenticated` gate; keep public market/directory routes outside it so shared links remain crawlable.
- Keep one root auth subscriber for identity changes and clear the query cache before sign-out to prevent stale private data.
- Landing 3D uses pure CSS transforms (no three.js) to stay light on low-bandwidth phones.
