# Test script

## B2 accounts

Runbook S13. Proves the B2 gate: 3 test pupils sign in across 2 phones, the PIN lock works, and the consent gate works.
Use only the fake test pupils in atlas-dev. Never use a real pupil's code here.

### Before you start

1. Someone at the computer runs `npm run seed:dev`. This gives every test pupil a fresh start: no PIN, no lock.
2. Both phones have the dev build of ATLAS (or Expo Go) and a data connection.
3. The test pupils:

| Pupil | Code | Consent | Lands on after sign-in |
| --- | --- | --- | --- |
| TEST-P1 | TESTPA | yes | Home |
| TEST-P2 | TESTPB | yes | Home |
| TEST-P3 | TESTPC | none, on purpose | AI notice, then the waiting screen |

Each pupil chooses a PIN the first time. Write the PINs you choose on paper for this test only, then throw it away.

To "sign out" a pupil: close the app fully (swipe it away from recent apps), open it again, and the PIN screen shows. Tap "Not you?". You are back on the code screen.

Write each result (PASS or FAIL, and what you saw) in the shift log.

### a. Two pupils on two phones

1. Phone A: type code TESTPA. Choose a PIN, type it again. Tap "I understand" if the AI notice shows. Expected: Home.
2. Phone B: type code TESTPB. Choose a PIN, type it again. Expected: Home.

### b. Shared phone and the consent gate

1. Phone B: sign TEST-P2 out ("Not you?", see above).
2. Phone B: type code TESTPC. Choose a PIN. Tap "I understand" on the AI notice.
3. Expected: "You are all set. Your teacher will let you start soon." with "Check again". No way to reach Home or a lesson.

### c. One pupil on two phones

1. Phone A: sign TEST-P1 out.
2. Phone A: type code TESTPB and TEST-P2's PIN. Expected: Home. TEST-P2 is now signed in on Phone A, and it was signed in on Phone B earlier. Both work.

### d. Lock follows the code, not the phone

1. Phone B: sign TEST-P3 out. Type code TESTPA and a wrong PIN, 5 times.
2. Expected on the 5th try: "Too many tries. Please wait 15 minutes, or ask your teacher."
3. Phone A: sign out, type code TESTPA and TEST-P1's right PIN. Expected: refused with the lock message (the minutes may now be 14 or fewer). The lock covers every phone.
4. After 15 minutes, on either phone: TESTPA with the right PIN. Expected: Home.

### e. Code sheet

1. At the computer: `npm run pupils:create -- --class "Test Basic 7A" --names names.csv`, where names.csv holds fake first names, one per line.
2. Open the sheet it names (in `content-work/pilot/`) in a browser and print one page on A4 at 100%.
3. Expected: 12 cards per page with dashed cut lines, each with the class, first name, code and "Keep this code. Do not share your PIN.". No 0, O, 1 or I in any code.
4. Delete the printout and the sheet file when done. Run `npm run seed:dev` to remove the pupils again.

## B3 onboarding

Runbook S14. Proves the B3 gate: onboarding takes under 3 minutes, resumes after the app closes, and saves every answer.
Use TEST-P3 (code TESTPC): it is the test pupil with no profile.

### Before you start

1. At the computer: `npm run seed:dev`, then `npm run consent:set -- --code TEST-P3 --on`.
2. Phone A: sign in with TESTPC, choose a PIN, tap "I understand" on the AI notice. Onboarding opens.

### a. Under 3 minutes

1. Start a stopwatch when "What should I call you?" shows.
2. Go through every screen at a normal reading pace: name, class (Basic 7 is already picked), up to 4 interests, the three "would you rather" cards, then "Go to my lessons".
3. Expected: Home opens. Stopwatch under 3:00. Write the time in the shift log.
4. Expected on every screen: 4 small dots at the top, no numbers on screen, no score, no timer, nothing marked right or wrong, nothing red.

### b. Resume

1. Run the "Before you start" steps again (the reseed clears TEST-P3).
2. Answer the name and class screens. On the interests screen, close the app fully (swipe it away).
3. Open the app and type the PIN.
4. Expected: the interests screen, with the third dot current. Your name and class are kept (the end screen will say "Thank you, <your name>.").

### c. Saved

1. After a full onboarding, in the Supabase dashboard (atlas-dev), table `profiles`, row for TEST-P3.
2. Expected: `interests` lists your picks; `playful_choices` has radio, farm and song, each with `choice` and `ms`; `onboarding` has `name_ms`, `class_ms` and `interests_ms`; `onboarded_at` is set. Table `pupils`: your name and class level.

### d. Offline

1. Run the "Before you start" steps again. On the name screen, turn on airplane mode.
2. Finish onboarding offline. Expected: every screen works and "Go to my lessons" opens Home.
3. Turn airplane mode off and wait 15 seconds (or close and reopen the app).
4. Expected: the answers are in `profiles` as in step c.

## B5 board video

Runbook S16, changed by D-82 (4 Dec 2026: lessons stream live, nothing is saved). Proves the `specs/video-board.md` Done when list: no edge around the board, no player controls, pauses in the background and off screen, captions within half a second, streaming with no download, a calm pause and carry-on when the connection drops, and no rewatch after the answer.
Do every step on **both phones** (Phone A and Phone B). Write each line as PASS or FAIL, with the phone, in the shift log.

### Before you start

1. Phone signed in as TESTPA (TEST-P1), on Wi-Fi or mobile data, sound on, volume up.
2. Android only: Settings, Apps, ATLAS, Storage. Write down the "App size" plus "User data" figure.

### a. Streams at once, no download

1. Home, open the Materials topic.
2. Expected: no download screen and no size question. The poster shows, then the overview starts playing within a few seconds.
3. Under the board and the parts list: "Clearer video" with 360p picked, and "Clearer video uses more data." Pick 480p, go back to Home and open the topic again. Expected: the overview plays (sharper). Pick 360p again.
4. While the overview plays, nothing is saved: see step h.

### b. No edge, no controls

