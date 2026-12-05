# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

BacaIQRA (repo `hijaiyah`) is a free web app, built as a final-year project (Tugas Akhir), that teaches children to read hijaiyah letters, harakat and tanwin. The child hears an example, reads it aloud into the microphone, and the reading is checked **entirely in the browser**. Audio is never uploaded or stored. UI copy and user-facing error messages are in Indonesian. Code, comments and identifiers are in English.

Stack: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, Supabase (Auth, Postgres, Storage), `@tilawa/core` + `onnxruntime-web` for speech recognition, and Vitest. **Read `AGENTS.md`:** this Next.js version differs from older ones, so check `node_modules/next/dist/docs/` before writing Next code. For example, middleware is now `src/proxy.ts`.

## Commands

```bash
npm run dev                  # predev copies onnxruntime WASM into public/ort/ and downloads the ~66 MB model if missing
npm run build                # prebuild does the same
npm run lint                 # ESLint (next core-web-vitals + typescript)
npx tsc --noEmit             # typecheck (no npm script for it)
npm test                     # vitest run: every src/**/*.test.ts
npx vitest run src/lib/recognition/scoring.test.ts   # one file
npx vitest run -t "awards only the improvement"       # one test by name
npm run model:download       # Zipformer model, needed in dev and by the real-model tests
npm run seed -- --dry-run    # print row counts; without the flag it upserts content + audio into Supabase
npm run audio:checklist      # regenerate content/audio/README.md
```

- Vitest runs in the `node` environment and only picks up `src/**/*.test.ts`. There are no component or DOM tests. Keep logic in pure `src/lib/**` modules so it can be tested, and keep components thin.
- `src/lib/recognition/engine.test.ts` runs the real model. It is skipped unless the model is in `public/models/`.
- `src/lib/db/migration.test.ts` applies every file in `supabase/migrations/` (sorted) to an in-memory PGlite database. That database has stub `auth`/`storage` schemas and the Supabase roles, and `auth.uid()` reads the `test.uid` setting. RLS, grants, RPCs and triggers are all tested here, not against a live Supabase.
- Server modules import `server-only`. Tests mock it with `vi.mock("server-only", () => ({}))` and mock `@/lib/supabase/server` at the boundary.

Env (`.env.local`, copied from `.env.example`):
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only, used by the seed and the username-login lookup. Never give it a `NEXT_PUBLIC_` prefix.
- `NEXT_PUBLIC_MODEL_URL` (optional): another model host. It must send CORS headers.

## Architecture

### Content is code, seeded into the database
- `buildCurriculum()` in `src/lib/content/curriculum.ts` generates every level, sub-level and item. The last two levels are `comingSoon`.
- Each item has `phonemes` (the target reading) and `candidates` (likely wrong readings: other harakat, with or without tanwin, and the look-alike "twin" letters from `letters.ts`).
- `to-rows.ts` flattens the curriculum into `levels`/`sublevels`/`items` rows linked by `key`.
- `scripts/seed.ts` upserts by `key` and uploads `content/audio/<item-key>.<ext>` to the public Storage bucket `audio`. Items with the same reading share one recording.
- The landing page calls `buildCurriculum()` directly, but the app reads the database. After changing the curriculum, re-run `npm run seed`.

### Reading-check pipeline (client only)
`use-recorder.ts` (MediaRecorder → 16 kHz mono PCM) → `components/practice/use-reading-check.ts` (records ≤3.5 s, one check at a time) → `use-recognizer.ts` (one Web Worker shared per tab, via `useSyncExternalStore`) → `recognizer.worker.ts` (model cached in Cache Storage through `model-cache.ts`, ort WASM loaded from `/ort/`) → `engine.ts` (energy-based speech detection, trim + normalize, fbank, Zipformer CTC posteriors) → `scoring.ts`.

- **Ranking:** every candidate, plus silence, is ranked by whole-clip forced − free log-likelihood, with a penalty for extra sounds. Ranking by per-token average was tried and ruled out: it lets longer candidates beat silence on background noise.
- **Acceptance:** the per-token score is only the acceptance floor, `ACCEPT_SCORE` (−3). This value has not been tuned on real voices yet; tune it from the `score` column of `attempts`. When even the winner falls below the floor, the verdict is "wrong" with `heardKey: null`. Never name a specific wrong reading for noise.
- **Logging:** every attempt's score and transcript (never audio) is logged to `attempts` through `recordAttempt`.
- **The model:** it is not committed. `prebuild` downloads it from the tilawa GitHub release, and the app serves it from `public/models` with immutable cache headers (`next.config.ts`). It cannot live in Supabase Storage, whose free plan caps files at 50 MB. Its license is NPL-1.2 (non-commercial).

### Practice flow
- `/belajar/[sublevel]` renders `PracticeSession`, which has a menu, "Belajar" (learning, no scoring) and "Ujian" (the exam).
- Exam logic is a pure reducer in `src/lib/practice/session-state.ts`: stars per attempt, skipping after `SKIP_AFTER_MISSES`, an end-of-round summary, and retrying the items left. `resume.ts` decides which items an unfinished exam continues with.
- Each item read correctly in the exam is saved at once through `saveItemResult` → RPC `record_item`.

