/**
 * Keeping a typed box above the keyboard (D-58). Pure TypeScript, no React.
 *
 * Android runs edge to edge (Expo SDK 58), so the window no longer shrinks
 * when the keyboard opens: the keyboard draws over the page. The shared
 * Screen measures the focused box and scrolls by this rule, so the pupil can
 * always see what they are typing.
 *
 * All numbers are in the scroll content's coordinates.
 */

/** Space kept between the box and the keyboard, and above a tall box. */
export const FIELD_MARGIN = 24;

export type FieldView = {
  /** Top of the box inside the scroll content. */
  fieldTop: number;
  fieldHeight: number;
  /** How far the page is scrolled. */
  scrollY: number;
  /** How much of the page shows above the keyboard. */
  visibleHeight: number;
  margin?: number;
};

/** Where to scroll so the whole box shows above the keyboard, or null when it already does. */
export function scrollToShowField({ fieldTop, fieldHeight, scrollY, visibleHeight, margin = FIELD_MARGIN }: FieldView): number | null {
  if (![fieldTop, fieldHeight, scrollY, visibleHeight].every(Number.isFinite) || visibleHeight <= 0) return null;
  const top = fieldTop - margin;
  const bottom = fieldTop + fieldHeight + margin;
  if (fieldTop >= scrollY && bottom <= scrollY + visibleHeight) return null;
  // A box too tall for the space, or one above the view: show its top, where the words start.
  const target = fieldTop < scrollY || bottom - top > visibleHeight ? top : bottom - visibleHeight;
  return Math.max(0, Math.round(target));
}