1. While the overview plays, look closely at all four edges of the board, in good light, with screen brightness up.
2. Expected: no line, frame, shadow or change of colour between the video and the board-coloured area around it. Captions sit under the board on the same colour.
3. Expected: the video started on its own with sound. If the phone started it muted, a "Tap for sound" pill shows. Tap once: sound comes on and the video does not restart.
4. Tap the board. Expected: it pauses, dims slightly, and "tap to continue" shows in handwriting. Tap again: it continues from the same place.
5. Press and hold on the video for 3 seconds. Expected: no menu, no controls, no seek bar, no picture-in-picture or cast button. Nothing appears at any time while it plays, except the short seek hint of step g.
6. Above the board: "Basic 7 Science · Materials", the title, and the journey label.

### c. Pauses in the background and off screen

1. During playback, press the home button. Wait 5 seconds, then reopen ATLAS (type the PIN if asked).
2. Expected: the video is paused at the same place. It plays again when you tap it.
3. During playback, scroll down until about half the board is off the top of the screen.
4. Expected: it pauses at about the half-way point. Scroll back: it plays again by itself.
5. Tap to pause, then scroll the board off and back. Expected: it stays paused, because you paused it.

### d. Captions within half a second

1. Pick 3 caption lines: one near the start, one in the middle, one near the end of the overview (75 seconds).
2. For each one, start a stopwatch the moment the caption appears and stop it when the voice starts that sentence. Use the lap button if your stopwatch has one.
3. Expected: each gap is under 0.5 seconds. Write the three times in the shift log.
4. Pause and continue once in the middle. Expected: captions stay in step with the voice.

### e. End state

1. Let the overview play to the end.
2. Expected: the last frame stays on the board (it does not go black or jump back to the start), and the next section fades in below and the screen scrolls to it.
3. Tap "Watch again". Expected: the screen scrolls back to the board and the same video restarts from the beginning.
4. Type an overview answer and tap Send (or tap Skip). Expected: "Watch again" is gone, and a double tap on the left of the board does nothing (D-82).

### f. Connection drops mid-video (P12)

1. Open a part (for example 1A) and let its video play for about 20 seconds.
2. Turn on airplane mode.
3. Expected: within a few seconds of the video running out of what it had loaded, the board dims and shows "Waiting for the internet. Your lesson will carry on." with a "Try again" pill under the captions. No error code, nothing red.
4. Turn airplane mode off. Expected: within about 10 seconds the video carries on by itself from the same point (not from the start). If it does not, tap "Try again": same result.
5. Open the topic with airplane mode on from the start. Expected: a calm offline line with a retry, never a stuck loading screen.

### g. Seek with taps and holds (P11)

Start from a fresh first watch: open a part you have not watched in this visit.

1. Let the overview play for about 30 seconds. Double tap the **left** half of the board.
2. Expected: it jumps back about 10 seconds, "back 10 s" shows in handwriting on the left and fades within a second, and the caption changes to the line for that moment straight away. Nothing else appears.
3. Double tap the **right** half. Expected: forward about 10 seconds, "forward 10 s" on the right.
4. Double tap the right half again, two or three times. Expected: it never goes past the point you had reached before step 1. When it can't go further, nothing happens and no hint shows.
5. Press and hold the **left** half. Expected: after half a second, "going back" shows and the video moves back quickly with the sound off. Lift your finger: it plays on from there. No menu.
6. Press and hold the **right** half. Expected: "going forward", moving forward only up to the furthest point watched. Lift: it plays on.
7. Tap once. Expected: it pauses (a short moment later than before, about a quarter of a second). Double tap the left while paused: it goes back and stays paused.
8. Let the video reach the end. Double tap the right. Expected: nothing happens. Double tap the left. Expected: back 10 seconds, it plays again, and the question below stays on screen.
9. TalkBack (optional): with TalkBack on, focus the board and swipe up or down to the actions. Expected: "Back 10 seconds" and "Forward 10 seconds" are offered and work.

### h. No rewatch after the answer, and nothing saved (D-82)

1. In a part, let the video end, type an answer, tap Next, tap sure or not sure, type a reason and send it.
2. Expected: from the moment the reason is sent, "Watch again" is gone and a double tap on the left of the board does nothing.
3. If the try is not sound, the next try shows "Let's look at it another way." and a different version (for example b after a). The first version is never played again in that round.
4. Finish the part so it ends, then tap "Relearn". Expected: the video is not the one you answered on last.
5. Android only: Settings, Apps, ATLAS, Storage. Expected: the size is about what you wrote in "Before you start" (a few MB more at most). It does not grow by tens of MB after watching several videos.
6. Phones that had the 2 Dec APK with a downloaded topic: after installing the new build and opening it once, the storage figure drops (the old lessons are deleted at start).

## B5 overview

Runbook S17 (amended by D-82). Proves the B5 gate: the overview answers are kept when the network drops, the profile updates when the network returns, and `ai_calls` logs every call with no names.

Before you start: the AI is set on atlas-dev (D-81), and Phone A has data or Wi-Fi.

### Send

1. Phone A, signed in as TESTPA (TEST-P1). Home, open the Materials topic. Watch the overview to the end.
2. Expected: under the board, "Watch again", "Tell a friend what this video was about, in one or two sentences.", "Which part felt confusing?", Send and Skip. No score, no tick, no colour on anything.
3. Type two sentences in the first box and one in the second. Tap Send.
4. Expected: "Thanks. That helps me choose how to teach this." and "Go to the first part". Nothing that looks like a mark.
5. Supabase dashboard (atlas-dev), within a minute: `profiles`, row for TEST-P1: `overview_keywords` has words you typed. `ai_calls`: one new row, job `overview`, model `claude-haiku-5-5`, `ok` true. Open its `input`: only `segment_titles`, `pupil_summary`, `pupil_confusion`, `response_id`, `try`. No name, no class.

### Offline

1. Go back to Home and open the topic again. Watch the overview to the end (it streams, so it needs data). Then turn on airplane mode, type, tap Send.
2. Expected: the same thanks message, at once. No error.
3. Turn airplane mode off. Close and reopen the app (or wait on any screen).
4. Expected: within a minute, a new `overview_responses` row with your text and an `ai_result`, and the profile gains the new words.

### Skip

1. Watch the overview to the end and tap Skip.
2. Expected: the thanks message, then you move on. No error. In `overview_responses`, a row with `skipped` true and no AI call for it in `ai_calls`.

