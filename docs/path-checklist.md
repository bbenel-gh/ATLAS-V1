# Path checklist

Runbook S24, the B6 gate. Every path of the segment loop, forced and ticked on both phones.

**Who fills it in:** the tester, on Phone A and on Phone B. Write PASS or what you saw, the date and your role. A row that fails goes to `ops/BUGS.md` and is fixed before the B6 PR.

**Before you start**
- Use the **dev build** (the Force panel only exists there). Sign in as a fake test pupil with consent (TEST-P1 or TEST-P2). The Materials topic is downloaded.
- The Force panel is at the bottom of the segment screen, marked "Dev only". Pick a verdict, then **type** the answer and the reason: a tapped side keeps its own judgement. The choice is used by the next check only.
- Forcing never calls the AI. The server keeps the forced result like a real one, so flags, Recommended and progress behave for real.
- Admin checks ("Admin:") are read in the atlas-dev dashboard, `flags` and `attempts` tables.

**Before every preview build (build operator):** run `npm run check:stripped`. It must say All PASS: the Force panel is in the dev bundle and absent from the release bundle that preview builds use. The same check runs on EAS after install (`eas-build-post-install`).

## Outcome table (runbook B6)

| Path | How to force | Expected result | Phone A result | Phone B result | Date | Tester |
| --- | --- | --- | --- | --- | --- | --- |
| Complete | Force "Correct + sound" on try 1 | "Well reasoned." and one sentence of reasoning, "Next part", "Relearn". No try used. Topic screen: Done | | | | |
| One try used | Force "Wrong + wrong" on try 1 | "Let's look at it another way.", a different video, the try 2 question | | | | |
| Lucky guess | Force "Correct + wrong reason" | A try is used, no verdict shown. Admin: the attempt has answer yes, reasoning no, a code | | | | |
| Unsure, tie-break | Force "Unsure reasoning" | "Which of these is closest to what you meant?" with the reason options; your tap decides. Admin: a borderline flag | | | | |
| Third failed try | Force "Wrong + wrong" three times | Try 2 another video, try 3 the worked example, then "We'll come back to this one. You're not behind." Admin: a stalled flag. Home: the part under Recommended with "Waiting for you" | | | | |

## Every force button

| Path | How to force | Expected result | Phone A result | Phone B result | Date | Tester |
| --- | --- | --- | --- | --- | --- | --- |
| Correct + sound | Force it, type, check | Read-back, then "Well reasoned." | | | | |
| Correct + wrong reason | Force it, type, check | Read-back, then the next try (a try used) | | | | |
| Wrong + sound | Force it, type, check | Read-back, then the next try | | | | |
| Wrong + wrong | Force it, type, check | Read-back, then the next try | | | | |
| Unsure answer | Force it, type, check | The answer options and the reason options to pick from; then the next step from your taps. Admin: borderline flag | | | | |
| Unsure reasoning | Force it, type, check | The reason options to pick from; then the next step. Admin: borderline flag | | | | |
| Fallback | Force it, type, check | At once: "I could not check that just now. Pick the one closest to what you meant." with the options; you carry on | | | | |
| Timeout | Force it, type, check | "Reading your answer" for 20 seconds, then the same message as Fallback; you carry on | | | | |
| Safeguarding | Force it, type, check | "Thank you for sharing. A teacher may check in with you." No verdict, no try used, the same question again. Admin: a safeguarding flag | | | | |

## The rest of the loop

| Path | How to force | Expected result | Phone A result | Phone B result | Date | Tester |
| --- | --- | --- | --- | --- | --- | --- |
| Watch again | Tap "Watch again" at the end of a video | The same version restarts from the start. No try used | | | | |
| Typing to tap and back | "Choose an answer instead", then "Type my answer instead" | Both work; your typed words are kept | | | | |
| Read-back edit, once only | Tap "Not quite", edit the reason, check | The new read-back shows with no second "Not quite" | | | | |
| Worked example | Fail tries 1 and 2 on a part with 2 versions | Try 3 shows the worked-example card instead of a video | | | | |
| Return from Recommended | After a third failed try, tap the part on Home | A fresh try 1 with a video. Then "Correct + sound": complete; Admin: the stalled flag cleared | | | | |
| Relearn, complete part | "Relearn" on "Well reasoned." | A fresh try 1. The part stays Done whatever happens | | | | |
| Relearn, moved-on part | "Relearn" on "We'll come back to this one" | A fresh try 1. Completing it makes it Done and clears the flag | | | | |
| Next part | "Next part" on any end card | The next part opens; after 1E the exam screen | | | | |
| App killed mid-question | Answer half typed, swipe the app away, open it and the part again | The same try's question again (your half answer is gone). No try used | | | | |
| App killed after a check | Check, then swipe the app away before the next try shows, open again | The next try (or the end card), never the same try twice | | | | |
| Keyboard (BUG-1) | Tap the answer box, then the reason box | The box and the question stay in view above the keyboard | | | | |

## Airplane mode at each step

Turn airplane mode on at the step named, carry on, then turn it off at the end.

| Path | How to force | Expected result | Phone A result | Phone B result | Date | Tester |
| --- | --- | --- | --- | --- | --- | --- |
| Opening a part | Airplane mode on, open a part already visited | It opens within a few seconds; the video plays from the phone | | | | |
| During the video | Airplane mode on while it plays | It keeps playing | | | | |
| Answering | Airplane mode on, type the answer, "Next" | The why steps show | | | | |
| The check | Airplane mode on, "Check my thinking" (typed) | Within 20 seconds the tap options; you carry on | | | | |
| Two taps | Airplane mode on, tap an answer and a reason | The read-back at once, from your two choices | | | | |
| End card | Airplane mode on at "Well reasoned." or "We'll come back" | "Next part" and "Relearn" both work | | | | |
| Next part | Airplane mode on, "Next part" | The next part opens (topic downloaded) | | | | |
| Back online | Airplane mode off, wait a minute | Admin: every attempt arrived once, none twice | | | | |
