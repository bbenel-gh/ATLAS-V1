# ATLAS V1 status

Last updated: 5 December 2026, team with Bright (D-85 looks). Sprint mode is on (D-30).

## Current session

D-85, 5 Dec, on `feat/UI-themes` (cut from `feat/D82-live-video`): pupils choose their look in Settings, 2 palettes (Night, Classic) by 5 styles (Flat, Glass, Soft, Clay, Liquid glass); default Night with Flat; dashboard fixed on it. typecheck, lint, test, `check:stripped` PASS; all 10 looks seen in the web build of the dev gallery. Not proven on a phone: `docs/test-script.md` "Looks: colours and style (D-85)" (Expo Go now, the Android part needs a new EAS build for expo-blur and expo-device). Bright decides whether it goes into the pilot build or V1.0, and merges.

D-82, 4 Dec, on `feat/D82-live-video` (cut from `release/0.9`): lessons stream live, nothing is saved, only the next decided video is warmed up in memory, no rewatch after the answer and reason. typecheck, lint, test (2276), `check:stripped` all PASS; Android release export holds the streaming board and no download screen. Not proven on a phone: `docs/test-script.md` "B5 board video" a, f, h (needs a new build or Expo Go). BL-22: the pilot needs a connection for lessons. Bright merges.

Testing plan, 4 Dec (D-83): no Android phone for about two weeks (BL-8). The QA tester runs the pupil sections of `docs/test-script.md` (B2, B3, B5 to B9) on the iPhone in Expo Go and B10 on the deployed dashboard in a browser. Waiting for an Android phone: the Keyboard section (BUG-1), B11, B12, the APK install and the "cheapest test phone" release gate. These cannot be proven before the pilot or the release unless an Android phone is found sooner.

Release 0.9 prep, 2 Dec, on `release/0.9`. D-81: the free OpenRouter chain is the AI for pilot and release (BL-19 closed, BL-21 raised for the data protection consultant). Temporary icon and splash. BUG-2 fixed (`try:results` 3 of 3). EAS preview environment holds the three public atlas-dev values. **First APK built**: https://expo.dev/accounts/lumielbright/projects/atlas/builds/24877a1c-0e72-40f4-a553-380b92e04b50 . Admin dashboard redeployed: https://lumielbright-atlas--d86nvvhphv.expo.app/admin . typecheck, lint, test (2246) pass. Next: install the APK on Phone A and B, QA test script B2 to B12 and BUG-1, buy 10 OpenRouter credits, content freeze 5 Dec.

## Merged, 1 Dec

