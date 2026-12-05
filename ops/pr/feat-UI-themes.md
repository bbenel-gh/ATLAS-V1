# Pupils choose their look: 2 colour sets and 5 styles (D-85)

## What changed

ATLAS has a new look, and each pupil can change it.

- **Settings screen.** A round icon at the top right of Home opens "Your look". Pupils pick:
  - **Colours:** Night (navy, white text, royal-blue buttons, hot-pink highlights) or Classic (cream, ink black, burnt orange).
  - **Style:** Flat, Glass, Soft (neumorphism), Clay, or Liquid glass.

  Each choice is a tile with a small picture of that look. A tap changes the whole app at once. The choice is kept on the phone and is never sent to the server.
- **Default:** a new pupil starts on Night with Flat. The teacher and admin dashboard always uses Night with Flat.
- **Every screen** follows the chosen look: cards, buttons, answer boxes, choices, the PIN boxes, the parts list, exam question dots, the "I'd suggest this first" sheet, and the onboarding steps.
- **Blur.** Glass and Liquid glass blur over soft coloured light on phones that can handle it: any iPhone, and Android 12 or later with 4 GB of memory. Other phones get a frosted fill instead, which costs nothing. The lesson video is never blurred.
- **Video board area:** unchanged. The videos will be made again before V1.0.
- **Rules:** the CLAUDE.md "Look" section was rewritten with Bright present. The old rule "no shadows" now applies only to Flat. The change is recorded as D-85.
- **New packages:** `expo-blur`, `expo-device`, `@expo/vector-icons`.

## How to test it on a phone

Follow `docs/test-script.md`, section "Looks: colours and style (D-85)".

- **iPhone (today):** open Expo Go on this branch. Tap the icon at the top right of Home, try all 10 looks, close and reopen the app, then open a lesson part in a few looks.
- **Android:** needs a new EAS build (`preview` profile), because `expo-blur` and `expo-device` are new native parts. On the cheapest test phone, check that scrolling stays smooth in Glass and Liquid glass.
- **Dev gallery:** the gallery (`/dev/components`) has a look switcher, a "Frosted fill forced" switch, and links like `/dev/components?look=classic.clay`.

## Checks

- `npm run typecheck`, `npm run lint`, `npm test` (2,544 tests) and `npm run check:stripped`: all pass.
- **New tests:**
  - colour arithmetic;
  - appearance rules (the default, the fallback for a broken saved choice, which phones blur);
  - text contrast of at least 4.5:1 on every surface in all 10 looks, with blur on and off;
  - theme tokens checked against CLAUDE.md.
- **Guard tests unchanged:** the no-red check and the hex-colour guard are kept word for word.

## Risks

- **Not seen on a real phone yet.** The 10 looks were checked in the web build of the dev gallery only (`.impeccable/review/`). Impeccable's finish review asked for Android and iPhone screenshots of Home and Settings before it gives a verdict. That review is still open.
- **Speed on a cheap Android phone.** Blur and shadows are new work for the phone. A phone that fails the blur check gets the frosted fill, but shadows in Soft and Clay still draw on every phone. Check on the cheapest test phone.
- **Timing.** The pilot starts 9 December. Bright decides whether this goes into the pilot build or waits for V1.0 on 15 December.
- **Merge conflict.** `ops/DECISIONS.md` holds the D-84 line, which is also on `chore/playwright-web`. Expect a small conflict there.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
