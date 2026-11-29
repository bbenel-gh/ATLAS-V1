/**
 * Copy for the steps after "Next" on the segment screen (runbook S22).
 * Calm, second person, short sentences, no exclamation marks, no em dashes
 * (CLAUDE.md rule 7). Lines in quotes in the runbook are used word for word.
 */
export const WHY_COPY = {
  sureQuestion: 'How sure are you?',
  sure: 'Sure',
  notSure: 'Not sure',
  why: 'Why do you think so?',
  typeHint: 'Type your reason',
  chooseInstead: 'Choose a reason instead',
  typeInstead: 'Type my reason instead',
  check: 'Check my thinking',
  reading: 'Reading your answer',
  fallback: 'I could not check that just now. Pick the one closest to what you meant.',
  /** S26: the daily AI cap is reached (rule 13). Calm, no blame, the same choices. */
  capFallback: "Let's use the choices for now.",
  readBack: (readBack: string) => `Here's what I understood: ${readBack} Is that right?`,
  /** After the one edit the second result is accepted, so there is no question. */
  readBackAccepted: (readBack: string) => `Here's what I understood: ${readBack}`,
  yes: 'Yes',
  notQuite: 'Not quite',
  tieBreak: 'Which of these is closest to what you meant?',
  yourAnswer: 'Your answer',
  yourReason: 'Your reason',
  next: 'Next',
  safeguarding: 'Thank you for sharing. A teacher may check in with you.',
} as const;
