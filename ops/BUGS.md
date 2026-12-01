# Bugs

Owned by the QA tester. Anyone may add a row. Newest first.

Write what you did, what you saw, and what you expected. Name the phone and the
Android version. Never paste a pupil's name, a password or a key into this file.

Severity, one of:
- **crash**: the app closes or freezes.
- **wrong mark**: an answer, a reasoning check or an exam mark is judged wrongly.
- **blocks pupil**: a pupil cannot carry on with the lesson.
- **minor**: wrong wording, wrong spacing, wrong colour.

| ID | Date | Phone | Screen | Steps | Expected | Actual | Severity | Session | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| BUG-1 | 28 Nov 2026 | Test phones (reported by Bright) | Segment: Your turn, Why do you think so? | Watch the segment video, tap the answer box or the reason box and type | The box and the words stay in view above the keyboard | The keyboard covers the box; the pupil cannot see what they type | blocks pupil | S21 to S23 | Open. D-58 failed on the phones (28 Nov, Bright: the keyboard still covers the box). Fixed again with react-native-keyboard-controller (D-60, D-61): still covered on an iPhone in Expo Go (Bright, 28 Nov). Third fix D-62 (iOS built-in, Android library or fallback), to be checked on an iPhone and an Android phone |
| BUG-2 | 1 Dec 2026 | Team (Bright, owner), BL-17 checks | `npm run try:results` (script, not a screen) | Run `npm run try:results` on atlas-dev | "The paper is provisional while it waits" passes every time | It passes only when the stand-in model left the theory answer unmarked or borderline. The check sets an answer borderline by SQL but the paper status is not worked out again, so a paper already `marked` stays `final`. 1 Dec: failed 3 of 4 runs on the BL-17 code and passed 1 of 1 on the old code, so it is the model's marking, not BL-17 | test only, no pupil effect | S31 | Open. Not changed (rule 10). Needs Bright's decision: whether the check should call `recompute_exam_total` after setting the answer borderline, which tests what it means to test |
