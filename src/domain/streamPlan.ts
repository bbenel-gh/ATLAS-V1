/**
 * Live lesson video (D-82, Bright, 4 Dec 2026; specs/video-board.md P3, P9,
 * P11, P12). Pure TypeScript, no React.
 *
 * Videos stream from R2 and nothing is saved to the phone. While a video
 * plays, only the next video that is already decided is warmed up, in memory:
 * the next part's first version (chosen by interests, so known in advance),
 * or, once a check says the try is not sound, the version routing.ts picks for
 * the next try. Nothing is guessed before the pupil's answer decides it.
 * Once the answer and reason are sent, the version is not shown again.
 */
import type { CheckResult } from './aiSchemas.ts';
import { chooseFirstVersion, chooseNextVersion, type RoutableVersion } from './routing.ts';
import type { WhyStep } from './whyFlow.ts';

/** Where a try is: the video playing, the question, or a step after "Next" (whyFlow.ts). */
export type TryStage = 'watching' | 'question' | WhyStep;

/** Stages before the reason is sent. From "checking" on, answer and reason are in. */
const BEFORE_REASON_SENT: readonly TryStage[] = ['watching', 'question', 'sure', 'reason'];

/** "Watch again" (P9) and back seek (P11) are offered only until the reason is sent. */
export function canRewatch(stage: TryStage): boolean {
  return BEFORE_REASON_SENT.includes(stage);
}

const MAX_TRIES = 3;

export type PreloadInput = {
  stage: TryStage;
  /** The check result for this try, once there is one. */
  check: Pick<CheckResult, 'answerCorrect' | 'reasoningSound' | 'misconceptionCodes'> | null;
  /** This segment's versions. */
  versions: readonly RoutableVersion[];
  /** Labels seen in this round, including the one on screen. */
  seen: readonly string[];
  tryNumber: number;
  interests: readonly string[];
  /** The part after this one, or null after the last part (the exam is text). */
  nextPart: { segmentCode: string; versions: readonly RoutableVersion[] } | null;
};

export type PreloadTarget = { kind: 'nextTry'; label: string } | { kind: 'nextPart'; segmentCode: string; label: string };

/** The one video to warm up now, or null. */
export function preloadTarget(input: PreloadInput): PreloadTarget | null {
  const { check } = input;
  const notSound = check !== null && !(check.answerCorrect === 'yes' && check.reasoningSound === 'yes');
  if (!canRewatch(input.stage) && notSound && input.tryNumber < MAX_TRIES) {
    const next = chooseNextVersion(input.versions, input.seen, check.misconceptionCodes, input.interests);
    // No unseen version left: the next try is the worked-example card, not a video.
    return next.kind === 'version' ? { kind: 'nextTry', label: next.label } : null;
  }
  const part = input.nextPart;
  if (!part || part.versions.length === 0) return null;
  return { kind: 'nextPart', segmentCode: part.segmentCode, label: chooseFirstVersion(part.versions, input.interests) };
}

/** P12: carry on from the same point after the connection comes back, inside the video. */
export function resumeAt(position: number, duration: number): number {
  if (!Number.isFinite(position) || position < 0) return 0;
  if (Number.isFinite(duration) && duration > 0) return Math.min(position, duration);
  return position;
}

/** A load shorter than this is normal buffering and shows nothing. */
export const WAIT_AFTER_MS = 3000;

export type PlayerStatus = 'idle' | 'loading' | 'readyToPlay' | 'error';

/** P12: when the board shows "Waiting for the internet. Your lesson will carry on." Never a raw error. */
export function boardWait(input: { status: PlayerStatus; loadingForMs: number }): 'none' | 'waiting' {
  if (input.status === 'error') return 'waiting';
  if (input.status === 'loading' && input.loadingForMs >= WAIT_AFTER_MS) return 'waiting';
  return 'none';
}
