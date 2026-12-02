# Release runbook: atlas-prod and the pilot build (S41)

For: Bright. You run every step in this file yourself, in your own terminal, signed in with your own Supabase and Expo accounts. Claude Code does not touch atlas-prod (CLAUDE.md rule 15; D-79). Values never go in chat, in this file or in git: where a step says `<...>`, type it at the prompt or paste it from your password manager.

Each step says what you should see. If you see something else, stop and write it in `ops/BLOCKERS.md`.

## 0. Before you start (all must be true)

| Check | How | Who |
| --- | --- | --- |
| S34 to S40 merged into `main`, in order | GitHub, one pull request per branch | Bright |
| `release/0.9` cut from `main` | `git switch main && git pull && git switch -c release/0.9 && git push -u origin release/0.9` | Bright or build operator |
| Content frozen (5 Dec), no DRAFT text | `npm run content:check -- --release` says "Release check: no DRAFT text." | Content reviewer, then build operator |
| Quality gate run on the OpenRouter chain, D-81 (7 Dec) and tap-only questions marked | `content-work/pilot/tap-only.txt` written by the reviewer, then `npm run check:taponly` says PASS | Content reviewer, build operator |
| Part A on atlas-dev | `npm run typecheck`, `npm run lint`, `npm test`, `npm run seed:dev` then `npm run test:rls`, `npm run check:stripped`: all PASS | Build operator (Claude can run these) |
| Consent forms signed for every pilot pupil, DPC registration submitted | Paper forms; registration receipt | Pilot coordinator, data protection consultant |

## Part B: atlas-prod (Bright only)

Replace `<PROD_REF>` with atlas-prod's 20-letter project ref from the Supabase dashboard (Project Settings, General). Every command below names the project explicitly, so nothing depends on which project this folder is linked to. Do not run `supabase link` to atlas-prod in a shared worktree: the dev scripts check the linked project and would stop working.

### 4. Migrations

```
npx supabase db push --remote=<PROD_REF> --dry-run
```
You should see the list of migrations from `20261124190000` to the newest in `supabase/migrations/` (S40's is `20261202090000_handwriting_switch.sql`), all "would apply". Then:
```
npx supabase db push --remote=<PROD_REF>
```
Type yes at the prompt (it may also ask for the atlas-prod database password: type it there). You should see "Finished supabase db push." Then `npx supabase migration list --remote=<PROD_REF>` shows every migration on both sides.

### 5. Secrets, then the Edge Functions

Set the secrets first. Type each value at the shell prompt; do not paste them anywhere else.
```
npx supabase secrets set --remote=<PROD_REF> OPENROUTER_API_KEY=<key>
npx supabase secrets set --remote=<PROD_REF> SIGNIN_PEPPER=<new random value, not atlas-dev's>
npx supabase secrets set --remote=<PROD_REF> RESEND_API_KEY=<key> SAFEGUARDING_EMAIL=<address> ALERT_FROM=<sender address>
```
**AI provider (D-81):** the free OpenRouter chain. Do not set `ANTHROPIC_API_KEY` unless you switch to Claude (it would win over OpenRouter). `OPENROUTER_VISION_MODELS` only if handwriting is switched on. **Never set on atlas-prod:** `ATLAS_DEV_FORCE` (dev force panel and dev re-check). Check with `npx supabase secrets list --remote=<PROD_REF>`: names only.

Deploy every function except the dev one:
```
npx supabase functions deploy pupil-signin ai-overview ai-check ai-mark-theory ai-read-handwriting save-attempt save-recheck raise-flag submit-exam close-abandoned-exams alert-admin --remote=<PROD_REF> --use-api
```
You should see "Deployed Functions." Do not deploy `dev-recheck` to atlas-prod.

Safeguarding alerts and the theory-marking sweep need alert-admin's address in Vault (a migration cannot know it). In the dashboard SQL editor for atlas-prod:
```
select vault.create_secret('https://<PROD_REF>.supabase.co/functions/v1/alert-admin', 'atlas_alert_admin_url', 'S27: alert-admin address for pg_cron');
```
The cron secret was made by the migration. Check: `select name from vault.secrets order by name;` shows `atlas_alert_admin_url` and `atlas_alert_cron_secret`.

### 6. Content

Put the prod ref in `.env.import` (git-ignored, no keys): `ATLAS_PROD_REF=<PROD_REF>`. Then, in a terminal where you can type:
```
npm run content:import -- --prod
```
It refuses if any text still starts with "DRAFT:". Type `IMPORT TO PROD` when asked. You should see the summary (the topic, the overview and 5 parts, 11 videos with the overview, 15 check questions, Paper A and Paper B, the re-check items) and the content version string `2026-12-..-xxxxxxxx`. Write that string in `docs/release-0.9.md`. Run it a second time: "No changes".

### 7. RLS on atlas-prod

`npm run test:rls` runs on atlas-dev only, on purpose: it needs seeded fake people, and the seed is never run on production (rule 15). The same migrations passed 571 of 571 on atlas-dev. On atlas-prod, check by hand that nobody signed out reads anything (the anon key is public; it is in the app):
```
curl -s "https://<PROD_REF>.supabase.co/rest/v1/pupils?select=id&limit=1" -H "apikey: <anon key>"
curl -s "https://<PROD_REF>.supabase.co/rest/v1/flags?select=id&limit=1" -H "apikey: <anon key>"
curl -s "https://<PROD_REF>.supabase.co/rest/v1/exam_item_keys?select=item_id&limit=1" -H "apikey: <anon key>"
```
Each must print `[]` or a permission error, never a row. If you want the full suite on atlas-prod with temporary test users (runbook item 7), that is a decision for you: write it in `ops/DECISIONS.md` first, and run it yourself.

### 8. The pilot class and pupils

Deploy the dashboard against atlas-prod (S34): set the production values in your shell, then
```
npx expo export -p web
npx eas-cli deploy --prod
```
Sign in at the dashboard with your staff email. On atlas-prod, a staff row for you must exist first (dashboard SQL editor: the same insert you used on atlas-dev, with your own email). Then, in the dashboard: Classes, add the pilot class; Pupils, paste the names; record consent from each signed form; print the code sheet. Never create real pupils from a Claude chat.

For the install check (runbook "You check"), also add a class **"Test Pilot check"** with one pupil **"Pilot check"** and record a consent with reference `PILOT-CHECK`. It is not a real pupil. The dashboard has no action that wipes a pupil's onboarding and progress, so a real pupil's code must not be used for the check. Withdraw that consent when the phones are done.

Leave "Photo of handwriting" off unless the B12 check with 10 real answers has passed (AI usage page).

## Part C: build and install

### 9. Version
On `release/0.9`: `npm run version:bump -- 0.9.0` (sets 0.9.0, versionCode up by 1). For 1.0: `npm run version:bump -- 1.0.0`. Commit and push the branch.

### 10. Build
In the Expo dashboard, the `production` environment must hold `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (atlas-prod) and `EXPO_PUBLIC_SENTRY_DSN`. `EXPO_PUBLIC_APP_ENV=prod` comes from `eas.json`. Then:
```
npx eas-cli build --platform android --profile production
```
The build runs `check:stripped` after installing; it fails if any dev screen is in the bundle. You get an install link and a QR code. Put the link in `docs/release-0.9.md`.

### 11 and 12. Release notes and phones
Fill in `docs/release-0.9.md`, then work through `docs/pilot-install-checklist.md` phone by phone.
