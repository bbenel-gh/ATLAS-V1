# Data use and speed, Materials topic

For: Bright, the pilot coordinator and the build team. Runbook S38 (B11), `specs/prd.md` section 11 ("Data use", "Speed", "Offline").

The numbers come from one full run of the topic on **Phone A** (the slowest test phone, Android 9 or 10, 2 GB) with a **dev build**. Steps: `docs/test-script.md`, "B11 offline and data use (S38)". Every cell marked "to measure" is still empty until that run. Nothing here is a guess.

**Changed by D-82 (4 Dec 2026): lessons stream live and nothing is saved.** There is no topic download and no free-space rule. Every time a video plays it uses data again, including the next video warmed up ahead. A pupil who watches 1 version of each part uses less; a pupil who needs try 2 and 3 uses more. The pilot needs reliable data or school Wi-Fi for the lessons. The board shows "Waiting for the internet. Your lesson will carry on." when it runs out.

## 1. Video data per view (streamed)

About 500 kbps at 360p (`specs/video-board.md` section 2), so roughly 3.5 MB for a 55-second part video and 4.7 MB for the 75-second overview. Measure on the phone's own counter.

| Quality | One part video (MB) | Overview (MB) |
| --- | --- | --- |
| 360p (default) | to measure | to measure |
| 480p | to measure | to measure |

## 2. Data while doing the topic

From the dev panel ("Dev tools", "Data use and speed (S38)"). Reset the counters before the run. Note the totals after each step.

| Step | AI calls (MB) | Other server calls (MB) | Notes |
| --- | --- | --- | --- |
| Overview answers (ai-overview) | to measure | to measure | |
| Part 1A, every try | to measure | to measure | tries used: |
| Part 1B | to measure | to measure | |
| Part 1C | to measure | to measure | |
| Part 1D | to measure | to measure | |
| Part 1E | to measure | to measure | |
| Exam, start to hand-in | to measure | to measure | theory marking runs on the server, not the phone |
| Average per part, AI checks only | to measure | | |

## 3. One pupil, end to end

| | MB |
| --- | --- |
| Videos streamed (360p), every version watched | to measure |
| Lesson content and exam paper (part of "content" in the meter) | to measure |
| AI checks and overview, whole topic | to measure |
| Sync, sign-in and other calls | to measure |
| **Total for one pupil** | to measure |

## 4. Speed on Phone A

The goal is under 4 seconds for each (`specs/prd.md` section 11). Anything over 4 seconds gets a fix or a line in `ops/BLOCKERS.md` saying why.

| Measure | How | Result | Under 4 s? |
| --- | --- | --- | --- |
| Cold start (app closed, to the first screen) | `adb shell am start -W -n <package>/.MainActivity`, the `TotalTime` line, 3 runs, slowest. Also the dev panel line "Cold start (JS start to first screen)" | to measure | |
| Screen change (Home to topic, topic to part, part to next part, part to exam) | dev panel "Screen change", slowest of the run | to measure | |
| Video start (board shown to first frame, streamed; faster when warmed up ahead) | dev panel "Video start", slowest of the run | to measure | |
| PIN unlock with no network (S38) | stopwatch, from the 4th digit to Home | to measure | |

## 5. Offline audit (runbook S38 item 5)

Every pupil screen in airplane mode. Allowed to need the network: lesson videos, posters, captions and worked-example photos (D-82: they stream, and the board waits calmly), AI checks (they fall back to tap options), exam hand-in, sync, a first sign-in on a phone, and results after hand-in.

| Screen | Offline after download | How |
| --- | --- | --- |
| App start (`/`) | Works | The last pupil gate kept on the phone (S15) |
| PIN lock | **Fixed in S38** | Before: the PIN went to the server, so airplane mode trapped the pupil (flagged in D-38). Now: checked against a hashed copy in the phone's secure store, same 5 tries and 15 minute lock |
| AI notice, waiting, onboarding | Works for a pupil who has finished them | Gate copy; onboarding answers queue (S14) |
| Home | **Fixed in S38** | Home copy (S15). Before: a part finished offline did not count on Home or for the exam. Now the phone's part status is merged in |
| Topic, overview board and questions | Video needs the network (D-82); answers work | The board shows the calm waiting line; overview answers queue (S17) |
| Segment (videos, questions, reasons, worked example) | Questions and reasons work; video and photo need the network (D-82) | Lesson text is kept on each topic visit (S38). The question shows under a board that cannot stream, so the pupil is not trapped |
| AI check | Falls back to tap options (allowed) | Typed answers queue (S27) |
| Exam rules card and Start | **Fixed in S38** | Before: the rules card and Start needed the server. Now the next paper is reserved while online and opened on the phone clock offline (D-76) |
| Exam questions, timer, auto-submit | Works | Saved exam and anchored clock (S29) |
| Exam hand-in | Queued (allowed) | Sent with the offline start claim first, then answers, then the hand-in with the phone's time, clamped on the server |
| Results, mastery celebration | Need the network (allowed: after hand-in) | Marking happens on the server |
| Re-check | Works once its questions are on the phone | Kept when Home first sees it due online (S33). **Known gap:** a re-check that falls due while the phone stays offline is not shown until the phone is online once; logged for S39 |

## 6. What the dev meter counts

Dev builds only; `npm run check:stripped` proves it is not in a release build (marker `atlas-dev-data-meter`).

- **Videos and photos:** not counted since D-82 (they stream through the player, not through the meter). Use the Android data counter below.
- **Content:** topic, segment and exam-paper reads, and posters and captions.
- **AI:** calls to `ai-check` and `ai-overview`, sent plus received.
- **Other:** sign-in, sync, saving attempts and answers, exam hand-in.

Server responses without a content length are counted from their body. TLS and HTTP headers are not counted, so the phone's own data counter (Android Settings, Network, Data usage, ATLAS) is the check: write its number for the run here too.

| Android data counter for ATLAS, whole run | to measure |
| --- | --- |
