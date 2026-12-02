# Handover

Rewritten at the end of every shift. The next person reads this first, then
`ops/STATUS.md`.

---

## Date and shift

Wednesday 2 December 2026, sprint mode (D-30). Release 0.9 prep.

## Who

Team (Bright, owner).

## Finished

- D-81: the free OpenRouter chain (Nemotron 3 Ultra first) is the AI for the pilot and release. CLAUDE.md, release runbook and release sheet updated. BL-19 closed.
- First APK built from EAS (preview, atlas-dev): https://expo.dev/accounts/lumielbright/projects/atlas/builds/24877a1c-0e72-40f4-a553-380b92e04b50
- Temporary icon and splash (gold A on ink); final icon from Bright later (BL-4).
- Admin dashboard redeployed: https://lumielbright-atlas--d86nvvhphv.expo.app/admin
- BUG-2 fixed (`try:results` 3 of 3). typecheck, lint, test (2246) pass.

## In progress

- `release/0.9`: nothing half done. Next exact step: install the APK on Phone A and B.

## Blockers

- **BL-21** data protection consultant confirms consent covers free OpenRouter models (before 9 Dec).
- **BL-8** phones for the test script (QA tester).
- **BL-18** exam packs before the 5 Dec freeze (content reviewer).
- **BL-20** Part B on atlas-prod is Bright's (`docs/release-runbook.md`, now with `OPENROUTER_API_KEY`).
- Buy 10 OpenRouter credits (1,000 calls a day instead of 50) and set the admin global daily cap to 1,000 or less.

## Do first next shift

1. Open the build link on Phone A and B, download the APK, allow "install unknown apps", open ATLAS.
2. QA tester: `docs/test-script.md` B2 to B12 and the BUG-1 keyboard check on that APK; log in `ops/BUGS.md`.
3. Bright: buy OpenRouter credits; data protection consultant: BL-21.

---

## Template for the next rewrite

At "End shift", rewrite this whole file under these headings:

- **Date and shift**
- **Who**
- **Finished**
- **In progress** (branch and next exact step)
- **Blockers**
- **Do first next shift**
