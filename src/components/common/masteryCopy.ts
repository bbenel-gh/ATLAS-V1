/**
 * Mastery copy (runbook S32 items 3 and 5; FR-34; CLAUDE.md rules 6 and 7).
 * Calm, short, second person. No points, badges or exclamation marks.
 */
export const MASTERY_COPY = {
  title: (topicName: string) => `You have mastered ${topicName}.`,
  body: 'You worked through every part and explained your thinking.',
  back: 'Back to my lessons',
  /** Teal text on the Home topic card. */
  homeBadge: 'Mastered',
  /** "Diversity of Matter: Materials" is "Materials": the part after the colon. */
  shortName: (title: string) => {
    const t = title.trim();
    if (!t) return 'this topic';
    const i = t.lastIndexOf(':');
    return i >= 0 && i < t.length - 1 ? t.slice(i + 1).trim() : t;
  },
} as const;
