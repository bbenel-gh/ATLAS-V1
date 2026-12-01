/**
 * Words for the photo of handwriting (runbook S40; D-78). Calm, second person,
 * short sentences, no exclamation marks (CLAUDE.md rule 7). The read-back line
 * is readBackLine in src/domain/handwriting.ts: "I read: <text>. Is that right?"
 */
export const PHOTO_COPY = {
  take: 'Take a photo of my writing',
  reading: 'Reading your writing.',
  editLabel: 'The words I read. You can change them.',
  lowConfidence: 'Some words may be wrong. Check them and change any that are.',
  useThis: 'Use this',
  another: 'Take another photo',
  unreadable: 'I could not read that writing. Take another photo, or type your answer instead.',
  typeInstead: 'Reading did not work this time. Type your answer instead.',
  noCamera: 'The camera is not available. Type your answer instead.',
  tooBig: 'That photo was too large to send. Take another photo, or type your answer instead.',
} as const;