### Watch again keeps your words

1. Type something, then tap "Watch again". Let the video end.
2. Expected: what you typed is still there.

## B6 segment screen (S21)

Run on Phone A and on Phone B. Signed in as a fake test pupil with consent. The phone has data or Wi-Fi (lessons stream, D-82).

### a. Video to question
1. From the topic, watch the overview, then tap "Go to the first part".
2. Check the header: "Basic 7 Science · Materials", the 1A title, "Part 1 of 5".
3. The board starts by itself, with captions under it. Let it play to the end.
4. Pass: the last frame stays, "Your turn" fades in, in handwriting, and the screen scrolls down to it. No right or wrong anywhere, nothing red.

### b. Typing and tapping
1. Type an answer. "Next" turns on. Delete it all: "Next" turns off.
2. Tap "Choose an answer instead". Three options appear as pills. Tap one: it fills in.
3. Tap "Type my answer instead". Your typed words are still there.
4. Pass: both ways work and switching back and forth loses nothing.

### c. Watch again
1. With some words typed, tap "Watch again".
2. Pass: the same video starts from the beginning and the screen scrolls up to the board. At the end, your words are still in the box. No try is used.

### d. Next
1. Tap "Next".
2. Pass: "How sure are you?" appears under your question and answer (S22, below).

### e. Connection drops (D-82)
1. Open 1A with data and let the video play. Turn on airplane mode before it ends.
2. Pass: the board shows "Waiting for the internet. Your lesson will carry on." with "Try again", and "Your turn" shows the question under it, so you can still answer.
3. Turn airplane mode off. Pass: the video carries on from the same point.

## B6 why and read-back (S22)

Run on Phone A and on Phone B. Signed in as a fake test pupil with consent. The phone has data or Wi-Fi (lessons stream, D-82). Until the 1B content is signed off (freeze 5 Dec) the AI verdicts follow DRAFT references, so judge the steps, not whether the verdict is right.

### a. Sure or not sure, then why
1. Open 1B, watch the video, type the answer "Iron is strong", tap "Next".
2. Pass: "How sure are you?" with "Sure" and "Not sure". Nothing else can be done until you tap one.
3. Tap "Sure". "Why do you think so?" appears. Type "because it is heavy". "Check my thinking" turns on.
4. Tap "Choose a reason instead": three reasons as pills. Tap "Type my reason instead": your words are still there.

### b. The check and the read-back
1. Tap "Check my thinking".
2. Pass: "Reading your answer" shows, then "Here's what I understood: You said that ... Is that right?" stating your idea, with "Yes" and "Not quite". No right or wrong anywhere, nothing red.

### c. Not quite, once only
1. Tap "Not quite". Change the reason to "because it does not bend easily". Tap "Check my thinking".
2. Pass: the new read-back shows with no "Is that right?" and no second "Not quite". If the check is unsure, "Which of these is closest to what you meant?" shows the options; pick and tap "Next".
3. Pass: the next try starts (another version or the worked example), or the end of the part. A try was used unless the answer and reason were both judged sound.

### d. Airplane mode
1. Start a new try. Answer by typing, tap "Sure", type a reason. Turn on airplane mode. Tap "Check my thinking".
2. Pass: within 20 seconds "I could not check that just now. Pick the one closest to what you meant." with your answer options and your reason options. Pick one of each, tap "Next", and the lesson carries on. Nothing waits on the network.
3. Turn data back on. Pass (admin): the attempt arrives with `ai_fallback` true.

### e. Two taps
1. Choose an answer and choose a reason (both tapped), with airplane mode on.
2. Pass: the read-back appears at once, made from your two choices, with no waiting.

## B6 outcomes (S23)

Run on Phone A and on Phone B. Signed in as a fake test pupil with consent who has not started 1A. The phone has data or Wi-Fi (lessons stream, D-82). To fail a try on purpose, choose a wrong answer and a wrong reason (two taps, no AI needed).

### a. Retry and worked example
1. Open 1A. Watch the video. Fail try 1.
2. Pass: "Let's look at it another way." and a different video starts at the top of the screen, then the try 2 question.
3. Fail try 2. Pass: "Let's look at it another way." and the worked-example card (text, and a photo if one loads) instead of a video, then the try 3 question.

### b. Come back later
1. Fail try 3.
2. Pass: "We'll come back to this one. You're not behind." with "Next part" and "Relearn". Nothing red, no verdict.
3. Pass (admin): a stalled flag for this pupil and 1A, not cleared.
4. Tap "Next part". Pass: 1B opens.

### c. Recommended and the topic screen
1. Go to Home. Pass: 1A is under "Recommended for you" with "Waiting for you".
2. Open the topic. Pass: under the overview, "Parts" lists 1A as "Waiting for you". No ticks, no red or green.

### d. Return and complete
1. On Home, tap the 1A card. Pass: 1A opens straight into a fresh try 1 with a video.
2. Answer well with a sound reason. Pass: "Well reasoned." and one sentence of the reasoning, with "Next part" and "Relearn".
3. Pass (admin): the 1A stalled flag shows cleared. Home no longer lists 1A. The topic screen shows 1A as "Done".

### e. Relearn
1. On the "Well reasoned." card tap "Relearn". Pass: a fresh try 1 with a video. Status stays "Done" on the topic screen whatever happens next.
2. Finish 1E. Pass: "Next part" goes to the exam screen (a placeholder until the exam sessions).

## Keyboard (BUG-1, D-60 to D-62)

Run on an iPhone and on at least one Android phone (the pilot phones are Android). First close Expo Go fully and open the project again, so the new keyboard code loads.

Above "Sign out (dev only)" a small line says which keyboard handling the phone uses (Keyboard: iOS built-in, Android library or Android fallback). Write it down with your results for each phone.

The rule, as in WhatsApp: when you tap a box, the keyboard slides up and the box slides up with it, sitting just above the keyboard. You always see what you type. The content above the box moves up too.

Check each box. Pass for every one: the box stays fully in view, just above the keyboard, while you type.

