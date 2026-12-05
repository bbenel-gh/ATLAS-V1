---
name: ATLAS
description: One calm learning shell for Basic 7 science, dressed by the pupil in two palettes and five surface styles.
colors:
  night-ground: "#0B1A3F"
  night-surface: "#13285C"
  night-raised: "#1A3370"
  night-text: "#FFFFFF"
  night-text-soft: "#C3CDEA"
  night-primary: "#2E5BFF"
  night-on-primary: "#FFFFFF"
  night-accent: "#FF3D9A"
  night-accent-text: "#FF85BF"
  night-on-accent: "#0B1A3F"
  night-accent-soft: "#3A1D55"
  night-line: "#2A4382"
  night-notice: "#FFC15A"
  night-notice-soft: "#3A3320"
  classic-ground: "#F5EEDC"
  classic-surface: "#FFF9EC"
  classic-raised: "#FFFFFF"
  classic-text: "#17130E"
  classic-text-soft: "#584F44"
  classic-primary: "#17130E"
  classic-on-primary: "#FFF9EC"
  classic-accent: "#A84500"
  classic-accent-text: "#A84500"
  classic-on-accent: "#FFFFFF"
  classic-accent-soft: "#F6DCC4"
  classic-line: "#DCCFB2"
  classic-notice: "#7A5600"
  classic-notice-soft: "#F3E3B5"
  board: "#F6F0E6"
  board-ink: "#1C2740"
  board-muted: "#6B6558"
  board-line: "#E4DCCB"
typography:
  display:
    fontFamily: "Fraunces_600SemiBold"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: "48px"
  headline:
    fontFamily: "Fraunces_600SemiBold"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: "36px"
  title:
    fontFamily: "Fraunces_600SemiBold"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "28px"
  body:
    fontFamily: "Inter_400Regular"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: "24px"
  body-strong:
    fontFamily: "Inter_600SemiBold"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "24px"
  small:
    fontFamily: "Inter_400Regular"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "IBMPlexMono_500Medium"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
    letterSpacing: "0.4px"
  caption:
    fontFamily: "IBMPlexMono_500Medium"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
    letterSpacing: "0.4px"
rounded:
  bar: "3px"
  card: "16px"
  field-glass: "18px"
  field-clay: "20px"
  field-liquid: "22px"
  card-glass: "24px"
  card-puffy: "28px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.night-primary}"
    textColor: "{colors.night-on-primary}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "12px 24px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.night-text}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "12px 24px"
    height: "48px"
  choice-pill-selected:
    backgroundColor: "{colors.night-accent}"
    textColor: "{colors.night-on-accent}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "12px 24px"
    height: "48px"
  choice-pill:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.night-text}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.pill}"
    padding: "12px 24px"
    height: "48px"
  text-field:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.night-text}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: "12px 24px"
    height: "48px"
  card:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.night-text}"
    rounded: "{rounded.card}"
    padding: "16px"
  home-card:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.night-text}"
    rounded: "{rounded.card}"
    padding: "24px"
  icon-button:
    backgroundColor: "{colors.night-surface}"
    textColor: "{colors.night-text}"
    rounded: "{rounded.pill}"
    size: "48px"
  lesson-board:
    backgroundColor: "{colors.board}"
    textColor: "{colors.board-ink}"
---

# Design System: ATLAS

## Overview

**Creative North Star: "The Pupil's Own Room"**

ATLAS is one calm learning shell that the pupil dresses for themselves. Two palettes (Night, Classic) combine freely with five surface styles (Flat, Glass, Soft, Clay, Liquid glass), giving ten looks built from one function, `buildLook(palette, style, { blur })`. The palette decides every colour; the style decides only how surfaces are made: fill, edge, corner, depth and the light behind them. Layout, type, spacing and copy never change between looks.

Night + Flat is the default for every new pupil and the only look of the teacher and admin dashboard. The lesson video sits outside the system on its own paper-coloured board, identical in every look.

The room is calm: one column, generous padding, pill controls, no red, no alarms, no motion beyond an instant press response. Highlight colour marks where the pupil is (selection, progress, the current part) and never marks anything as wrong.

**Key Characteristics:**
- Ten looks from 2 palettes x 5 styles; Night + Flat is the default and the dashboard look.
- Palette owns colour; style owns surface material only.
- Pill buttons and fields, rounded cards, 48px minimum targets.
- Fraunces headings, Inter body, IBM Plex Mono labels; Caveat only near the board.
- At least 4.5:1 text contrast on every surface of every look, blur on and off (`themes.test.ts`).
- No red token anywhere (`theme.test.ts`: no hue below 20 or above 340).

## Colors

Each palette has the same fourteen roles; components read roles (`look.c.*`), never palette names. Hex values live only in `src/components/common/theme.ts`.

### Primary
- **Royal Blue** (night-primary): Night's main button fill. Also feeds the blue light pools behind Glass and Liquid glass.
- **Ink Black** (classic-primary): Classic's main button fill, the same ink as Classic's text.