### Trying without an account (`/coba`)
- Visitors can try the sublevels marked `trial` (`huruf-1`, `huruf-2`; the flag comes from the curriculum and migration 0010). RLS lets `anon` read only those sublevels and their items.
- `/coba/[sublevel]` reuses `PracticeSession` with `guest`. Saves go to `sessionStorage` through `src/lib/guest/` instead of `record_item`, and attempts are not logged.
- The guest store is read with `useSyncExternalStore`. Its value is `null` until hydration, so guest pages render a loading state first.
- After sign-up or login, `GuestImport` on `/belajar` sends the stored stars to `importGuestProgress`. That action keeps trial items only and calls `record_item` for each, then the browser copy is cleared.
- The proxy sends signed-in users from `/coba/...` to the same path under `/belajar`.

### Progress and game rules
- `src/lib/game/progression.ts`: stars depend on the attempt (1st → 3 stars, ≤4th → 2, later → 1). XP is 10 per star of improvement only. Sub-level stars are floor(mean of item stars).
- The same rules are implemented again in SQL (`record_item`, `complete_sublevel`). Change both.
- Sub-levels unlock one after another in global order (`progress/unlock.ts`).
- `profiles.is_tester` is set only in the SQL editor. It unlocks everything and skips the 7-day limits.

### Supabase and auth
- `src/proxy.ts` → `lib/supabase/proxy.ts` refreshes the session cookie and applies the redirects in `lib/auth/routes.ts`. Logged-out users are sent away from `/belajar` and `/profil`. Logged-in users are sent away from `/masuk`, `/daftar` and `/coba`.
- Clients:
  - `lib/supabase/server.ts`: `createClient()` awaits `connection()` first, so pages render per request.
  - `client.ts`: the browser client.
  - `admin.ts`: service role, `server-only`. It is used only for the `login_email` lookup, so a child's email never reaches the browser.
- Users cannot write progress, XP or profiles directly. Every write goes through `security definer` RPCs: `record_item`, `update_username`, `update_display_name`, `set_avatar`, `set_photo`, and others. The database enforces the 7-day change limits; the app only shows them (in WIB).
- Sign-up is by email + password (no confirmation email) or by Google. The login field accepts an email or a username, and usernames are case-sensitive.
- Email sign-ups accept only common provider domains (`auth/email-domains.ts`). Migration 0011 enforces the same list with a `before insert` trigger on `auth.users`, so sign-ups sent to Supabase directly are refused too. Google sign-ups and existing accounts are not affected.
- Email accounts not linked to Google can change their email in `/profil` (`changeEmail`: current password checked with `checkPassword`, then `updateUser({ email })`, which applies at once because confirmation is off). Migration 0012 refuses a change to an uncommon domain. Accounts still on an uncommon domain see `EmailNotice` on `/belajar`. `src/lib/auth/account.ts` decides who gets the notice and the form, from the JWT's email and `app_metadata.providers`.
- There is no forgot-password flow yet. Do not add one that resets a password from the email alone: emails are not secret. Use Google login (it already wipes the old password when it links) or a reset link sent by email.
- When Google is first linked to an existing email account, trigger `on_google_linked` (0007) wipes the old password, sessions and tokens. This is security-sensitive: read the README section "Login Google" before changing auth.
- Server actions return errors as values (`{ ok: false, ... }`) instead of throwing, because production builds hide thrown messages.

### Migrations
Migrations live in `supabase/migrations/NNNN_*.sql` and are run by hand, in order, in the Supabase SQL editor. When adding one:
- Give it the next number, add it to the run list in `README.md`, and add tests in `migration.test.ts`.
- New Supabase projects grant nothing by default. Every new table needs explicit grants (see `0002_grants.sql`); without them it stays invisible to the app, even with RLS policies.
- The deployed app must keep working before the migration is run. Code detects missing columns or functions (`PGRST202`, "does not exist") and falls back; see `requireProfile` in `progress/queries.ts`. Without the fallback, `/masuk` and `/belajar` redirect into each other.
- Rules that exist in both SQL and TS must stay the same in both places:
  - the refused display-name code points (`profile/display-name.ts` ↔ `0009`), written as `\u` escapes and never as raw invisible characters
  - the username rules
  - the common email domains (`auth/email-domains.ts` ↔ `0011`, used again by `0012`)
  - the star/XP math

## Gotchas

- `cacheComponents: true` is set. Every route whose page reads the session (cookies) needs a `loading.tsx`, or `next build` fails with "uncached or runtime data during prerendering".
- The lint rule `react-hooks/set-state-in-effect` is active. Call setState from event handlers, not from `useEffect`.
- If dev pages are unstyled or show old colors after editing `globals.css`, delete `.next/dev` and restart. A plain restart is not enough.
- After exporting a new server action, restart `npm run dev`. A dev server that was already running answers it with a 500 "Cannot read properties of undefined (reading 'apply')".
- The microphone needs HTTPS (or localhost). To test on a phone, deploy to Vercel.
- Styling: Tailwind 4 theme tokens are in `src/app/globals.css` (`brand-*` green, `font-arabic` = Amiri). Shared button and field classes are in `src/components/ui.ts`. Arabic text uses `dir="rtl"` + `font-arabic`.

## Docs and conventions

- Feature designs and implementation plans are in `docs/superpowers/specs/` and `docs/superpowers/plans/` (in Indonesian). Read the relevant spec before changing a feature.
- `.trail/learnings/` holds notes from past sessions: decisions taken and approaches ruled out.
- Commits follow Conventional Commits with a scope, e.g. `feat(ujian): …` or `fix(auth): …`. Recent messages are in Indonesian.