1. Sign in: the code boxes, then the PIN boxes.
2. PIN lock: leave the app for more than 5 minutes, come back, type the PIN.
3. Onboarding (a new test pupil): the name box.
4. Topic screen, after the overview: "Tell a friend" and "Which part felt confusing?".
5. A part, at "Your turn": the answer box. Type six lines; the box stops growing after about five lines and the line you type stays in view.
6. "Why do you think so?": the reason box.
7. Check, tap "Not quite", edit the reason.
8. Close the keyboard each time. Pass: the page settles with no jump. The board still pauses when scrolled off, and "Watch again" still scrolls back to it.

## Sprint 1 demo (S24)

Run once on Phone A with the dev build, as a fake test pupil who has not started the topic. Start a timer.

1. Sign in with the code and PIN. Pass: Home, or onboarding for a new pupil.
2. Onboarding: name, class, interests, the three choices. Pass: under 3 minutes, nothing marked right or wrong.
3. Open Materials. Watch the overview. Answer the two questions or skip. Tap "Go to the first part".
4. 1A to 1E: in each part answer at least one try badly on purpose (Force "Wrong + wrong", or a wrong answer), so every part has at least one retry. Finish each part or let it move on.
5. After 1E, "Next part". Pass: the exam screen (a placeholder until the exam sessions).
6. Stop the timer. In the shift log write: the total time, the time per part, and every moment someone was unsure what to do or what a screen meant. These go to Bright.

## B7 shared AI wrapper (S25)

Run on Phone A with the dev build, in a part you have not finished.

1. Force "Fallback", type an answer and a reason, check. Pass: at once, "I could not check that just now. Pick the one closest to what you meant." with the options; you carry on.
2. Force "Timeout", type, check. Pass: "Reading your answer" for about 22 seconds, then the same message and options; you carry on.
3. With no force, type an answer and a reason, check. Pass: the read-back as before.
4. Airplane mode on, type, check. Pass: within 22 seconds the tap options; you carry on.
5. Admin: in `ai_calls`, each real check has a row per try with `ok`, `latency_ms` and `try` in the input, and no name anywhere.

## B7 daily cap (S26)

Run on Phone B with the dev build, signed in as TEST-P2, in a part you have not finished.

1. On the computer: `npm run test:cap -- --hold`. It says TEST-P2 is at the cap.
2. On Phone B, type an answer and a reason, check. Pass: "Let's use the choices for now." with the tap options; no error, no red, you carry on.
3. Pick the options and finish the try. Pass: the outcome shows as for any fallback.
4. On the computer: `npm run test:cap -- --clear`. Then type and check again. Pass: the read-back as before.
5. Admin: `ai_usage_daily` for today shows a `cap_reached` row and `pupils_at_cap` at least 1, and no pupil text.

## B7 safeguarding and offline (S27)

Phone A with the dev build, signed in as TEST-P1, in a part you have not finished.

1. Force "Safeguarding", type an answer and a reason, check. Pass: only "Thank you for sharing. A teacher may check in with you.", no verdict. Bright receives the email within 2 minutes; it has the time and class, no name and no pupil text.
2. Airplane mode on. Type an answer and a reason, check. Pass: the tap options within 22 seconds; you carry on.
3. Airplane mode off and wait 30 seconds (or leave the app and come back). Admin: a new `ai_calls` row for TEST-P1 with job `check` for that answer. Nothing on the phone changes.
4. Admin: `safeguarding_alerts` shows the alert from step 1 as `sent` (or, before Resend is set up, `pending` or `failed` with `not_configured`).
5. On the computer: `npm run gate -- --example`, then `npm run gate`. Pass: the two percentages, the unsure count and the results file name print.

## B8 exam (S29)

Phone A with the dev build, signed in as TEST-P1.

0. On the computer: `npm run exam:dev -- --pupil p1 --reset --unlock --minutes 3`. Afterwards: `npm run exam:dev -- --minutes 30` and `npm run seed:dev`.
1. Open the Materials topic. Pass: "Take the topic exam" under the parts. Tap it. Pass: "You have worked through every part..." and the rules card with the question counts, 3 minutes and the three rules.
2. Tap "Start exam". Pass: the time left at the top in the mono font, ink colour, counting down; one question per screen; option pills; Previous, Next and the question dots; no right or wrong shown anywhere.
3. Answer two objective questions, tap "Go to the theory section". Pass: the reminder that you cannot go back, then the first theory question with its marks. Type an answer.
4. Press back. Pass: "Leave the exam? Your time keeps running." Choose "Stay in the exam".
5. Kill the app. Wait 4 minutes. Reopen and go to the topic exam. Pass: "Time is up. Your paper has been handed in." straight away (or the saved-offline line, then handed in once online). Admin: the attempt is submitted, `auto_submitted` true, the objective answers have marks, the theory answer is kept.
6. `npm run exam:dev -- --pupil p1 --reset`. Start again. During the exam, change the phone clock by 1 hour. Pass: the time left does not jump.
7. Leave the app open until zero. Pass: the short stop-work sound, then "Time is up. Your paper has been handed in."
8. `npm run exam:dev -- --pupil p1 --reset`, start, airplane mode on, tap "Hand in my paper". Pass: the unanswered count, then "Your paper is saved. Results will show when you are back online." Airplane mode off. Pass: within 10 seconds, handed in.

## B8 theory marking (S30)

Phone A with the dev build, signed in as TEST-P1. Marking runs on atlas-dev (the OpenRouter stand-in until the Claude key is set, D-50).

0. On the computer: `npm run exam:dev -- --pupil p1 --reset --unlock --minutes 30`. Afterwards: `npm run seed:dev`.
1. Start the exam, answer one objective question, go to the theory section. On theory question 1 type only `conduct heat` (under 5 words). Leave the other theory questions empty.
2. Tap "Hand in my paper", then "Hand in". Pass: "Your paper has been handed in." at once (the phone does not wait for the marking), then within about 30 seconds: "Some answers are being checked by a teacher. Your score may go up." and "Theory question 1: Being checked by a teacher". No marks, no right or wrong.
3. On the computer, find the answer id: `npx supabase db query --remote=<atlas-dev ref> --read-only "select x.id from exam_answers x join exam_items i on i.id = x.item_id where x.pupil_id = '<TEST-P1 id>' and i.kind = 'theory' and x.borderline;"`. Then `npm run mark:approve -- --answer <id> --marks 1`. Pass: "Approved 1 mark. Paper: ... final."
4. Nothing changes on the phone yet: the pupil sees the approved mark on the results screen (S31). `npm run try:theory` checks that the status turns to marked after approval.