Merged, 1 Dec: `main` holds S00 to S41 prep and BL-17 (pull request #8, `2b52f0d`); typecheck, lint, test (2246) pass on it. `release/0.9` cut from `main`. Worktrees removed, one folder `ATLAS-V1`, 4.1 GB free. Next: the Claude key on atlas-dev (BL-19), the first EAS preview build onto Phone A and B, the test script B2 to B12 and BUG-1, the app icon (BL-4), freeze 5 Dec, gate 7 Dec, release runbook 8 Dec.

## Before the merge

BL-17 fix, on `fix/BL-17-open-exam-sweep` (cut from the S41 prep head `01e50ba`). D-80. Tests first (`d49e906`): `src/domain/examAbandoned.ts` (7 days after the time ran out), 9 tests, 100%. Server: migration `20261202120000_close_abandoned_exams.sql` (`abandoned_exam_papers`, `kick_abandoned_exams`, pg_cron every 15 minutes), new Edge Function `close-abandoned-exams`, the marking after a hand-in moved unchanged into `_shared/markHandedIn.ts` and used by `submit-exam`; applied and deployed on atlas-dev with Bright's yes. Proven: `try:exam` all PASS twice (the 48 old checks on the new submit-exam, and 6 at 6 days not picked, 8 days picked, a pupil refused, handed in at the time it ran out and marked, the pupil can sit again), `try:theory` pass, `test:rls` 579 of 579 after re-seeding, typecheck, lint, test (2246). Found: `try:results` has a check that depends on the stand-in model (BUG-2, not changed). Cross-check of S00 to S41 the same day: all code built; `main` holds S00 to S33; S34 to S41 prep plus this fix wait for Bright's merge (`ops/MERGE-PLAN.md`).

## Earlier (S41 prep)

S41 prep, release 0.9 (8 Dec), on `chore/S41-release-prep` (cut from the S40 head `d179253`, worktree `../ATLAS-V1-S41`). D-79. Everything that does not touch production: `docs/release-runbook.md` (Bright's Part B and C, step by step, no values), `docs/release-0.9.md` (to fill on the day), `docs/pilot-install-checklist.md`; `content:import -- --prod` refuses DRAFT text and `content:check -- --release` fails on it; `check:taponly`; `version:bump -- 0.9.0`; `check:stripped` covers the dev screens' words. Part A rehearsal on atlas-dev: typecheck, lint, test (2225), test:rls 571 of 571, check:stripped, content:check all PASS. Not done, by rule 15: Part B on atlas-prod (Bright, BL-20). Next: Bright merges S34 to S40 into `main`; `release/0.9` from `main`; content freeze 5 Dec; gate 7 Dec (needs the Claude key, BL-19); Bright runs `docs/release-runbook.md` on 8 Dec.

### Release gate: specs/prd.md section 12 (each ticked, or a reason and an owner)

| Item | State on 1 Dec | Reason | Owner |
| --- | --- | --- | --- |
| Pilot pupils complete Materials on the pilot phones, onboarding to exam | Not yet | Happens 9 to 11 Dec. Needs the release build installed (8 Dec) | Pilot coordinator |
| Every segment has 2 videos, 3 check questions with reason keys, and a worked-example card | Not yet | The shape is there (content:check valid: 5 parts, 11 videos, 15 questions), but 317 texts are DRAFT; content freeze 5 Dec | Content reviewer |
| AI checks agree with the reviewer on at least 85% of the 100-response sample | Not yet | The gate needs the Claude key (BL-19) and the 100-row sample; 7 Dec | Bright (key), content reviewer (sample) |
| A full run completes without a crash on the cheapest test phone | Not yet | No phone connected here (BL-8); `docs/test-script.md` B11 and B12 sections | QA tester |
| Data protection registration submitted; every pilot pupil has a signed parent consent form | Not yet | Consent forms and registration are paper and office steps | Data protection consultant, pilot coordinator |
| Pupils and parents told, in plain words, that ATLAS uses AI | Partly | The in-app AI notice is approved (D-43); the parent letter and the consultant's confirmation are open | Pilot coordinator, data protection consultant |
| The admin dashboard shows flags, borderline marks and each pupil's progress | Built | S34 to S37 (and S39's unsaved exam papers); laptop steps in `docs/test-script.md` B10 not yet run | QA tester, Bright |

## Earlier

S40, photo of handwriting (B12 gate), on `feat/S40-handwriting` (cut from the S39 head `e2140f2`, worktree `../ATLAS-V1-S40`, its own `node_modules`). D-78. Tests first (`b3c60dd`): `src/domain/handwriting.ts` (input with no name, 400 KB and 1280 px, the amended prompt word for word, output with readable, confidence and safeguarding, the read-back line, when the option shows, quality steps, the cache clean-up list) and photo as a mode in check, attempt, tie-break, check queue and both drafts (`photoMode.test.ts`); all 100%. Server: migration `20261202090000` (`handwriting_enabled` switch, off; `handwriting_enabled()` for pupils; `check_results` takes photo), new Edge Function `ai-read-handwriting` (switch checked, question from the database, no photo kept or logged, safeguarding flag with the words for the admin); ai-check, raise-flag, ai-overview redeployed (shared wrapper sends images now). Phone: "Take a photo of my writing" under segment answers and reasons, "I read: <text>. Is that right?" with the text editable, "Use this" and "Take another photo"; the photo deleted on every exit and at app start; camera permission only. Dashboard: "Photo of handwriting" switch on AI usage. `specs/ai-prompts.md` and `specs/data-model.md` amended with Bright present. Proven: `try:handwriting` all PASS (switch, who may call, bad input, the log holds only size and hash, nothing in Storage), `try:check`, `try:attempt`, `try:why`, `test:overview`, `test:cap`, `try:safeguard` pass on the redeployed functions, `test:rls` 571 of 571 after re-seeding, typecheck, lint, test (2218), `check:stripped`, Android export with `--clear` (2510 modules). Not proven (the B12 gate): 10 real answers read or corrected on Phone A, and no photos on the phone (`docs/test-script.md` "B12 photo of handwriting"). They need a **new EAS build** (native camera modules) and the **Claude key**: the free stand-in cannot read images. The switch is off. Next: S41.

## Earlier

S39, offline queue hardening and the no-raw-errors sweep (B11 gate), on `feat/S39-queue-errors` (cut from the S38 head `75903b5`, worktree `../ATLAS-V1-S39`, `node_modules` junction to S38's because the disk was full). D-77. Tests first (`27d66bc`): `src/domain/queueRules.ts` (backoff 10 s, 30 s, 2 min, 5 min, 10 min; order; owner check; network probe), `recheckDue.ts` (re-check due offline), `unsavedExam.ts` (refused offline paper), the `examUnsaved` flag section; all 100%. Server: migrations `20261201120000` and `20261201121000` (flag kind `exam_unsaved`, admin-only `exam_unsaved_papers`, `report_unsaved_exam`, Flags list and decision), applied on atlas-dev with Bright's yes, types regenerated. Phone: one scheduler for the five queues (`src/data/offlineQueue.ts`) with backoff, app open, network return by a 15 s health check, every 3 minutes; every send checks the pupil owns the items; refused offline papers go to the admin; re-check due offline; screen error boundary, not-found page, a video that will not play no longer traps the pupil; dev queue view. Dashboard: "Unsaved exam papers" on the Flags page. Proven: `try:exam` all PASS (refused paper kept once, admin sees it and marks it handled), `test:rls` 563 of 563 after re-seeding, typecheck, lint, test (2166). Not proven (the B11 gate lines): `docs/test-script.md` "B11 bad network" and "B11 offline and data use" on the phones. Next: S40.

## Earlier

S38, whole topic offline and data measurement (B11), on `feat/S38-offline-topic` (cut from the S37 head `649b71f`, worktree `../ATLAS-V1-S38`). D-76. Tests first (`adcbab8`): `src/domain/examOffline.ts` (start and hand-in clamps, strict reservation parse with no key), `phoneProgress.ts` (parts finished offline count), `pinVerifier.ts` (offline PIN, same lock rule), `dataSize.ts` (MB with one decimal, 50 MB margin), photos in `videoPlan.ts`, the start job in `examSync.ts`; all 100%. Server: migrations `20261201090000_exam_offline_start.sql` (`exam_reservations`, `reserve_exam_paper`, `claim_offline_exam`, `start_exam` voids open reservations, `started_offline`) and `20261201091000` (missing grant, found by `try:exam`), applied on atlas-dev with Bright's yes; `submit-exam` deployed (phone hand-in time for offline papers, clamped); types regenerated. Phone: topic pack at download and each visit (lesson content and the reserved paper), worked-example photos downloaded, size in MB with one decimal and the space check, exam rules card and Start offline with the claim queued before answers, Home merges the phone's part status, PIN lock checks offline against a hashed copy in the secure store, dev-only data and speed meter on `/dev/components`. Proven: `try:exam` all PASS (15 new offline checks), `test:rls` 556 of 556 after re-seeding, typecheck, lint, test (2108). Not proven (the two Done when lines): the whole topic offline on Phone B and the numbers in `docs/data-use.md` on Phone A (`docs/test-script.md` "B11 offline and data use"). Next: S39.

## Earlier

S37, teacher view and dashboard privacy tests (B10 gate), on `feat/S37-teacher-view` (cut from the S36 head `2da3b64`, worktree `../ATLAS-V1-S37`). D-75. First: S36's migration applied on atlas-dev, types regenerated (`3f1c840`). Tests first (`6ec4713`): `pageAccess` in `src/domain/adminAccess.ts` and new `src/domain/aiUsage.ts`, both 100% of lines. Server: migration `20261130180000_admin_ai_usage.sql` (cap ceiling 20000, `updated_by` stamped on the server, audit line per settings change, column names only), applied on atlas-dev; types unchanged. Web: a teacher typing an admin page address sees "This page is for the admin.", an unknown address "There is no page at this address.", decided before any page mounts; new admin-only AI usage page (14 days of `ai_usage_daily`, today against the cap, set the global daily cap). `test:rls` gains "Dashboard privacy (S37)" (145 checks: no 7B progress, flags, AI log, usage, audit or settings for the 7A teacher; no insert, update or delete in any table except `class_topics` (D-44); no admin function for a teacher, pupil or anon; pupil token and anon read no dashboard view; the admin reads them all and sets the cap), and a dropped connection now fails a "cannot" check. `docs/dashboard-guide.md` for the class teacher. Proven: `test:rls` 542 of 542, `try:progress` all PASS, typecheck, lint, test (2019), `check:stripped` all PASS. Not proven: the laptop steps (`docs/test-script.md` "B10 teacher view and AI usage"), so the B10 gate is proven by the RLS suite but not yet by hand; the redeploy. Next: S38.

## Earlier

S36, progress table and stall counts (B10), on `feat/S36-admin-progress` (cut from `5c8c824`, worktree `../ATLAS-V1-S36`). D-74. Migration applied on atlas-dev in S37 with Bright's yes; `try:progress` all PASS and the S36 `test:rls` section PASS on the S37 branch, after two S36 checks were corrected (D-75 item 5). Not proven: the laptop steps (`docs/test-script.md` "B10 progress"), the redeploy.

## Earlier

S35, flags and borderline marks (B10), on `feat/S35-admin-flags` (cut from `4345865`, worktree `../ATLAS-V1-S35`). D-73. Migration applied, `test:rls` 377 of 377, deployed: https://lumielbright-atlas--0uttc61z7o.expo.app/admin. Not proven: the laptop and phone steps.

S34, admin web shell (B10), on `feat/S34-admin-shell` (cut from the S33 head `7c7a9cd`, worktree `../ATLAS-V1-S34`). D-72. Tests first (`107f14e`): `src/domain/adminAccess.ts` (who gets in, the menu per role, the signed-in-as line) and `src/domain/adminForms.ts` (class form, pasted names, consent date and form reference, consent and PIN state); 50 tests, 100% of lines. Server: migration `20261130090000_admin_shell.sql` (`admin_audit` with column names only, audit triggers on classes, pupils and consents, `admin_pin_states`, `admin_reset_pin`, `admin_unlock_code`) and a new `test:rls` section (S34), applied on atlas-dev after Bright's "yes"; regenerated types match the hand-added ones (only `graphql_public` differs, which the repo leaves out). Web: `app/admin` re-exports `src/components/admin/routes/*` (`.web.tsx` dashboard, `.tsx` phone stubs); magic-link sign-in, left menu, Classes (list, add, edit), Pupils (add one, paste a list, print the S13 code sheet, reset PIN, unlock, record or withdraw consent). Proven: `test:rls` 349 of 349 (32 new), typecheck, lint, test (1893), web export, `check:stripped` all PASS with the new "neither Android bundle has the web dashboard" check. Deployed to EAS Hosting on Bright's "deploy" (preview, atlas-dev): https://lumielbright-atlas--0uttc61z7o.expo.app/admin; `/`, `/admin` and `/admin/classes` return the page and every script loads. Not proven: every laptop and phone step (`docs/test-script.md` "B10 admin shell").

Bright must set up (S34 item 7): (1) done: migration applied; (2) done: deployed (a stable address later with `npx eas-cli deploy --prod`); to redeploy, `npx expo export -p web` and `npx eas-cli deploy` (first time: pick a project URL, for example `atlas-admin`); (3) in Supabase atlas-dev, Authentication, URL Configuration: add `https://lumielbright-atlas--0uttc61z7o.expo.app/admin` and `http://localhost:8081/admin` to the redirect URLs; (4) a staff admin row for your own email in atlas-dev (an auth user with that email, then a `staff` row with role `admin`); (5) the built-in Supabase email sends only a few links an hour; set up SMTP before teachers sign in. Next: S35.


S33, spaced re-check (B9 gate), on `feat/S33-recheck` (cut from the S32 head `7c3b132`, worktree `../ATLAS-V1-S33`). D-71. Tests first: `src/domain/mastery.ts` (`RECHECK_PASS_COUNT = 2`, `recheckOutcome`, "Later today" 4 hours), `src/domain/recheck.ts` (strict save input, first answer per item stands), `whyFlow.ts` read-back with no edit, re-check reasons in the content shape and import, reading items without the key, Home's due slot, the copy word for word; new domain files 100%. Content: re-check items gain reasons and the sound reasoning (DRAFT), `specs/data-model.md` amended. Server: migration `20261129230000_recheck.sql` (key staff only, `get_recheck_items`, `recheck_due` by the server clock, `recheck_answers`, `finish_recheck`, `dev_make_recheck_due`), ai-check re-check mode, new `save-recheck` and `dev-recheck` (ATLAS_DEV_FORCE only); applied, deployed, types regenerated and content imported on atlas-dev with Bright's go-ahead. Phone: `/recheck/[id]` (intro with Start and Later today, 3 items through YourTurn and WhyFlow, end line from the same rule so it works offline, answers queued), Home goes there first when due and the "Check in" card opens it, a finished re-check is not asked again before the server has it, dev "Make re-check due now". Proven: `try:recheck` 31 of 31; `try:check`, `try:attempt`, `try:safeguard`, `try:force`, `try:mastery` pass on the new ai-check; content import second run no changes; `test:rls` 317 of 317 after re-seeding; `check:stripped` all PASS with the re-check trigger; typecheck, lint, test (1769), Android export with `--clear` holds the re-check screen (2478 modules). Not proven: the B9 phone steps (`docs/test-script.md` "B9 re-check"). Next: S34.

## Earlier

S32, mastery rule and celebration (B9), on `feat/S32-mastery` (cut from the S31 head `dfb7bce`, worktree `../ATLAS-V1-S32`). D-70. Tests first: `src/domain/mastery.ts` (`MASTERY_THRESHOLD = 80` in one constant, `isMastered`, `masteryBlockers`, `recheckDueAt` at the start of the day 3 days later in Accra, `shouldCelebrate` once per achievement), 29 tests, 100%; Home's "Mastered" (5 tests); mastery row reading (6); the copy word for word and no "fail" in results, exam or mastery copy (5). Server: migration `20261129210000_mastery.sql` (`decide_mastery` from `recompute_exam_total` once a paper is final, so hand-in, the marking sweep and `approve_exam_mark` all decide it; a moved-on part completed later decides again), applied on atlas-dev with Bright's go-ahead, types regenerated. Phone: `/mastered/[id]` (quiet board tick, still under reduced motion, the two runbook lines, "Back to my lessons"), opened once from final results that reached mastery; "Mastered" in teal on Home's topic card, nothing locked. Scripts: `npm run try:mastery`, `npm run mastery:dev`; `mark:approve` says when mastery is reached. Proven: `try:mastery` 27 of 27 (79% no, 80% yes with the re-check date, a later 50% keeps it, 86% with 1E moved on no then yes once 1E is complete, provisional no then yes after approval, pupils read only their own row and cannot decide or write), `try:exam`, `try:theory`, `try:results` pass on the new total function, `mark:approve` path run by hand, `test:rls` 308 of 308 after re-seeding, typecheck, lint, test (1709), Android export with `--clear` holds the celebration (2474 modules). Not proven: pass and not-yet paths on a phone (`docs/test-script.md` "B9 mastery"). Next: S33.

## Earlier

S31, results, revision and retake with Paper B (B8 gate), on `feat/S31-results` (cut from the S30 head `e3058fc`, worktree `../ATLAS-V1-S31`). D-69. Tests first: `src/domain/results.ts` (score and provisional line, a card per question that lost marks, being checked, held for safeguarding, weak parts, the once-only "did not improve" line, sittings A, B, then repeat papers in a new order), 30 tests, 100%; Home's exam reason and its data; the results reply. Content shape: every exam question names its part and every theory question has a good answer (DRAFT placeholders; `specs/data-model.md` amended, Bright present; BL-18 for the content packs). Server: migration `20261129190000` (`exam_items.segment_id`, sitting rule and question order in `start_exam`, `get_exam_results`, `exam_revision_segments`, `latest_exam_attempt`), applied and content imported on atlas-dev with Bright's OK (33 rows, second run no changes), types regenerated. Phone: `/results/[id]`, "See your results" after hand-in, "Your exam results" on the topic screen, weak exam parts under Recommended. Scripts: `npm run try:results`, `npm run exam:print -- --attempt <id>`. Proven: `try:results` 27 of 27, `try:exam` and `try:theory` pass, `test:rls` 308 of 308 after re-seeding, typecheck, lint, test (1639), Android export with `--clear` holds the results screen, `exam:print` writes a git-ignored paper. Not proven (the B8 gate lines): auto-submit after restart on Phone A (S29), results matching a hand-marked copy (`docs/test-script.md` "Exam hand-mark check", needs the content reviewer), retake on Paper B on a phone ("B8 results and retake"). Next: S32.

## Earlier

S30, theory marking and borderline review (B8), on `feat/S30-ai-mark-theory` (cut from the S29 head `b5c3d03`, worktree `../ATLAS-V1-S30`). D-68. Tests first (`66b2981`): `src/domain/theoryMark.ts` (each scheme point 0 or full marks, item capped, model total ignored; borderline when the model is unsure, under 5 words, or a point awarded without a quote found in the answer; empty is 0 with no AI call; fallback is 0 provisional and borderline; safeguarding shows no verdict; paper total marking, provisional or final), 54 tests, and `src/domain/markingStatus.ts`, 13 tests; both 100%. `specs/ai-prompts.md` theory prompt amended with an evidence quote per point (Bright present). Server: migrations `20261129170000` (claim, save once, total, `approve_exam_mark`, pupil status, pg_cron sweep) and `20261129171000` (theory question numbers 1 to n); `submit-exam` replies, then marks theory in the background; new `ai-mark-theory` for the sweep; applied, deployed and types regenerated on atlas-dev with Bright's OK. Phone: status card after hand-in with "Being checked by a teacher". Scripts: `npm run try:theory`, `npm run mark:sample`, `npm run mark:approve -- --answer <id> --marks <n>`. Proven: `try:theory` 24 of 24 (sweep included), `try:exam` 26 of 26, `test:rls` 283 of 283 after re-seeding, typecheck, lint, test (1580), Android export with `--clear` holds the card; `mark:sample` six marks as expected (shift log). Not proven: marking on Claude (key not set; stand-in Nemotron marked), the reviewer's comparison of the six marks, and the phone step (`docs/test-script.md` "B8 theory marking"). Next: S31.

## Earlier

S29, exam screens (B8), on `feat/S29-exam-screens` (cut from the S28 head, worktree `../ATLAS-V1-S29`). D-67. Tests first (`7a1cff3`): `examFlow.ts` (sections one way, moving, answers, hand-in states), `examSync.ts` (latest answer per question, hand-in last, keep or drop), `examTimer.ts` anchored clock (a phone clock changed mid-exam does not move the time); 100%. Server: migrations `20261129150000` (start_exam with the unlock rule and Paper A or B, exam_outline, server_time, save_exam_answer; no direct pupil writes) and `20261129151000` (exam guards fixed for the service role), Edge Function `submit-exam` (closes the paper, marks objective answers with `scoring.ts`, keeps the true hand-in time); applied and deployed on atlas-dev with Bright's OK. Phone: `/exam/[id]` rules card and Start, one question per screen, dots, one-way theory step, calm mono timer, answers kept on the phone and queued, stop-work sound at zero (our own, `docs/sounds.md`), hand-in confirm with the unanswered count, saved-offline line, leave question, hand-in on reopening after time; "Take the topic exam" on the topic screen once unlocked. Proven: `try:exam` 27 of 27; `test:rls` 253 of 253 after re-seeding; typecheck, lint, test (1501) pass; Android bundle with `--clear` holds the exam screen (2462 modules). Found: worktree bundle checks before this used a stale Metro cache and bundled no app (D-67 (13)), so earlier "Android bundle builds" lines from worktrees were not proof. Not proven: the three phone checks (`docs/test-script.md` "B8 exam"), which the runbook's Done when needs on Phone A. BL-17 open (a paper whose phone never returns). Next: S30.

## Earlier

S28, exam timer, scoring and unlock rules (B8), on `feat/S28-exam-rules` (cut from the S27 head `efe602e`, worktree `../ATLAS-V1-S28`). D-66. Pure TypeScript, tests first (`eae2cb8`), test names read and OK'd by Bright before the code. `src/domain/examTimer.ts` (server start time plus a measured clock offset; app closed and reopened; phone clock 1 hour fast or slow; reopened after time; auto-submit at 0), `src/domain/scoring.ts` (objective per item marks, theory capped at the item max, percentage rounded down), `src/domain/examUnlock.ts` (every lesson segment complete or moved on, overview not counted). 39 tests, all three files 100%. Typecheck, lint, test (1436) pass. Nothing on Supabase or screens. Next: S29 exam screens.

## Earlier

S27, safeguarding alerts, offline checks, quality gate runner and tap-only (B7), on `feat/S27-safeguarding-gate` (cut from the S26 head `ce71552`, worktree `../ATLAS-V1-S27`). D-65. Tests first (`1f981c9` and two more). Every safeguarding flag gets a `safeguarding_alerts` row; `alert-admin` emails the admin through Resend (time and class only), kicked at once by ai-check and ai-overview and every minute by pg_cron through pg_net; retries at +2, +5, +10 minutes, then failed and kept. Typed answers that hit a fallback are queued on the phone and sent later with `record_only` (logged, flagged on safeguarding, nothing shown or kept). `npm run gate` with five fake gate pupils. `tapOnly` per check question: taps only, no AI call, ai-check refuses typing. Migration `20261129120000` on atlas-dev, alert-admin, ai-check and ai-overview deployed, `npm run alert:setup` done (Bright's OK in chat). Proven: `try:safeguard` 24 of 24 (flag, alert, not_configured try, retries by the cron path to failed, 401s, record-only, tap-only refusal, clean-up); `npm run gate -- --example` prints the percentages and writes the git-ignored results (stand-in model, a dry run); `test:rls` 244 of 244 after re-seeding; typecheck, lint, test (1385) pass. Re-run on the deployed S27 code: `test:cap`, `try:force`, `try:check`, `test:overview` all pass (they add `ai_calls` rows for the test pupils, so `test:rls` needs a re-seed before its next run, as D-59 (7)). Not proven: the email arriving (Resend not set up, `docs/install.md`), the airplane-mode check on Phone A and the safeguarding screen on a phone (`docs/test-script.md` "B7 safeguarding and offline"), the real gate (needs the Claude key and the 100-row sample).

## Earlier

S26, daily AI cap (B7), on `feat/S26-ai-cap` (cut from the S25 head `fd23b24`, worktree `../ATLAS-V1-S26`). D-64. Tests first (`a9b5c72`). Every AI try is reserved in the database before the call: `reserve_ai_call` (one advisory lock, counts today's UTC calls, inserts the try's row or a `cap_reached` row) and `finish_ai_call`, service role only; refusals are `daily_cap` (120 per pupil) or `global_cap`. App: "Let's use the choices for now." with the same tap options. Admin view `ai_usage_daily` (no pupil text, admin only). Migrations `20261129090000` and `20261129090100` on atlas-dev, ai-check and ai-overview deployed (Bright's OK in chat). Proven: `npm run test:cap` 19 of 19 twice (call 120 answered, 121 refused, two at once give exactly one, global cap refuses, rows cleaned up); `test:rls` 216 of 216; `try:check`, `test:overview`, `try:force` pass; typecheck, lint, test (1321) pass; `aiCall.ts` 100%. Not proven: Phone B at the cap (`docs/test-script.md` "B7 daily cap"), and the Anthropic Console spend limit (Bright, `docs/install.md`).

## Earlier

S25, shared AI wrapper (B7), on `feat/S25-ai-wrapper` (cut from `feat/S24-path-checklist` at `4111469`, worktree `../ATLAS-V1-S25`). D-63. `runAiJob` (`src/domain/aiCall.ts`, all 12 runbook failure cases tested) run by `_shared/callAi.ts` in ai-check and ai-overview; app calls through `src/data/aiClient.ts` with a 22-second limit. Deployed to atlas-dev. Proven: typecheck, lint, 1310 tests, the AI scripts on atlas-dev. Not proven: force panel fallback and timeout on a phone. `test:rls` 202 of 202 after re-seeding on 29 Nov. S20 to S25 wait for Bright's merge into `main` (one pull request from this branch). Also open: BUG-1 keyboard, third fix D-62 on `fix/keyboard-covers-field` (merged into S24 and S25), waiting for an iPhone and an Android check with the dev keyboard line.

## Earlier

S24, path checklist and Sprint 1 demo (the B6 gate), on `feat/S24-path-checklist` (cut from `fix/keyboard-covers-field` at `13707ea`, worktree `../ATLAS-V1-S24`). D-59. Dev-only Force verdict panel with 9 kinds, forced through ai-check with no model call (atlas-dev secret `ATLAS_DEV_FORCE`); `npm run check:stripped` proves it is absent from release bundles. `docs/path-checklist.md` and the Sprint 1 demo steps are ready for the team. Proven: typecheck, lint, 1158 tests, `check:stripped`, `try:force`, `try:attempt`, `try:why`, `try:segment`. Not proven: the checklist on both phones and the demo (team). `test:rls` 202 of 202 after re-seeding atlas-dev test rows once the team finished phone testing. Also on this chain: `fix/keyboard-covers-field` (BUG-1: D-58 failed on the phones, fixed again with react-native-keyboard-controller, D-60), merged in, waiting for the phone check.

## Earlier

S23, segment outcomes, on `feat/S23-outcomes` (cut from `feat/S22-why-readback` at `a7e8d78`, worktree `../ATLAS-V1-S23`). D-57. Tests first: `src/domain/outcome.ts` (outcome per try from the saved state, next part, return from Recommended, part status), last-seen times for Relearn from the pupil's attempts. Screens: "Well reasoned." with one sentence of reasoning, "Let's look at it another way." before the next version, the worked-example card with photo, "We'll come back to this one. You're not behind.", "Next part" and "Relearn"; Home's moved-on card says "Waiting for you" and opens a fresh round; the topic screen lists each part's status quietly. Proven: typecheck, lint, 1118 tests, `try:segment` and `try:attempt` all PASS on atlas-dev. Not proven: the five outcomes on a phone (team, `docs/test-script.md` "B6 outcomes"). Next: S24 path checklist.

## Earlier

S22, confidence, reason, check and read-back, on `feat/S22-why-readback` (cut from `feat/S21-segment-screen` at `0906360`, worktree `../ATLAS-V1-S22`). D-56. Tests first (`5f00988`): `src/domain/tieBreak.ts` (what to ask after an unsure or fallback check, two taps on the phone, final verdict by the server's `resolveAttempt`) and `src/domain/whyFlow.ts` (sure, why, check, read-back with one edit, picks, safeguarding), 45 tests, both 100%. Migration `20261128150000_tap_correct.sql` on atlas-dev: computed field `tap_correct` so the phone judges taps offline without the accepted answers (amends D-55). Phone: `src/data/aiCheck.ts` (20 s, zod, fallback), `src/components/lesson/WhyFlow.tsx` wired after "Next" on the segment screen. `npm run try:why` as TEST-P1 on 1B, all PASS: read-back states the pupil's idea, one edit re-checks under the same id, unsure tie-break with a borderline flag holding the AI output, fallback with a fresh id saved with `ai_fallback`, phone verdict equals server verdict each time. `try:segment`, `try:check`, `try:attempt` pass. Typecheck, lint, test (1079) pass, Android bundle builds. **Not proven: on a phone** (`docs/test-script.md` "B6 why and read-back"). Next: S23.

## Earlier

S21, segment screen part 1, on `feat/S21-segment-screen` (cut from `feat/S20-attempts-data`). D-55. Tests first (`9efe067`): `src/domain/segmentScreen.ts` (version for each try from routing.ts, question for exactly that try, "Part n of 5", answer draft with changed answer and time taken), 32 tests at 100%. Content for the screen read without accepted answers and kept on the phone (`src/data/segmentContentShape.ts`, `segmentContent.ts`). `YourTurn` (Caveat heading, typing first, "Choose an answer instead" with 3 pills, Next) and `app/(lessons)/segment/[id].tsx` (header P10, board with the routed version, "Watch again" keeps the answer, worked-example card, placeholders for S22 and S23). `npm run try:segment` as TEST-P1: 21 of 21 PASS. Typecheck, lint, test (1015) pass, Android bundle builds. Phone checks: `docs/test-script.md` "B6 segment screen" steps a to e run by the team and reported proven in chat (28 Nov), so video to question works on both phones. Next: S22.

## Earlier

S20, segment progress and attempt saving, on `feat/S20-attempts-data` (cut from `main`, which Bright fast-forwarded to the S19 merge). D-54. Tests first (`42e04e4`): `src/domain/attempt.ts` (save-attempt input, server verdict rule), `src/domain/segmentSync.ts` (server row to reducer state, phone or server copy, queue keep or drop), `src/data/segmentEngine.ts` (reducer effects to repository calls, fake repository); all 100% covered. Migration `20261128120000_attempts_rounds.sql` on atlas-dev: rounds, `check_results`, no direct pupil inserts on attempts, consent on lesson writes (BL-15), the tries rule with rounds in SQL, `start_segment_round`. Edge Functions save-attempt (the only attempt writer, idempotent by the phone-made id) and raise-flag (stalled, borderline) deployed; ai-check keeps its result per attempt id. Phone: lesson write queue, segment repository, `useSegment`. `npm run try:attempt` 39 of 39 PASS, RLS 202 of 202, `try:check` and `test:signin` pass. Typecheck, lint, test (963) pass, Android bundle builds. BL-14 and BL-15 closed. **Not proven: on a phone** (no screen uses `useSegment` until S21). Next: S21.

## Earlier

S19, the ai-check job, on `feat/S19-ai-check` (cut from `feat/S18-routing`). D-52. Tests first: `src/domain/aiSchemas.ts` (shared check result and reply shapes, model output parse, read-back rules) and `src/domain/check.ts` (prompt word for word, strict input, tap judging, user message with no name or class, code filter, tap read-back, combine). Both 100% coverage. Edge Function `ai-check` deployed to atlas-dev; migration `20261128090000_ai_check_grants.sql` applied. `npm run try:check`: 12 of 12 PASS (401, 403 as another pupil, 403 without consent, 400 for a name field, a fake tap and a wrong segment, two taps answered with no AI call, every reply matches `checkReplySchema`, no name or class in the logged input). The six runbook samples ran on the D-50 stand-in (Nemotron, 5 to 16 s each). Typecheck, lint, test (853) pass. **Not proven: on Claude** (key not set) **and a teacher reading of the verdicts** (1B content is still DRAFT). Next: S20.

## Earlier

S16b, board seek by gesture, on `feat/S16b-board-seek` (cut from `feat/S17-overview`, worktree `../ATLAS-V1-S16b`). D-53. Double tap left or right for 10 s back or forward, hold to keep moving, forward never past the furthest point watched, brief handwritten hint. `src/domain/boardSeek.ts` (23 tests first), `BoardVideo.tsx`, spec P11, test script step g. Typecheck, lint, test pass. **Not proven: step g on both phones** (BL-8). Merged into `feat/S19-ai-check`.

## Earlier

S18, routing and tries rules, on `feat/S18-routing` (cut from `feat/S17-overview`). D-51. Pure TypeScript, tests first (committed before the code). `src/domain/routing.ts`: `collectCodes`, `chooseFirstVersion` (interests, tie to a), `chooseNextVersion` (unseen, codes, interests, label, else worked example), `chooseRelearnVersion` (D-48). `src/domain/tries.ts`: reducer over status, phase, round, tries, versions seen and last codes; effects raise, note and clear stalled flag and log lucky guess; impossible events rejected. 64 new tests, both files 100% statements, branches, functions and lines. Typecheck, lint, test (785) pass. Nothing on Supabase or screens. Next: S19 ai-check. The rounds migration and BL-15 go to S20.

## Earlier

S17, overview stage and ai-overview, on `feat/S17-overview` (cut from `feat/S16-video-board`). D-49. Rules in `src/domain/overview.ts` (39 tests first: input shape with no name or class, 600 characters, output parse with zod, titles to segment codes, profile merge, both daily caps, queue keep or drop, prompt word for word from `specs/ai-prompts.md`). Edge Function `ai-overview` (claude-haiku-5-5 through `@anthropic-ai/sdk`, 20 s, one retry, every try logged in `ai_calls`, safeguarding flag) deployed to atlas-dev. Migrations `20261127120000_overview_interests.sql` (`profiles.overview_interests`, guard so only the function writes the overview words) and `20261127130000_ai_overview_grants.sql` (column grants for the service role) applied; types regenerated; `specs/data-model.md` amended. Phone: answers queued on the phone first (`src/data/overviewQueue.ts`), thanks shown at once, sent every 15 s and on app return. Overview questions under the board, Send and a quiet Skip, "Watch again" keeps the words. RLS 194 PASS; `npm run test:overview` 27 of 27 PASS on the fallback path. Typecheck, lint, test (699) pass, web and Android bundles build. D-50: until the Claude key is set, a free OpenRouter chain stands in on atlas-dev (fake pupils only). With it, `npm run test:overview` passes the AI answer path: Nemotron 3 Ultra answered in about 12 s, ai_result saved with segment codes, profile gained keywords and interests. Migration `20261127140000_fix_profiles_guard.sql` fixed the guard for the service role. **Not proven: the same on Claude** (key not set) **and every phone check** (`docs/test-script.md` "B5 overview", BL-8).

## Earlier

S16, topic download and board video, on `feat/S16-video-board` (cut from `feat/S15-home`). D-45. `.vtt` parser and video rules (`src/domain/vtt.ts`, `src/domain/videoPlan.ts`, tests first), topic download cache (`src/data/videoCache.ts`: one file at a time, pause and resume, size check, manifest by content version, works offline), board player on expo-video meeting P1 to P10, download screen and overview board on the topic route, dev "Board video test". R2 bucket `my-lessons-bucket` (D-45). D-46: 720p and 1080p. D-47: `npm run video:make` makes board videos locally (PC voice stand-in); overview `mat-OV-a` made (75 s, four sizes, poster, captions) and linked in the content file, imported to atlas-dev; uploaded and `media:check` 44 of 44 OK; **next: phone checks**. All 10 segment videos made too (27 Nov) and linked; uploaded, `media:check` 66 of 66 OK. Typecheck, lint, test (646) pass, web and Android bundles build. **Not proven: every phone check** in `specs/video-board.md` Done when (needs the upload, then content links and `content:import`).

## Earlier

S15, Home, on `feat/S15-home` (cut from `feat/S14-onboarding`). D-44. "Recommended for you" (teacher-set topics from the new `class_topics` table, segments moved on or missed in a re-check, a typed re-check slot for S33) and "Choose a topic" (Integrated Science, Mathematics "Coming soon"), topic cards with "5 parts" and a quiet progress line, prerequisite nudge (`src/domain/prerequisites.ts`, fake data in Jest) whose "Take me to the class topic anyway" always opens the topic, dev switch for a fake prerequisite on `/dev/components`. Home shows its phone copy first; the pupil gate is kept on the phone too, so an offline restart reaches Home. Migration `20261127090000_class_topics.sql` on atlas-dev, RLS 190, probe as TEST-P1 PASS. Typecheck, lint, test (559) pass, web export builds. **Not proven: the B4 gate on Phone A** (both sections open the topic, nudge shows and is skippable, airplane mode restart; BL-8).

## Earlier

S14, onboarding, on `feat/S14-onboarding` (cut from `feat/S13-codes-two-phones`), on the 23 Nov runbook (D-40: the 25 Nov rewrite was rolled back; its S14 tooling work is shelved on `feat/S14-tooling`, not for merge). D-41. Four screens plus the end screen in `src/components/onboarding/`, resume rule in `src/domain/onboarding.ts` (31 tests), answers kept on the phone first then synced, migration `20261126090000_onboarding.sql` on atlas-dev (`profiles.onboarding`, `profiles.onboarded_at`, pupil may set own name and class level). RLS 177, test:signin 25 PASS, probe as TEST-P3 PASS. Typecheck, lint, test (485) pass, web export builds. **Not proven: the B3 gate on Phone A** (stopwatch, resume, offline; `docs/test-script.md` "B3 onboarding", BL-8). BL-16 closed: `specs/data-model.md` amended with Bright present.

## Earlier

S13, pupil codes tool and two-phone test, on `feat/S13-codes-two-phones` (cut from `feat/S12-notice-consent-lock`). D-39. `src/domain/pupilCode.ts` (secure source passed in, unique by redraw), `npm run pupils:create -- --class "Test ..." --names names.csv [--consent]` makes pupil rows in atlas-dev and a git-ignored A4 code sheet in `content-work/pilot/`; `seed:dev` clears what it makes. Live: 13 fake pupils in Test Basic 7A, 13 in a new Test Basic 7C with consent, read-back matched, sheet 2 pages and 13 cards, no 0 O 1 I; a created pupil got needsPin, set a PIN, saw only its own row, wrong PIN no_match. Reseed left 0 created rows. RLS 166, test:signin 25 PASS. Typecheck, lint, test (432) pass. `docs/test-script.md` "B2 accounts" written. **Not proven: the B2 gate on two phones** (team runs the test script; BL-8 for Phone A).

## Earlier

S12, AI notice, consent gate and PIN lock, on `feat/S12-notice-consent-lock` (cut from `feat/S11-signin-screens`). D-38, BL-15. AI notice (draft text in `src/components/common/copy.ts`) saved once per pupil; every lesson route in `app/(lessons)/` behind `PupilGuard` (`src/domain/routeGuard.ts`); waiting screen with "Check again"; PIN lock after a cold start or more than 5 minutes away (`src/domain/lockRule.ts`), "Not you?". `npm run consent:set`. Seed: P3 has no profile (reseeded). Probe as P3: notice, waiting, consent on to onboarding, withdrawn back to waiting, other columns refused: 11 of 11. RLS 166, test:signin all PASS, web bundle builds. Typecheck, lint, test (394) pass. Device checks passed on the test device (P3 waiting then onboarding, PIN after 6 minutes away, "Not you?" to TEST-P2).

## Earlier

S11, sign-in screens, on `feat/S11-signin-screens` (cut from `feat/S10-pupil-signin-fn`). D-37. `app/(auth)/sign-in.tsx`: code (6 boxes, IBM Plex Mono, 0 O 1 I ignored), choose PIN, type it again, PIN (number pad, dots), all runbook copy, calm offline message with "Try again". Session saved by the Supabase client; `app/index.tsx` sends a returning pupil where `src/domain/nextScreen.ts` says. pupil-signin takes `{ code }` alone (redeployed); seed gives test pupils no PIN (reseeded). nextScreen tests 7, auth tests 68 in all; `test:signin` 25 of 25; a Node probe of the app flow for P1 reached `/notice` as expected; web bundle builds. Typecheck, lint, test (348) pass. You check run by Bright on the test device: stay signed in after reopening, lock after 5 wrong PINs with the minutes shown, calm no-connection message: all PASS. Still to repeat on Phone A, Android 9 or 10 (BL-8).

## Earlier

S10, pupil-signin Edge Function, on `feat/S10-pupil-signin-fn` (cut from `feat/S09-content-import`). D-36. Migration `20261125120000_pupil_signin.sql` (signin_rate table, six service-role-only functions) applied to atlas-dev, types regenerated, `SIGNIN_PEPPER` secret set, function deployed. `npm run test:signin` 21 of 21 PASS twice: needsPin, PIN set gives a session that RLS scopes to P1, bcrypt hash of 60 characters, 4 wrong PINs `no_match` (same as an unknown code), 5th locks for 15 minutes, right PIN refused while locked without checking, rate limit 429 at call 21, code never stored. RLS 166 of 166 (new: nobody but the service role can run the sign-in functions, `42501`). Domain tests 37. Typecheck, lint, test (299) pass. Earlier: Sentry DSN fixed (D-35), app starts.

## Earlier

S09, content import, on `feat/S09-content-import` (cut from `feat/S08-content-schema`). `npm run content:import` validates, reads atlas-dev, upserts only what changed on stable keys in one transaction, then reads back and checks. D-34: CLI login, no service role key; migration `20261125090000` adds `topics.prerequisites`, `topics.content_version`, `segments.misconceptions` (applied to atlas-dev, types regenerated). Draft loaded: 95 rows. Second run: "No changes". A one-word edit updates exactly 2 rows (the segment and the topic version). RLS 143 of 143 PASS. Import tests 38 of 38. Typecheck, lint, test (246) pass. S09 addendum: `specs/B1.md` task 6, dev-only screen `/dev/segments` (button on the sign-in placeholder) that signs in with a test user from `.env.test` and lists the Materials segments. Same query proven on atlas-dev from Node: anon sees no topic, P1 sees OV and 1A to 1E with the content version. Not seen on screen yet (BL-8). Tests 259. Watch: the very first write failed once with no message and rolled back cleanly; four writes since passed. The script now prints the CLI's full output on failure.

## Earlier

S08, content schema and draft content, on `feat/S08-content-schema` (cut from `feat/S07-seed-rls-tests`). `src/data/contentSchema.ts` with the cross-field rules (D-32), `content/materials.json` as a full DRAFT that passes, `npm run content:check` with JSON paths in plain English. D-33: a topic may have any number of segments (1A to 1Z, then 1AA), not only 1A to 1E. Schema tests 48 of 48, every cross-field rule has a failing case. Typecheck, lint, test (208) pass. Committed and pushed. Real content waits for the signed-off packs (freeze 5 Dec).

## Earlier


S07, seed data and RLS tests, on `feat/S07-seed-rls-tests` (cut from `feat/S06-db-learning`). `npm run seed:dev` seeds fake test people and rows into atlas-dev (D-31, no service role key on disk). `npm run test:rls` signs in as anon, P1 to P4, both teachers and the admin: 143 of 143 PASS. With RLS switched off on `flags` it gives 10 FAIL and exit code 1. Typecheck, lint, test (157) pass. Committed and pushed.

## Earlier today

S06 addendum (D-29) committed `3fb232a`, D-30 committed `ee78a4e`, both on `feat/S06-db-learning`.

S06, database part 2, on `feat/S06-db-learning` (cut from `feat/S05-db-people`). D-27 and D-28: spec table names, three tables added to `specs/data-model.md`, FR-30 amended so objective items are scored on the server. Two migrations applied to atlas-dev: 9 content tables and 8 learning, exam, mastery, flag and AI log tables, all with RLS. The answer key is in `exam_item_keys`, reachable by a pupil only through `get_exam_review` after their own attempt is submitted. D-29: lesson progress is owned by the server (third migration); pupils cannot write verdicts or segment status (BL-14 for S18). RLS tests 76 of 76 pass (S05 still 32 of 32). Types regenerated. Typecheck, lint, test (139) pass. Uncommitted.

## Earlier today

S05 committed and pushed (`8276b9d`). S05, database part 1, on `feat/S05-db-people` (cut from `feat/S04-eas-build`, with `chore/decision-rights` merged in). D-24 scope change committed (`5420903`): V1 is public with self sign-up behind an admin switch. Two migrations applied to atlas-dev (`gygmyjbuzbbngsoyoubg`, D-25): people tables with RLS, and the guard trigger fix. RLS tests 32 of 32 pass on atlas-dev (D-26). Types generated. Typecheck, lint, test (139) pass. Uncommitted.

## Earlier today

S04, first EAS build, committed `a982ea4` and pushed. EAS project `@lumielbright/atlas`. First build still waiting on Bright: EAS environment values, then the build run by hand (keystore prompt). Before that S04 work: on `feat/S04-eas-build` (cut from `feat/S03-supabase-sentry`). Repo side done: `eas.json` (three APK profiles), version 0.1.0 / versionCode 1, `scripts/bumpVersion.ts` with tests, "Hello ATLAS" with version on the sign-in placeholder, `docs/install.md`. Typecheck, lint, test (136) and Android export pass. Waiting on Bright: `eas login`, `eas init`, EAS environment values, first build run by hand (keystore prompt). APK size: not known until the first build.

S03 is committed (`6e44c17`, `100aea7`) and pushed to `origin/feat/S03-supabase-sentry`. Not proven: connection to atlas-dev and a scrubbed event in Sentry, both waiting on `.env` (needs `EXPO_PUBLIC_SENTRY_DSN` and `EXPO_PUBLIC_APP_ENV=dev`) and `supabase link`.

Earlier today: D-16 on `chore/decision-rights` (`fb6790f`), S02 committed on `feat/S02-theme` (`fc978ff`). S02 not proven on a phone (BL-8).

## Last merged session

None. `main` holds only `S00: init`. S00 is merged into `feat/S01-expo-skeleton`, and S01 is committed there (`58ac937`), not merged.

## Build step (B0 to B12)

B0 Setup. S00 and S01 committed, S02 built. `specs/` exists, so BL-1 and BL-2 no longer block B1.

## Open PRs

None yet.

## Next 3 sessions

1. Finish `.env`, run `supabase link`, then prove S01 to S03 on screen with the dev gallery: fonts, "Check connection", "Send test error".
2. Merge order for `main`: `chore/decision-rights`, `feat/S01-expo-skeleton`, `feat/S02-theme`, `feat/S03-supabase-sentry` (Bright merges). Expect a small `ops/DECISIONS.md` conflict: keep D-16 to D-18.
3. S04: first EAS build. Needs BL-5 (Expo account) and BL-8 (phones). Approve `@sentry/cli` install script first (`npm install-scripts approve @sentry/cli`) so builds can upload source maps.

## Dates at risk

- 26 Nov: `specs/B2-ai-notice.md` and `specs/B3-playful.md` (BL-12) are needed before S10 to S14.
- B0 "Done when" (25 Nov): needs the Expo account and EAS project (BL-5) and a phone (BL-8).

---

# Detail carried from 23 November, shift 2

## Where the project stands

The repo exists and the app builds. Expo SDK 58 app on branch `feat/S00-setup`,
one commit, working tree clean, not pushed because there is no remote yet.
Typecheck, lint and tests pass. Both the Android and the web bundle compile.

One thing is still unproven: **nobody has seen the screen render.** It compiles
and the page is served, but no browser and no phone has displayed it. Do not
call S00 finished until someone does.

No lesson content, no database, no accounts.

| Step | Sessions | State |
| --- | --- | --- |
| B0 Setup | S00 to S04 | Setup task done except the on-screen check. See the runbook gap list below |
| B1 Data model and content | S05 to S09 | Blocked on BL-2, `specs/data-model.md` does not exist |
| B2 Accounts | S10 to S13 | Not started |
| B3 Onboarding | S14 | Not started |
| B4 Home | S15 | Not started |
| B5 Overview | S16 to S17 | Not started |
| B6 Segment loop | S18 to S24 | Not started |
| B7 AI hardening | S25 to S27 | Not started |
| B8 Exam | S28 to S31 | Not started |
| B9 Mastery | S32 to S33 | Not started |
| B10 Dashboard | S34 to S37 | Not started |
| B11 Low data | S38 to S39 | Not started |
| B12 Handwriting | S40 | Not started |
| Release | S41 | Not started |

## What is built and checked

- Expo SDK 58.0.26, React Native 0.88.1, React 19.3.0, TypeScript 6.0.3, strict mode.
- Expo Router, routes in `app/` at the repo root. `src/app` deliberately absent, because Expo Router gives it precedence over `app/` when both exist.
- `app/index.tsx` shows ATLAS in Fraunces on paper `#F2F4F3`. Compiles, not yet seen.
- `app/_layout.tsx` loads eight font weights at runtime, so Expo Go works without a development build.
- `src/theme.ts`: all nine app tokens and all four board tokens from CLAUDE.md, spacing 4 to 32, pill and card radii, 1px border, no shadows, no red.
- `src/theme.test.ts`: 14 tests guarding every token value, the hex format, the app and board palettes staying separate, body text at 16px, the spacing scale, and that no red can enter the theme.
- Web export is `single`. SDK 58 changed the Expo Router default to `server`, so this is set on purpose and the export was checked to produce exactly one `index.html`.
- All 21 required packages installed, versions verified on disk.

## Checks, with how they were proven

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass, exit 0 |
| `npm run lint` | Pass. Confirmed it is really linting: `npx eslint . --format json` reports 6 files, 0 errors, 0 warnings |
| `npm test` | Pass, 14 tests |
| Android bundle | Pass, 1208 modules via `npx expo export` |
| Web bundle | Pass, 882 modules, one `index.html` |
| Dev server | HTTP 200 on `http://localhost:8081` and `http://192.168.0.174:8081` |
| Screen rendered in a browser | **Not proven** |
| Screen rendered in Expo Go | **Not proven**, no phone connected, BL-8 |

## Runbook gaps, carried forward

The runbook arrived in the repo after the setup work began. The setup task maps
onto parts of **S01** and **S02**, not S00, and the runbook says S00 is run by
Bright because it writes `CLAUDE.md` and `specs/`. See BL-11.

Still open from S01 and S02, listed in full at the end of
`ops/shifts/2026-11-23-2-build-operator.md`:

- The ESLint rule forbidding `react`, `react-native` and `expo` imports inside `src/domain/`. CLAUDE.md requires this too.
- Prettier.
- A real `src/domain` test and a `test:watch` script.
- The eight placeholder routes. This shift built one ATLAS screen instead, as instructed.
- The seven shared components, the dev components screen, accessibility labels, reduced motion.
- Theme location: runbook says `src/components/common/theme.ts`, it is at `src/theme.ts` as instructed.

## Next

1. Someone presses `w` and scans the QR, and ticks or fails the two unproven lines above.
2. Bright decides on BL-11, the branch naming and session split.
3. Bright clears BL-1 and BL-2 by writing `specs/`. S05 onward cannot start without the data model.
4. Then S01 and S02 properly, closing the gap list.
