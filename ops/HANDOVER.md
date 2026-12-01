# Handover

Rewritten at the end of every shift. The next person reads this first, then
`ops/STATUS.md`.

---

## Date and shift

Tuesday 1 December 2026, sprint mode (D-30). Cross-check of runbook S00 to S41.

## Who

Team (Bright, owner).

## Finished

- **All code for S00 to S41 is built and committed.** `main` holds S00 to S33; S34 to S40 and the S41 prep sit on one straight line ending at `chore/S41-release-prep`.
- On the S41 head, 1 Dec: typecheck, lint, test (2233 of 2233) pass. A dry-run merge into `main` has no conflicts. `ops/MERGE-PLAN.md` rewritten for that merge.
- Blockers BL-6, BL-11, BL-13 closed as settled in practice; BL-5 noted (no APK build recorded yet).

## Not proven (honest list)

- Almost every phone and laptop step in `docs/test-script.md` from B2 to B12 (S21 segment screen and the S11, S12 device checks are the exceptions).
- BUG-1 keyboard: third fix (D-62) waits for an iPhone and an Android check.
- No APK has been built from EAS yet. S40 added native camera modules, so a new build is needed anyway.
- All AI results so far come from the free stand-in (BL-19, no Claude key).

## In progress

- `fix/BL-17-open-exam-sweep` (cut from the S41 head): hand in on the server any exam paper whose phone never came back, so the pupil can sit again.

## Blockers

- **BL-19** Claude key on atlas-dev (Bright). Blocks the 7 Dec gate, real marking and handwriting.
- **BL-4** no app icon or splash for the release build (Bright).
- **BL-8** phones for the test script (QA tester).
- **BL-18** exam packs need part codes and good answers before the 5 Dec freeze (content reviewer).
- **BL-20** Part B on atlas-prod is Bright's to run (`docs/release-runbook.md`).
- Disk: 1.8 GB free on C. Remove the S22 to S40 worktrees once Bright has merged.

## Do first next shift

1. Bright: merge `chore/S41-release-prep` into `main` (`ops/MERGE-PLAN.md`), then the BL-17 fix branch.
2. Bright: set `ANTHROPIC_API_KEY` on atlas-dev, then `eas build --platform android --profile preview` and install on Phone A and B.
3. QA tester: run `docs/test-script.md` B2 to B12 and the BUG-1 check on that APK; log in `ops/BUGS.md`.

---

## Template for the next rewrite

At "End shift", rewrite this whole file under these headings:

- **Date and shift**
- **Who**
- **Finished**
- **In progress** (branch and next exact step)
- **Blockers**
- **Do first next shift**