### Secondary
- **Hot Pink** (night-accent) / **Burnt Orange** (classic-accent): the highlight. Selected choices, the filled part of every progress track, the focus ring, the selected-tile ring, the check badge, the text cursor selection.
- **Pink Text** (night-accent-text): a lighter pink for highlight-coloured text on Night cards ("Mastered"), so it stays readable. Classic uses burnt orange as is.
- **Plum Wash** (night-accent-soft) / **Peach Wash** (classic-accent-soft): tinted fill behind a selected option in Flat, Soft and Clay.

### Tertiary
- **Marigold** (night-notice) / **Ochre Brown** (classic-notice): something for a teacher to notice (dashboard flags, "Being checked by a teacher"). Never an error colour. In Classic it also tints Soft and Clay shadows warm.
- **Notice Washes** (night-notice-soft, classic-notice-soft): fills behind notices; Classic's feeds a sand light pool in Glass.

### Neutral
- **Deep Navy** (night-ground) / **Cream** (classic-ground): the screen ground. Night + Soft is the one exception: it sits on night-surface so both neumorphic shadows show.
- **Surface Navy** (night-surface) / **Warm Paper** (classic-surface): cards, secondary buttons, fields.
- **Raised Navy** (night-raised) / **White** (classic-raised): a card above a card; Clay cards.
- **White** (night-text) / **Near Black** (classic-text): headings and body.
- **Mist** (night-text-soft) / **Umber** (classic-text-soft): secondary text, labels, placeholders.
- **Hairline** (night-line, classic-line): Flat borders and the empty part of the Flat progress track.

### Board (lesson video area only)
- **Board Paper** (board), **Board Ink** (board-ink), **Board Muted** (board-muted), **Board Line** (board-line). The video background matches `board` exactly so the player has no edge. These four never change with the look and never colour app chrome.

### Named Rules
**The No Red Rule.** No colour token has a hue below 20 or above 340, and no token name contains red, danger, error or alert. Enforced in `theme.test.ts`.

**The Highlight Is Never Wrong Rule.** The accent marks selection, progress and the current part. It is never used to mark a wrong answer, and nothing replaces it for that purpose. Errors are plain text with a retry button.

**The Roles Not Palettes Rule.** Components read `look.c.<role>`. A new screen must look right in both palettes without a palette check.

## Typography

**Display Font:** Fraunces SemiBold (600)
**Body Font:** Inter Regular (400) and SemiBold (600)
**Label/Mono Font:** IBM Plex Mono Medium (500)
**Board Hand:** Caveat Bold (700), board-related text only.

**Character:** A warm, slightly bookish serif for headings over a plain, very legible sans for reading, with a mono for small metadata. Type never changes with the look.

### Hierarchy
- **Display** (600, 40/48): rare large moments.
- **Headline** (600, 28/36): screen titles ("title" size in code), e.g. Settings.
- **Title** (600, 20/28): card and section headings ("heading" size in code).
- **Body** (400, 16/24): all reading text. Body strong (600, 16/24) is the button and choice label.
- **Small** (400, 14/20): hints under a name, as on Settings tiles.
- **Label** (500, 13/18, 0.4px tracking, uppercase, text-soft): field labels and short metadata such as a segment code or "Set by your teacher". **Caption** (500, 12/16) for the smallest metadata.

### Named Rules
**The Five Fonts Rule.** Only the registered font set exists (Inter 400 and 600, Fraunces 600, Plex Mono 500, Caveat 700); `theme.test.ts` fails any text style using another.

## Layout

A single scrolling column inside `Screen`, over the look's `Backdrop`. Spacing uses only six steps (4, 8, 12, 16, 24, 32); the scale is fixed by the runbook and no step is added without changing it first. Cards pad 16 (generic) or 24 (home cards) with 8 between their lines; sections sit 12 apart. Settings lays its tiles out as a wrapping two-column grid (tile min width 140, gap 12); an odd count gets an empty cell so the last tile keeps its width. Every touchable is at least 48 by 48. The dashboard uses the same tokens in Night + Flat.

## Elevation & Depth

Depth belongs to the style, not the screen. Flat and the two glass styles have no shadows; Soft and Clay are the only styles with shadows (`usesShadow`). Glass and Liquid glass convey depth with see-through fills over soft pools of coloured light, plus real blur on capable phones (`canBlur`: iPhone, or Android API 31+ with about 4 GB of memory, never with reduce transparency on). Elsewhere they fall back to a frosted fill at higher opacity. Exact shadow, blur, glow and sheen values are in `.impeccable/design.json`.

### Shadow Vocabulary
- **Soft raised** (cards; small version on buttons): a light edge up-left and a shade down-right, both cut from the ground, so the card looks pressed out of the screen. Borderless.
- **Soft pressed** (fields, selected option): the same pair, inset.
- **Clay puffy** (cards, secondary buttons, selected option): a soft drop below with an inner light top-left and inner shade bottom-right. Borderless.
- **Clay button** (primary button): a short drop with an inner top light and inner bottom shade.