## B8 results and retake (S31)

Phone A with the dev build, signed in as TEST-P1. Content imported with exam parts (`npm run content:import`).

0. On the computer: `npm run exam:dev -- --pupil p1 --reset --unlock --minutes 30`. Afterwards: `npm run seed:dev`.
1. Start the exam. Answer objective question 1 right and question 2 wrong, leave the rest of the objective section empty, write a full sentence for theory question 1. Hand in.
2. Tap "See your results". Pass: "You scored <marks> out of <max>." at the top (or the still-being-marked line, then the score after "Check again"). One card per question that lost marks: the question, your answer in grey-blue, "A good answer" in green (teal), "Watch part <code> again". No red anywhere. Theory cards show "What you got credit for" and "What was missing", or "Being checked by a teacher" with no mark.
3. Tap "Watch part <code> again". Pass: that part's video opens. Go back.
4. Tap "Revise weak parts". Pass: Home, with the weak parts under "Recommended for you", each with "Your exam showed this part is worth another look."
5. Open one of those parts, tap "Relearn" (a complete part starts a new round) and answer its first question. Back on Home, pull to refresh or reopen. Pass: that part is no longer listed for the exam.
6. Topic screen: "Your exam results" opens the same results. Tap "Retake now", then "Start exam". Pass: the rules card says Paper B and the questions are Paper B's (compare with the content file).
7. Hand in Paper B without answering anything. Open its results. Pass, once only: "It might help to look at part(s) ... again before your next try." naming the parts from step 2 not revised in step 5. Reopen the results. Pass: the line does not show again.
8. Retake once more. Pass: Paper A's questions in a different order, and the results say "This was a repeat paper: the same questions as before, in a new order."

## Exam hand-mark check (S31, the B8 gate)

1. Finish a full Paper A as TEST-P1 on Phone A, answering every question (a mix of right, wrong and part answers).
2. On the computer: `npm run exam:print -- --attempt <attempt id>` (find the id with `npx supabase db query --remote=<atlas-dev ref> --read-only "select id from exam_attempts where pupil_id = '<TEST-P1 id>' order by submitted_at desc limit 1;"`). It writes `content-work/pilot/paper-<id>.md`, git-ignored.
3. Print it. The content reviewer marks every question by hand with the scheme, before reading the app's mark.
4. Compare line by line. Pass: every objective mark matches; every theory mark matches or is borderline ("being checked by a teacher"). Write the comparison in the shift log, then delete the printed file and the paper.

## B9 mastery (S32)

Phone A with the dev build. Every paper here is made on the computer with `npm run mastery:dev` (atlas-dev test pupils only), so the scores are exact; the phone shows the real results and celebration. Afterwards: `npm run mastery:dev -- --pupil p1 --clear`, the same for p2, then `npm run seed:dev`.

1. Pass (TEST-P1). On the computer: `npm run mastery:dev -- --pupil p1 --percent 80`. It prints "Mastery: reached". Sign in as TEST-P1, open the topic, tap "Your exam results". Pass: the results show, then the celebration opens by itself: a tick drawn in dark ink on the paper-coloured square, "You have mastered Materials.", "You worked through every part and explained your thinking.", and "Back to my lessons". No confetti, badge, points or sound.
2. Tap "Back to my lessons". Pass: Home, and the Materials card says "Mastered" in green (teal) text. Tap the card. Pass: the topic opens as before, nothing is locked.
3. Open "Your exam results" again, and close and reopen the app and open them once more. Pass: the results show and the celebration does not open again.
4. Reduced motion: Android Settings, Accessibility, "Remove animations" on. Run step 1 again (it makes a new achievement). Pass: the tick is there at once, not drawn. Turn the setting off.
5. Not yet (TEST-P2). On the computer: `npm run mastery:dev -- --pupil p2 --percent 85 --moved-on 1E`. It prints "Mastery: not yet". Sign in as TEST-P2, open "Your exam results". Pass: the results as in S31, no celebration, and the word "failed" nowhere. Home: no "Mastered" on the card, and 1E waits under "Recommended for you".
6. Approval (TEST-P1). On the computer: `npm run mastery:dev -- --pupil p1 --percent 70 --provisional`. Open the results as TEST-P1. Pass: "Some answers are being checked by a teacher." and no celebration. On the computer, run the `npm run mark:approve` line it printed with `--marks 4`. It prints "Mastery reached on this paper". Open the results again ("Check again" or reopen). Pass: the score is final and the celebration opens once.

## B9 re-check (S33, the B9 gate)

Phone A with the dev build. Content imported with re-check reasons (`npm run content:import`). Afterwards: `npm run mastery:dev -- --pupil p1 --clear`, the same for p2, then `npm run seed:dev`.

1. Mastery first (TEST-P1). On the computer: `npm run mastery:dev -- --pupil p1 --percent 85`. Sign in as TEST-P1; the celebration may show, then Home.
2. Dev tools (Home, "Dev tools"), "Re-check (S33)", tap "Make re-check due now". Pass: "Done." Close the app fully and reopen it, sign in with the PIN. Pass: before Home, "Quick check on Materials. 3 questions. It takes about 2 minutes." with "Start" and "Later today".
3. Tap "Later today". Pass: Home, with "Check in" as the first card under "Recommended for you". Go to another screen and back to Home. Pass: Home stays (no re-check for 4 hours).
4. Tap the "Check in" card, then "Start". Pass: "Question 1 of 3", the question, typing first with "Choose an answer instead", then "How sure are you?", "Why do you think so?", the check, and "Here's what I understood: ..." with only "Next" (no "Not quite").
5. Answer items 1 and 2 well and item 3 badly. Pass: "Your learning has stayed with you. Well done for coming back to it." and "Back to my lessons". No score anywhere. Home: no "Check in" card, the Materials card still says "Mastered".
6. Miss (TEST-P2). On the computer: `npm run mastery:dev -- --pupil p2 --percent 85`. Sign in as TEST-P2, "Make re-check due now", reopen. Answer items 1 and 2 badly. Pass: "Let's look at a few parts again." and "Back to my lessons", no score, no "failed". Home: no "Mastered" on the card, and the parts of items 1 and 2 wait under "Recommended for you".
7. Offline (rule 5): repeat step 6 setup for TEST-P1, then turn on airplane mode before "Start". Pass: the questions still show and take taps after the check gives up, and the end line shows. Turn airplane mode off and wait 15 seconds. On the computer: `npx supabase db query --linked --read-only "select status, recheck_result from mastery m join topics t on t.id = m.topic_id where t.code = 'B7-MATERIALS';"` shows the result.
8. Preview build check (on the computer): `npm run check:stripped`. Pass: every marker, `atlas-dev-recheck-due` included, is in the dev bundle and absent from the release bundle.

