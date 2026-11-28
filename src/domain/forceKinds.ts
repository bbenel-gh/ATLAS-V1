/**
 * The dev-only forced verdict kinds (runbook S24 item 1, D-59). Kept apart
 * from devForce.ts so check.ts can use them without an import cycle.
 */
export const FORCE_KINDS = [
  'correctSound',
  'correctWrongReason',
  'wrongSound',
  'wrongWrong',
  'unsureAnswer',
  'unsureReasoning',
  'fallback',
  'timeout',
  'safeguarding',
] as const;
export type ForceKind = (typeof FORCE_KINDS)[number];

/** Kinds that ai-check builds (no AI). Fallback and timeout stay on the phone. */
export const SERVER_FORCE_KINDS = [
  'correctSound',
  'correctWrongReason',
  'wrongSound',
  'wrongWrong',
  'unsureAnswer',
  'unsureReasoning',
  'safeguarding',
] as const;
export type ServerForceKind = (typeof SERVER_FORCE_KINDS)[number];

export function isServerForce(kind: ForceKind): kind is ServerForceKind {
  return (SERVER_FORCE_KINDS as readonly string[]).includes(kind);
}
