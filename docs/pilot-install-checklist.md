# Pilot phone install checklist

For: the pilot coordinator and whoever installs the app at Detieso D/A Basic School. Runbook S41 item 12. Use one row per phone. Tick on paper as you go, then copy the row into the shift log.

Before you start: the school router is on and has internet, every phone is charged, and you have the install link from `docs/release-0.9.md` (or 1.0).

## For each phone

1. **Label.** Stick a number on the back of the phone (1, 2, 3 and so on). Write it in the table.
2. **Install.** Open the install link on the phone, download the APK and install it. If Android asks, allow installs from this source for this once.
3. **Open.** Open ATLAS. Pass: the sign-in screen ("Type your code"). No error, no blank screen.
4. **Download the topic** on the router's Wi-Fi. Sign in with the **"Pilot check" code** from Bright (a test pupil, never a real one). Open Materials and tap "Download". Pass: it finishes and says the topic is on the phone ("This topic is on your phone. It works without data now.").
5. **Sound.** Play 5 seconds of the overview video. Pass: you see the board and hear the voice. Turn the volume to a level the class can hear in a quiet room.
6. **Airplane mode.** Turn on airplane mode, close ATLAS fully, open it again, type the PIN. Pass: it opens and the overview plays. Turn airplane mode off.
7. **Sign out the test pupil.** On the PIN screen tap "Not you?", so the phone is ready for a real pupil.
8. **Charge** to 100%.

## Table

| Phone | Installed | Opens | Topic ready | Sound | Airplane mode | Signed out | 100% | Initials |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | | | |
| 2 | | | | | | | | |
| 3 | | | | | | | | |
| 4 | | | | | | | | |
| 5 | | | | | | | | |
| 6 | | | | | | | | |
| 7 | | | | | | | | |
| 8 | | | | | | | | |
| 9 | | | | | | | | |
| 10 | | | | | | | | |

A phone that fails a step: write the step and what you saw in `ops/BUGS.md`, put the phone aside, and carry on with the next one.

## After all phones

On one phone, Bright signs in with the **"Pilot check"** pupil's code (a test pupil on atlas-prod, `docs/release-runbook.md` step 8), does onboarding and plays the overview. Then "Not you?" on the phone, and in the dashboard withdraw that pupil's consent. Real pupils' codes are used for the first time by the pupils themselves on the pilot day: the dashboard cannot wipe a pupil's onboarding, so nobody else signs in with them.