## B10 admin shell (S34)

A laptop with Chrome or Edge, and Phone A with the dev build. Needs the S34 migration on atlas-dev, the dashboard deployed (or `npx expo start --web` on this computer), and a staff row for your email in atlas-dev (see `ops/STATUS.md`, "Bright must set up").

1. Open `<dashboard URL>/admin`. Pass: "ATLAS for teachers" and a "Staff email" box. Type an email with no staff account and tap "Send me a link". Pass: "If ... has a staff account, a sign-in link is on its way." and no email arrives.
2. Type your staff email, tap "Send me a link", open the link on the same laptop. Pass: the left menu (Flags, Pupils, Progress, Classes, AI usage), "Signed in as <your name> (admin)", 1px line borders, no shadows.
3. Classes, "Add a class": name "Test Basic 7C", level Basic 7, teacher "Teacher 7A Test". Save. Pass: the row shows with 0 pupils. Tap "Edit", change the name to "Test Basic 7C2", save. Pass: the new name shows.
4. Tap "Pupils" on that row. "Paste a list": three first names on three lines. Pass: "Add 3 pupils", then "Added 3 pupils.", three rows with 6-character codes (no 0, O, 1 or I), PIN "No PIN yet", consent "Not recorded".
5. "Print code sheet". Pass: a new tab with 3 cards (class, name, code, "Keep this code. Do not share your PIN."); print preview fits A4.
6. "Record consent" on two pupils: today's date and a form reference, "Save consent". Pass: "Given <date> (paper, <ref>)". Try a date after today. Pass: "The date the form was signed cannot be after today."
7. Phone A: sign in with the code of a pupil with consent, choose a PIN. Pass: the AI notice, then onboarding. Sign out ("Not you?"), sign in with the pupil without consent. Pass: the waiting screen.
8. Laptop: "Withdraw consent" on the first pupil. Phone A: sign that pupil in again. Pass: the waiting screen.
9. Laptop: "Reset PIN" on that pupil. Pass: PIN shows "No PIN yet". Phone A: sign in with the code. Pass: it asks for a new PIN.
10. Phone A: type a wrong PIN 5 times for another pupil. Laptop: reload Pupils. Pass: "Locked for 15 more minutes" and "Unlock". Tap it. Pass: "Code unlocked.", and Phone A signs in with the right PIN.
11. Audit (on the computer): `npx supabase db query --linked --read-only "select action, changed, at from admin_audit order by at desc limit 20;"`. Pass: one line per action above, by your staff id, column names only, no pupil names or form references.
12. A teacher (sign in as the 7A teacher's email, if it receives mail). Pass: only "Progress" in the menu. A pupil account: "This page is for teachers."
13. Phone A with the preview build: on the computer, `npx uri-scheme open atlas://admin --android`. Pass: the app's start (sign-in or Home), never the dashboard. On the computer: `npm run check:stripped`. Pass: "Neither Android bundle has the web dashboard".

## B10 progress (S36)

A laptop with Chrome or Edge, and a spreadsheet program (Excel, LibreOffice or Google Sheets). Needs the S36 migration on atlas-dev and the dashboard deployed (or `npx expo start --web` on this computer). Run `npm run seed:dev` first, so TEST-P1 to TEST-P3 are in Test Basic 7A.

1. On the computer: `npm run try:progress`. Pass: "All checks passed." It gives TEST-P1 to P3 a known state, checks every cell as the admin, both teachers, TEST-P1 and anon, then puts things back.
2. To see that state on the laptop, comment out the `finally` block's clean-up in `scripts/tryProgress.ts` for one run (put it back afterwards and run `npm run seed:dev`). Sign in, open "Progress", choose "Test Basic 7A". Pass, row by row:
   - Ama Test: Onboarding Done, Overview Done, 1A "Complete on try 1", 1B "Moved on after 3 tries", 1C "Complete on try 2", 1D and 1E "Not started", Exam latest and best "Paper A, 85%", Mastery "Achieved, re-check to come", Re-check "Due <date in 3 days>".
   - Kofi Test: Overview "Not yet", 1C "In progress, 2 of 3 tries used", "No exam yet", Mastery "Back to revision", Re-check "Missed, 1 of 3".
   - Esi Test: Onboarding "Not yet", every segment "Not started", Last active the time of the last `npm run seed:dev` (it counts every topic, and the seed gives her a test-topic attempt; D-75).
3. Stall counts. Pass: 1B "Moved on" 1 of 1 (100%); 1C "Wrong-reason retries ending sound" 1 of 2 (50%).
4. Pilot measures (admin only). Pass: "Finished onboarding to exam" 1 of 3; "Segments completed within 3 tries" 2 of 4; "Paper A" 85% average, 1 pupil; "Re-check" 0 of 1 passed; "Borderline checks agreed" 1 of 2; "Borderline theory marks approved unchanged" 1 of 1.
5. No cell uses colour alone and nothing is red. Every state is a word.
6. "Download CSV". Open the file in a spreadsheet. Pass: one header row (Pupil, Class, Onboarding, Overview, 1A to 1E, Exam latest, Exam best, Mastery, Re-check, Last active), one row per pupil, names as on the page, and no answers, reasons or "TRYPROGRESS" words anywhere.
7. Sign in as the 7A teacher (if the email receives mail). Pass: "Progress" shows only Test Basic 7A, with the stall counts and no pilot measures box.

## B10 teacher view and AI usage (S37)

A laptop with Chrome or Edge. Needs the S36 and S37 migrations on atlas-dev (applied 30 Nov 2026), the dashboard deployed or `npx expo start --web` on this computer, and `npm run seed:dev` run once.

1. On the computer: `npm run test:rls`. Pass: "0 failed", with the "Dashboard privacy (S37)" section all PASS.
2. Sign in as the 7A test teacher (if that email receives mail; otherwise use a teacher account of your own linked to a test class). Pass: the menu shows only "Progress", "Signed in as ... (teacher)", and the class choice shows only Test Basic 7A. No pilot measures box. The only button is "Download CSV".
3. In the address bar, replace the end of the address with `/admin/flags` and press Enter. Pass: "This page is for the admin." and "Go to Progress". Repeat with `/admin/pupils`, `/admin/classes` and `/admin/ai-usage`. Pass: the same words each time, and no flag, pupil or AI usage data appears even for a moment.
4. Type `/admin/settings`. Pass: "There is no page at this address."
5. Tap "Go to Progress". Pass: back on the progress table.
6. Sign out and sign in as the admin. Open "AI usage". Pass: a line like "312 of 2000 calls today", the cap box, and a table of the last 14 days (Day, Job, Calls, Failed, Average time, Pupils at their cap) with no pupil words anywhere.
7. Type `abc` in the cap box and choose "Save cap". Pass: "Type a whole number, like 2000." Type `20001`. Pass: "Choose a number from 1 to 20000."
8. Type a new number, for example 1999, and "Save cap". Pass: "Cap saved." and the line at the top shows the new cap. Put the old number back the same way.
9. Audit (on the computer): `npx supabase db query --linked --read-only "select action, changed, at from admin_audit where action = 'app_settings.update' order by at desc limit 5;"`. Pass: one line per save, `{global_daily_ai_cap}` only.
10. Give `docs/dashboard-guide.md` to the class teacher. Pass: they sign in and read their class's table without help.

## B11 offline and data use (S38, amended by D-82)

Phone B (fresh install, preview or dev build) for the offline run, and Phone A (dev build) for the numbers. Needs the S38 migrations on atlas-dev (applied 1 Dec 2026) and `npm run seed:dev` run once. Fill in `docs/data-use.md` as you go.

D-82: lesson videos stream and need the network; nothing is downloaded. What must still work offline is the sign-in PIN, the answers (kept and sent later) and the exam.

1. Phone B, Wi-Fi on: install, sign in as TEST-P1 with the code and PIN. Open Materials. Pass: no download screen; the overview plays.
2. With the network on, watch the overview and do parts 1A to 1E (videos need data). Pass: every video plays, and a worked-example card (if you reach one) shows its photo.
3. Turn on airplane mode. Close the app fully (swipe it away) and open it again. Pass: the PIN screen. Type the PIN. Pass: it opens (no "No connection" message). Lock it again (close the app fully), type a wrong PIN once. Pass: "That code and PIN did not match. Try again.", and the right PIN then opens it.
4. Still in airplane mode, open a part. Pass: the board shows "Waiting for the internet. Your lesson will carry on.", the question still shows under it, and the AI check gives up and offers tap options. Nothing traps you.
5. After the last part. Pass: Home shows every part done, and the topic screen offers "Take the topic exam" (opened with data first, so the paper is reserved).
6. Open the exam. Pass: the rules card with the number of questions and the minutes. Tap "Start exam". Pass: the first question and the timer. Answer a few questions and hand in. Pass: "Your paper is saved. Results will show when you are back online." Nothing else stopped you between steps 3 and 6.
7. Turn airplane mode off and wait 30 seconds with the app open. On the computer: `npx supabase db query --linked --read-only "select started_offline, started_at, submitted_at, status from exam_attempts order by created_at desc limit 1;"`. Pass: `started_offline` true, `submitted` with a hand-in time a few minutes after the start, not the time the network came back.
8. Space check: none needed since D-82, because lessons are not saved. Instead, Android: Settings, Apps, ATLAS, Storage before and after the whole topic. Pass: it does not grow by tens of MB.
9. Phone A, dev build, for the numbers: Dev tools, "Data use and speed (S38)", "Reset the counters". Do the whole topic once with the network on, overview to exam hand-in, noting the totals after each part as in `docs/data-use.md` section 2. Then fill in sections 1 to 4, including the speed lines (cold start with `adb shell am start -W`, three times).
10. Anything over 4 seconds in section 4: tell the build team, who fix it or write the reason in `ops/BLOCKERS.md`.
11. On the computer: `npm run check:stripped`. Pass: "All PASS", the data meter marker included.

## B11 bad network (S39, the B11 gate)

Phone A or Phone B with the **dev build** (for the queue view), with data on at the start. Needs the S39 migrations on atlas-dev and `npm run seed:dev` run once. The queue view is Dev tools, "Offline queues (S39)": items waiting per queue, failed tries, last error, oldest item, and "Send now".

1. **Everything arrives once, under the right pupil.** Sign in as TEST-P1. Turn on airplane mode. Do 3 segment attempts (answer, sure or not sure, why) and a whole exam, and hand it in. Pass: the queue view shows lessons, checks and exam items waiting; no screen shows an error with code or English from a computer.
2. Restart the phone (power off and on). Open ATLAS, still in airplane mode, unlock with TEST-P1's PIN. Pass: the queue view shows the same items waiting.
3. "Not you?", sign in as TEST-P2 (this needs the network: turn airplane mode off just for the sign-in, then on again straight after). Pass: the queue view shows TEST-P2's own queues (empty), and nothing of TEST-P1's is sent while TEST-P2 is signed in.
4. Turn the network on, wait a minute as TEST-P2. Then "Not you?" and sign in as TEST-P1. Wait up to 30 seconds. Pass: the queue view shows 0 waiting everywhere. On the computer: `npx supabase db query --linked --read-only "select p.display_name, count(*) from attempts a join pupils p on p.id = a.pupil_id where a.created_at > now() - interval '1 hour' group by 1;"`. Pass: only TEST-P1, with exactly the attempts made (no doubles); the exam paper once, `started_offline` true.
5. **Weak signal.** Stand where the signal is one bar (or use Android developer options to limit the network). Do one segment attempt. Pass: the answer check either answers or gives up within about 20 seconds and offers tap options; nothing is lost (the queue view empties once the signal is better).
6. **Network lost mid-video (D-82).** Play a part's video and turn on airplane mode half way. Pass: "Waiting for the internet. Your lesson will carry on." Turn the network on. Pass: it carries on from the same point, by itself or with "Try again".
7. **Airplane mode mid-exam.** Start an exam online, answer two questions, turn on airplane mode, answer the rest and hand in. Pass: "Your paper is saved. Results will show when you are back online." Network on: within about 30 seconds the paper is handed in (the queue view's exam count goes to 0).
8. **Backoff.** In airplane mode with items waiting, watch "failed tries" in the queue view for 3 minutes. Pass: it grows slowly (tries at about 10 s, 30 s, 2 min, 5 min), not every few seconds. Turn the network on. Pass: everything sends within about 15 seconds, without touching the app.
9. **Refused offline paper.** Only with the build team: on the computer, start an online exam for TEST-P1 from another phone or `npm run try:exam` style SQL while Phone A holds an offline-started paper, then let Phone A sync. Pass: the Flags page on the dashboard shows "Unsaved exam paper" for TEST-P1 with every question and answer; "Mark as handled" with a note closes it.
10. **No raw errors anywhere.** Through steps 1 to 9, look at every screen. Pass: no codes, no "Error:", no "undefined", no red. A screen that breaks shows only "Something went wrong on this screen. Try again." with a "Try again" button. Type a made-up address with `npx uri-scheme open atlas://nowhere --android`. Pass: "This page is not here." and "Go to my lessons".
11. On the computer: `npm run check:stripped`. Pass: "All PASS", the queue view marker included.

## B12 photo of handwriting (S40, the B12 gate)

Needs: a **new EAS dev build** with the camera modules (S40 added `expo-image-picker` and `expo-image-manipulator`; older builds do not show the option), Phone A, the S40 migration on atlas-dev (applied 1 Dec 2026), the **Claude API key** in atlas-dev secrets (the free stand-in cannot read images, D-78), and the admin switch on: dashboard, "AI usage", "Photo of handwriting", "Turn on". Turn it off again at the end.

1. Sign in as TEST-P1, open part 1B. Under the answer box. Pass: "Take a photo of my writing". On a tap-only question, in the exam and on the re-check: not there. Airplane mode on: not there; typing and taps still work.
2. Write 10 real answers on paper, some neat, some messy (mixed pens, lined and plain paper, normal classroom light). For each: tap "Take a photo of my writing", allow the camera the first time, photograph the answer. Pass: "Reading your writing.", then "I read: <text>. Is that right?" with the text in a box you can change, "Use this" and "Take another photo".
3. For each of the 10, write in the shift log: **read correctly**, or **corrected by the pupil** (what you changed). Fix any wrong words in the box, then "Use this". Pass: all 10 end with the right text in the answer box, and the normal check follows ("Sure" or "Not sure", "Why do you think so?").
4. Do the same once for a reason ("Why do you think so?"). Pass: the confirmed text becomes the reason.
5. A blank page or a photo of the floor. Pass: "I could not read that writing. Take another photo, or type your answer instead." Nothing is checked.
6. **No photos kept on the phone.** After step 3, open the phone's Gallery (and Google Photos). Pass: none of the photos. Open the Files app (or the file manager), look in Pictures, DCIM and Downloads. Pass: none. With `adb` (on the computer): `adb shell run-as <package> ls -R cache | grep -iE "jpe?g|png"`. Pass: nothing (photos are deleted on "Use this", on "Take another photo", on leaving, and at app start).
7. **No photos kept on the server.** On the computer: `npm run try:handwriting`. Pass: "Nothing new in Supabase Storage" and "The log holds the photo size and hash, never the photo". And: `npx supabase db query --linked --read-only "select job, input from ai_calls where job = 'read_handwriting' order by id desc limit 3;"`. Pass: each input has `question`, `field`, `image_bytes`, `image_sha256`, and no long image text.
8. The 120-a-day cap counts photo readings: the dashboard "AI usage" table shows "Handwriting" rows.
9. Dashboard: "Turn off". Phone: leave and reopen part 1B (within a minute). Pass: the photo option is gone.

## Looks: colours and style (D-85)

Needs: Expo Go on the iPhone (works today), then the next EAS build on an Android phone (expo-blur, expo-device and the icon font are new native or bundled parts). Record each result as "iPhone, Expo Go" or "Android, APK".

1. Open the app as a new pupil. Pass: navy background, white text, royal-blue buttons, pink highlights (Night with Flat).
2. Home: tap the round icon at the top right. Pass: "Your look" opens with "Colours" (Night, Classic) and "Style" (Flat, Glass, Soft, Clay, Liquid glass), each tile a small picture of that look. The chosen tiles have a pink ring and a tick.
3. Tap each style, then each colour (10 looks). Pass: the whole screen changes at once, with nothing unreadable and no red anywhere. Go back to Home and open a lesson part in at least 3 of the looks. Pass: cards, buttons, choices, the answer box and the parts list all follow the look; the lesson video area is not blurred and has no visible edge change.
4. Close the app fully and open it again. Pass: the same look as you left it, from the first screen.
5. Glass and Liquid glass on a phone that can blur (iPhone; Android 12 or later with 4 GB): cards are blurred over the coloured light. On an older or 2 to 3 GB Android phone: the cards are frosted, not blurred, and Settings says "On this phone, glass is frosted instead of blurred, so your lessons stay smooth." Scrolling stays smooth on the cheapest test phone in every look.
6. iPhone: Settings app, Accessibility, Display and Text Size, "Reduce Transparency" on. Pass: Glass and Liquid glass show the frosted fill.
7. Dashboard on a laptop (/admin). Pass: always Night with Flat, whatever any phone chose. Safeguarding flags show in the amber notice colour, never red.
8. A wrong answer in any look. Pass: never shown in pink, orange or red; the read-back looks the same as for a right answer.
