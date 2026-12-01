---
title: "The speech model is served from the app itself and downloaded at build time, not stored in Supabase"
author: Yoga
date: 2026-11-26
branch: main
cost: { minutes: 107, tokens: 1501707 }
id: l-2cd28f33
scope: repo
status: active
src: agent
touches:
  - ".env.example"
  - README.md
  - next.config.ts
  - package.json
  - src/lib/recognition/model-cache.ts
  - ".superpowers/brainstorm/981-1795592876/content/layout-beranda-latihan.html"
  - src/lib/content/letters.ts
  - src/lib/content/phonemes.ts
  - scripts/download-model.mjs
  - src/lib/db/migration.test.ts
---

## Decided
- The ~66 MB Zipformer model is not committed; `prebuild` downloads it from the tilawa GitHub release into `public/models/` and the app serves it with a one-year immutable Cache-Control header. Deploys (Vercel) get it the same way.
- `NEXT_PUBLIC_MODEL_URL` can point the browser at another host if the app host rejects a file that large.
- Table privileges for anon, authenticated and service_role are granted explicitly in a migration. A freshly created Supabase project no longer grants public-schema tables to the API roles, so even the service-role seed got "permission denied for table levels" (HTTP 403, code 42501) while RPCs and Storage worked.
- Grants are minimal: anon reads levels only; authenticated reads content and own progress and inserts attempts; progress/XP stay writable only via the security-definer complete_sublevel(); service_role gets all (seed).
People can sign up with Google or with email and password, and neither needs a confirmation email. The project owner wants no confirmation step, so signups never hit Supabase's built-in email limit.
Without confirmation, anyone can register someone else's address with their own password. When the real owner later uses Google, Supabase links both into one account and would keep that password. Google proves who owns the address, so the first link removes the old password, sessions and pending email tokens. Profile and progress stay, and the owner keeps using Google from then on.
A Google account's first username comes from the part of its email before "@". The full address does not fit the username rules, and a future leaderboard would expose it.

## Tried and ruled out
- Supabase Storage: the free plan caps a single file at 50 MB, below the model size.
- Fetching straight from the GitHub release URL in the browser: release downloads redirect to a host that does not reliably allow CORS.
- Turning on email confirmation: it needs custom SMTP and brings back the step the owner does not want.
- Relying on Supabase to clean up when it links accounts: from its source code, it only removes unconfirmed logins, and with confirmation off every email counts as confirmed.
- Doing the cleanup in the app after login: the old password would still work if that step failed. A database trigger runs in the same transaction, so a failed cleanup cancels the link.

## Watch out
- An override host for the model must send CORS headers, otherwise the worker's fetch fails.

In the code:
- `package.json` (`prebuild`: copy-ort + `scripts/download-model.mjs`), `next.config.ts` (`headers()` for `/models` and `/ort`), `src/lib/recognition/model-cache.ts` (`MODEL_URL`)
- A count query with `head: true` hides this error (empty message); use a normal select to see code 42501.
- Every new table needs its own grant line, or it will be invisible to the app even with RLS policies in place.

- `supabase/migrations/0002_grants.sql`; tests in `src/lib/db/migration.test.ts` ("table privileges ...") run all migrations in order on PGlite.
- Run the migration before turning on the Google provider. It stops if its role cannot clean up the auth tables; if that happens, leave Google off.
- This follows Supabase Auth's source code and is tested only against a local imitation of its tables. Before release, test the hosted project: sign up by email, log in with Google using the same address, and check that the old password is rejected.
- An access token issued earlier still works for app data until it expires.

In the code: supabase/migrations/0007_google_login.sql (handle_new_user, secure_google_link, trigger on_google_linked), src/app/auth/callback/route.ts, and tests in src/lib/db/migration.test.ts under "0007 Google login".
