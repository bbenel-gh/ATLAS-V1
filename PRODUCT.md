# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users

- **Pupils (primary):** Basic 7 pupils in Ghana, about 12 years old. First the pilot class at Detieso D/A Basic School (9 to 11 December 2026), then the public from V1.0 (15 December 2026). They use cheap Android phones, mostly alone, sometimes in class. Their job: learn one Integrated Science topic, Diversity of Matter: Materials, and show they understand it.
- **Teachers and admins (secondary):** on the web dashboard (Expo web export, same codebase), on a laptop. Their job: manage pupils and codes, see progress, approve borderline theory marks, handle flags and safeguarding alerts, set AI caps.

## Product Purpose

ATLAS V1 teaches one topic: an overview plus five segments (1A to 1E). Each segment is a narrated "board" video (handwriting on a board, with timed English captions), then a check question, a sure or not sure tap, and "Why do you think so?" every time. An AI check reads the answer and the reason back to the pupil. If the answer is not sound, the next try shows a different video version, chosen by a fixed rule from the pupil's misconception codes, never by AI. After all segments comes a timed exam (objective, then theory). Mastery means at least 80% on the exam, confirmed by re-check questions 3 days later.

Success: pupils finish Materials on their own phones and understand it, not just pass.

## Positioning

The reasoning is checked, not only the answer: every answer comes with "why", and help comes as a different explanation picked from the pupil's own misconception, never as a repeat of the same video.

## Operating Context

- Cheap Android phones with limited memory, mobile data or Wi-Fi. Lessons stream live, so a connection is needed (D-82). The exam keeps working offline.
- The APK is shared by public link. A Play Store listing comes later.
- Pupils sign in with a code or self sign-up, always with a 4-digit PIN, never with a child email or phone number.

## Capabilities and Constraints

- Expo (React Native, TypeScript), Expo Router, Supabase, expo-video. The dashboard is the web export of the same code.
- English only. No language selection.
- No streaks, XP, badges, leaderboards, red flashes, guilt messages or time pressure outside the exam.
- Wrong answers are never shown in red. No red anywhere in the app's colours.
- No open chat with the AI anywhere.
- Source of truth: `CLAUDE.md`, `specs/prd.md`, `specs/framework.md`, `specs/video-board.md`.

## Brand Commitments

- Name: ATLAS.
- Voice: calm, second person, short sentences. No exclamation marks, no em dashes. Example lines: "We'll come back to this one. You're not behind." and "Waiting for the internet. Your lesson will carry on."
- Pupils choose their own look in Settings (D-85): two palettes, Night (navy, white, hot pink, royal blue buttons) and Classic (cream, ink black, burnt orange), combined with five surface styles: Flat, Glass, Soft, Clay and Liquid glass. Night with Flat is the default and the dashboard's look. Bright's reference images for the four non-flat styles are binding.
- Fonts: Inter (body), Fraunces (headings), IBM Plex Mono (labels), Caveat (board-related text only).

## Evidence on Hand

- Content: `content/materials.json` (some texts still DRAFT until the content freeze).
- Temporary icon and splash (a gold A on ink) until Bright supplies the final icon (BL-4).
- No testimonials, pupil quotes or results exist yet. Do not invent any.

## Product Principles

1. Never trap or shame a pupil. The network, a wrong answer or a failed AI call always leaves a calm way forward.
2. Reasoning over recall: every check asks "why".
3. The pupil owns the experience: free choice of topic, recommendations never block, and the look is the pupil's to choose.
4. Works on the cheapest phone in the class.

## Accessibility & Inclusion

- Text contrast at least 4.5:1 in every palette and style combination.
- Touch targets at least 48 by 48. Focus rings for keyboard and switch access.
- Respect reduced motion and reduced transparency.
- Young readers for whom English is often a second language: plain, short words.
