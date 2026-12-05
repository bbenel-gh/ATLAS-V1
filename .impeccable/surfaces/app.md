---
version: 1
slug: "app"
primary_target: "app"
related_targets: ["src/components/common/themes.ts"]
---

# Surface brief: ATLAS pupil app and dashboard (themable)

Scope: every pupil screen (sign-in, PIN, onboarding, home, settings, topic, segment, exam, results, mastered, recheck, notice, waiting) and the web dashboard. Visitor mode: Operate.
Audience: Basic 7 pupils (about 12) on cheap Android phones; teachers and admins on a laptop for the dashboard.
Task: learn and check one topic calmly; choose your own look.
Constraints: no red, highlights never mark wrong answers, calm copy, 4.5:1 text contrast on every look, 48dp targets, blur only on capable phones, none over the video. Code-led (app screens), no image generation.

## Direction contract

THESIS: The pupil owns the room. One calm learning shell that can be dressed five ways in two palettes, chosen by the pupil, instead of the category's one grey-with-accent tutoring app.

OWN-WORLD: Night: deep navy ground, white type, royal-blue pill buttons, hot-pink highlights for selection, progress and the current part. Classic: cream ground, ink-black type and buttons, burnt-orange highlights. Styles change only surfaces: Flat hairline cards; Glass frosted cards over soft coloured light; Soft neumorphic cards pressed from the ground; Clay puffy cards with inner light; Liquid glass clear panels with a bright edge and sheen. Fraunces headings, Inter body, Plex Mono labels.

STORY: The pupil sees where they are in Materials, what to do next, and that nothing is a race. They can open Settings and make the app theirs in two taps, and see the whole app change at once.

FIRST VIEWPORT: Home: greeting heading top left, settings icon top right (48dp); the class topic card with its five-part progress track in the highlight colour and one primary pill "Continue"; below, "Recommended for you". Settings: two pickers (Colours, Style) as rows of choice tiles, each tile a live miniature of that look, plus a full preview card.

FORM: seed: none (pinned). "Use blue, royal blue, white, and hot pink"; "navy blue for body, white writings and hot pink for highlights"; "1. cream, ink black and burnt orange 2. navy, white, hot pink"; "neumorphism and others" with Bright's four reference images (Glassmorphism, Neomorphism, Liquid Glass UI, Claymorphism).
Signature move: the live look switch: tapping a style tile re-dresses every surface on screen instantly, with the progress track and current part always lit in the highlight colour.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
