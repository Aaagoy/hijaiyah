---
title: "The speech model is served from the app itself and downloaded at build time, not stored in Supabase"
author: Yoga
date: 2026-11-26
branch: main
cost: { minutes: 197, tokens: 3016370 }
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
- The project owner wants people to be able to log in with email and password as well as Google after the two are linked.
- The old password is still removed when Google is first linked. The owner can then create a password in the profile, and it may be the same as the old one. Only someone who got in through Google can do this, so whoever set the old password cannot keep access.
- The profile only offers this to accounts without a password. It never changes an existing one, because changing it would need a check of the current password.
- The profile can now change an existing password, as the owner asked. This replaces the earlier rule that the profile never changes one: it does, but only with the current password.
- The current password is required. Otherwise someone using a phone that was left logged in could lock the owner out, and email accounts have no password reset yet.
- The current password is checked by logging in to Supabase Auth on a separate client that keeps its session in memory. That session is revoked straight away, so the browser's own session is untouched, and Supabase's login rate limit applies to guesses.
- Every account has two names. The display name is free text (capitals, symbols, emoji from the child's own keyboard), may match other children's names, and is what the app shows. The username is unique and is used to log in. The user chose this so several children named "Ahmad" can all use their name, while logging in with a username still knows which account is meant.
- Usernames are case-sensitive, at the user's request: "Ahmad", "ahmad" and "AHMAD" are three accounts, and login must match exactly. Accepted consequences: phone keyboards capitalize the first letter (every username field turns that off), and two accounts that differ only in capitals and share a password can log into each other on a typo.
- The login field takes an email or a username. A username's email is looked up on the server with the service role key, through a database function no one else may call, so the email never reaches the browser. The service role key is therefore now needed on the deployed server; it was not before.
- The display name, the username and new photo uploads can each change once every 7 days (7 x 24 hours, database time). The first change is free, refused attempts and saving the same value do not count, and test accounts (is_tester) are exempt. The database enforces this; the app only shows when a change is allowed again, in WIB.
- Like MLBB, the last uploaded photo stays saved while the child uses a letter avatar, and switching back is free; only uploading a new photo waits 7 days. A new upload replaces the old file.

## Tried and ruled out
- Supabase Storage: the free plan caps a single file at 50 MB, below the model size.
- Fetching straight from the GitHub release URL in the browser: release downloads redirect to a host that does not reliably allow CORS.
- Turning on email confirmation: it needs custom SMTP and brings back the step the owner does not want.
- Relying on Supabase to clean up when it links accounts: from its source code, it only removes unconfirmed logins, and with confirmation off every email counts as confirmed.
- Doing the cleanup in the app after login: the old password would still work if that step failed. A database trigger runs in the same transaction, so a failed cleanup cancels the link.
- Keeping the old password when Google is linked: the owner asked for this first, then chose creating it again once the risk was explained. Email addresses are not verified, so someone who signed up first with another person's Gmail would keep access to that account.
- Using the list of login methods to tell whether an account has a password: a linked account still lists email after its password is removed.
- Comparing the password in a database function: guesses would not be rate-limited.
- Relying on Supabase's own current-password setting for updateUser: when it is off, the server ignores the current password, so the app checks it itself.
- Usernames that may be identical: logging in with a username could not tell the accounts apart.
- A lookup function anyone could call: it would hand anyone a child's email address from their username.
- Checking the password inside the database: it skips Supabase Auth's login rate limits, so passwords could be guessed without limit.
- Deleting the photo when the child switches to a letter (the earlier behavior): getting it back would need a new upload and a 7-day wait.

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
- Keep "Allow manual linking" off in Supabase. With it on, someone could add their own Google login to an account registered with another person's address. The cleanup only runs the first time Google is added, so it would not run when the real owner links theirs.
- Creating a password signs out the account's other devices. If "Secure password change" is on in Supabase and the session is more than 24 hours old, the person must log in again first.
- On the hosted project, one linked account was found with its password removed. Creating a password there has not been tested yet.

In the code: has_password() in supabase/migrations/0008_has_password.sql, createPassword in src/app/profil/actions.ts, loadLogin in src/lib/progress/queries.ts, secure_google_link() in supabase/migrations/0007_google_login.sql. Tests: src/app/profil/actions.test.ts and "creating a password again (0008)" in src/lib/db/migration.test.ts.
- After a new server action is exported, a dev server that was already running answered it with HTTP 500 "Cannot read properties of undefined (reading 'apply')". A fresh build served it correctly, so restart `npm run dev` before testing new actions.
- Someone who forgets the password but has Google linked can still log in with Google, but cannot set a new password without the old one.

In the code: checkPassword in src/lib/supabase/check-password.ts, changePassword and createPassword in src/app/profil/actions.ts, validatePasswordChange in src/lib/auth/validation.ts. Tests: src/lib/supabase/check-password.test.ts and src/app/profil/actions.test.ts.
- The app must keep working before the migration is run: the profile read falls back to the username as display name, and username login says it is not available yet instead of "wrong password". Without that fallback, /masuk and /belajar redirect into each other.
- The list of refused display-name characters exists twice (database constraint and app) and must stay the same. Keep it as code points and backslash-u escapes; raw invisible characters in source cannot be reviewed.

In the code: supabase/migrations/0009_names_and_cooldowns.sql (columns display_name, username_changed_at, display_name_changed_at, photo, photo_uploaded_at; functions update_display_name, update_username, set_avatar, set_photo, login_email, the last one service_role only), src/lib/supabase/admin.ts (emailForUsername), src/app/(auth)/actions.ts (signIn), src/lib/profile/display-name.ts, src/lib/profile/cooldown.ts, src/app/profil/photo-flow.ts, src/lib/progress/queries.ts (fallback). Vercel needs SUPABASE_SERVICE_ROLE_KEY as a server-only variable (no NEXT_PUBLIC_ prefix).
