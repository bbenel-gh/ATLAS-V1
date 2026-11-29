/**
 * Re-check copy (runbook S33 items 1, 4 and 5; FR-35; CLAUDE.md rules 6 and 7).
 * Calm and short. No score, no "failed", no exclamation marks.
 */
export const RECHECK_COPY = {
  intro: (topicName: string) => `Quick check on ${topicName}. 3 questions. It takes about 2 minutes.`,
  start: 'Start',
  later: 'Later today',
  progress: (n: number, of: number) => `Question ${n} of ${of}`,
  passed: 'Your learning has stayed with you. Well done for coming back to it.',
  missed: "Let's look at a few parts again.",
  back: 'Back to my lessons',
} as const;