### Named Rules
**The Shadows Only In Soft And Clay Rule.** Flat, Glass and Liquid glass surfaces never carry a box shadow.

**The Warm Shade Rule.** In Classic, Soft and Clay shadows are tinted with the notice ochre, not black; in Night they are black with white highlights.

**The Board Is Never Blurred Rule.** Blur only acts on the backdrop light pools behind the content. The lesson video is never inside the blur target, and no see-through surface or blur sits over it.

## Shapes

Pills for every control: buttons, choice pills, single-line fields (999). Cards are rounded and grow rounder as the style gets softer: Flat 16, Glass and Soft 24, Clay and Liquid glass 28. Multi-line fields take the card-like field radius of their style (Flat 16, Glass and Soft 18, Clay 20, Liquid 22). Icon buttons are 48px circles. Progress bars are short 6px bars with 3px ends, capped at 56 wide. Borders are 1px in Flat and Glass, 1.5px bright rims in Liquid glass, and none in Soft and Clay (except the 1px accent edge on a selected option).

## Components

Every surface component spreads the look's surface (`look.card`, `look.primaryButton`, `look.secondaryButton`, `look.input`, `look.selected`) through `surfaceStyle`, and draws `SurfaceLayers` behind its children for blur and sheen. Press feedback is instant (opacity 0.85 to 0.9, scale 0.96 to 0.985), not animated, so it is safe under reduced motion.

### Buttons
- **Shape:** pill (999), min 48 tall and wide, 24 horizontal and 12 vertical padding, body-strong label.
- **Primary:** palette primary fill with on-primary text. Glass and Liquid add a white rim; Clay adds the clay button shadow; Soft the small raised shadow.
- **Secondary:** the style's secondary surface with text colour.
- **Focus:** a 2px outline in the accent, offset 2px, outside the element so layout never shifts. Disabled: 0.4 opacity.
- **Icon button:** 48px circle on the secondary surface with one 22px Feather icon in text colour; the label is for screen readers only.

### Chips
- **Choice pill:** unselected is a secondary button; selected is filled with the accent and on-accent text. Roles radio, checkbox or button. Never marked right or wrong.

### Cards / Containers
- **Corner Style:** per style (16 / 24 / 24 / 28 / 28).
- **Background:** surface in Flat and Soft (Soft on the ground colour), raised in Clay, surface at partial opacity in the glass styles.
- **Shadow Strategy:** see Elevation & Depth.
- **Border:** 1px line (Flat), white edge (Glass 1px, Liquid 1.5px), none (Soft, Clay).
- **Internal Padding:** 16 for a plain card, 24 for a home card, gap 8.

### Inputs / Fields
- **Style:** the style's input surface, pill shaped, min 48 tall, body text, text-soft placeholder, accent selection colour.
- **Focus:** border turns accent plus the 2px accent focus ring.
- **Multi-line:** field radius of the style, 96 to 160 tall, then scrolls inside itself.

### Navigation
- Screens open from a header row: icon button left (back) or right (settings, "Change how ATLAS looks"), headline beside it. No tab bar in the pupil app.

### Progress Track (signature)
- One short bar per part: done parts in the accent (`track.fill`), the rest in the track colour (line in Flat, a translucent text tint in glass styles, a dark or ochre wash in Soft and Clay). No numbers on screen; screen readers hear "2 of 5 parts done".

### Look Tile (signature)
- A Settings radio tile on the card surface: a live 112px miniature of the look it gives (ground, light pools, a card with "Aa", a four-bar track and a button), drawn without blur, then the name and a small hint. Selected: 2px accent border and a 20px accent check badge. Tapping re-dresses the whole app at once.

### Lesson Board
- The video area: board colour background matching the video exactly, no frame, no shadow, no visible controls, captions below. Unchanged by palette or style.

## Do's and Don'ts

### Do:
- **Do** read colour from `look.c.<role>` and surfaces from `look.card`, `look.primaryButton`, `look.secondaryButton`, `look.input`, `look.selected`; keep hex values in `theme.ts` only.
- **Do** check every new screen in both palettes and all five styles; `themes.test.ts` must keep 4.5:1 text contrast on every look, blur on and off.
- **Do** keep touch targets at least 48 by 48 and give every touchable the 2px accent focus ring.
- **Do** keep Night + Flat as the default and as the dashboard's only look.
- **Do** keep press feedback instant (opacity and a small scale), never an animation.

### Don't:
- **Don't** add a colour with a hue below 20 or above 340, or any token named for errors.
- **Don't** use the accent, or any colour, to mark a wrong answer; errors are plain text and a retry button.
- **Don't** give Flat, Glass or Liquid glass surfaces a shadow.
- **Don't** blur on phones that fail `canBlur`, and never blur or overlay the lesson video.
- **Don't** use board tokens or Caveat for app chrome, or change the board with the look.
- **Don't** add a spacing step or a font outside the registered set.
