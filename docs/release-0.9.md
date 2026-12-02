# ATLAS 0.9.0 release notes

For: Bright and the pilot team. Fill in every "to fill" line on the day of the build (8 Dec 2026). Copy this file to `docs/release-1.0.md` for 1.0.0 on 14 Dec.

| | |
| --- | --- |
| Version | 0.9.0 (versionCode: to fill) |
| Date | to fill |
| Branch and commit | `release/0.9` at to fill |
| Content version | to fill (from `npm run content:import -- --prod`) |
| Supabase project | atlas-prod (ref in the dashboard; not written here) |
| Install link | to fill from the atlas-prod build. 2 Dec dev preview build (atlas-dev, not for pupils): https://expo.dev/accounts/lumielbright/projects/atlas/builds/24877a1c-0e72-40f4-a553-380b92e04b50 |
| Built by | to fill |

## Migrations on atlas-prod

Every file in `supabase/migrations/`, oldest first, from `20261124190000_people.sql` to `20261202090000_handwriting_switch.sql`. Paste the output of `npx supabase migration list --remote=<PROD_REF>` here:

```
to fill
```

## Edge Functions on atlas-prod

pupil-signin, ai-overview, ai-check, ai-mark-theory, ai-read-handwriting, save-attempt, save-recheck, raise-flag, submit-exam, close-abandoned-exams, alert-admin. Not deployed: dev-recheck (dev only). Paste the version column of `npx supabase functions list --remote=<PROD_REF>`:

```
to fill
```

## Settings on atlas-prod

| Setting | Value |
| --- | --- |
| Global daily AI cap | 1,000 or less (OpenRouter free limit with 10 credits, D-81) |
| Photo of handwriting | Off, unless the B12 check has passed |
| Public self sign-up | Off (D-24: on only after the data protection consultant confirms) |
| Secrets set (names only) | OPENROUTER_API_KEY, SIGNIN_PEPPER, RESEND_API_KEY, SAFEGUARDING_EMAIL, ALERT_FROM |
| Secrets absent | ATLAS_DEV_FORCE, ANTHROPIC_API_KEY (D-81) |

## Checks before the build

| Check | Result |
| --- | --- |
| typecheck, lint, test | to fill |
| test:rls on atlas-dev | to fill (571 of 571 on 1 Dec) |
| check:stripped | to fill |
| content:check -- --release | to fill |
| check:taponly | to fill |
| anon reads nothing on atlas-prod (release runbook step 7) | to fill |

## Known issues

Each with an owner. Copy open lines from `ops/BUGS.md` and `ops/STATUS.md`.

| Issue | Owner | Plan |
| --- | --- | --- |
| to fill | | |

## Install checklist

`docs/pilot-install-checklist.md`, one line per phone.
