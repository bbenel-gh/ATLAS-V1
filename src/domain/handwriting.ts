/**
 * Photo of handwriting (runbook S40; specs/B12.md; specs/ai-prompts.md
 * ai-read-handwriting, amended for D-78; CLAUDE.md rules 2, 3, 9, 13, 14).
 *
 * The pupil photographs a written answer or reason. ai-read-handwriting
 * reads it; the pupil always sees "I read: <text>. Is that right?" and can
 * edit it; nothing is checked until "Use this". The confirmed text then goes
 * through ai-check with mode "photo". The photo is never kept: not in the
 * gallery, not in Storage, not in ai_calls, and it is deleted from the phone
 * as soon as the text is confirmed or the pupil leaves.
 */
import { z } from 'zod';

import { extractJsonObject } from './aiSchemas.ts';
import { CHECK_TEXT_MAX } from './check.ts';

export const HANDWRITING_MODEL = 'claude-sonnet-5-5';

/** specs/ai-prompts.md, ai-read-handwriting, word for word (D-78). */
export const HANDWRITING_SYSTEM_PROMPT = [
  "You read a photo of a pupil's handwritten answer for ATLAS. Return JSON only.",
  'Copy the words exactly as written, including spelling mistakes. Do not correct, complete or improve anything.',
  'If part is unreadable, write [unclear] in its place.',
  'readable: false if you cannot read most of the writing, or the photo shows no handwriting.',
  'confidence: "low" if any word is a guess, otherwise "high".',
  'safeguarding: true only if the writing suggests the pupil may be in danger, being harmed, or in serious distress. Otherwise false.',
  'Return exactly: {"text": string, "readable": boolean, "confidence": "high"|"low", "safeguarding": boolean}',
].join('\n');

export const HANDWRITING_MAX_SIDE = 1280;
export const HANDWRITING_MAX_BYTES = 400_000;

/** Bytes held by a base64 string. */
export function base64Bytes(b64: string): number {
  if (b64.length === 0) return 0;
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** What the phone sends. Strict: no name, class or anything else about the pupil (rule 2). */
export const handwritingInputSchema = z.strictObject({
  pupil_id: z.uuid(),
  segment_code: z.string().regex(/^[0-9]{1,2}[A-Z]{1,2}$/),
  question_id: z.uuid(),
  field: z.enum(['answer', 'reason']),
  image_base64: z
    .string()
    .min(1)
    .regex(BASE64)
    .refine((s) => base64Bytes(s) <= HANDWRITING_MAX_BYTES, { message: 'the photo is over 400 KB' }),
  media_type: z.enum(['image/jpeg', 'image/png']),
});
export type HandwritingInput = z.infer<typeof handwritingInputSchema>;

/** The question and which box the writing is for. Nothing about the pupil. */
export function buildHandwritingUserMessage(question: string, field: 'answer' | 'reason'): string {
  return JSON.stringify({ question, writing_is: field === 'answer' ? 'the answer' : 'the reason for the answer' });
}

const outputSchema = z.object({
  text: z.string(),
  readable: z.boolean(),
  confidence: z.enum(['high', 'low']),
  safeguarding: z.boolean(),
});
export type HandwritingOutput = z.infer<typeof outputSchema>;

/** The model's answer, or null (runAiJob then retries once and falls back; rule 3). */
export function parseHandwritingOutput(text: string): HandwritingOutput | null {
  const parsed = outputSchema.safeParse(extractJsonObject(text));
  if (!parsed.success) return null;
  const words = parsed.data.text.trim().slice(0, CHECK_TEXT_MAX);
  return { ...parsed.data, text: words, readable: parsed.data.readable && words !== '' };
}

/** What ai-read-handwriting answers. Never the image, never a verdict on the pupil. */
export type HandwritingReply =
  | { ok: true; text: string; confidence: 'high' | 'low' }
  | { unreadable: true }
  | { safeguarding: true }
  | { fallback: true }
  | { error: 'bad_input' | 'forbidden' | 'server' };

export type ReadResult =
  | { kind: 'read'; text: string; lowConfidence: boolean }
  | { kind: 'unreadable' }
  | { kind: 'safeguarding' }
  | { kind: 'typeInstead' };

/** The phone's view of the reply. Anything unexpected: type instead, calmly (rule 5). */
export function interpretReadReply(status: number | null, body: unknown): ReadResult {
  if (status !== 200 || body === null || typeof body !== 'object') return { kind: 'typeInstead' };
  const b = body as Record<string, unknown>;
  if (b.safeguarding === true) return { kind: 'safeguarding' };
  if (b.unreadable === true) return { kind: 'unreadable' };
  if (b.ok === true && typeof b.text === 'string' && b.text.trim() !== '') {
    return { kind: 'read', text: b.text, lowConfidence: b.confidence === 'low' };
  }
  return { kind: 'typeInstead' };
}

/** "I read: <text>. Is that right?" with no doubled full stop. */
export function readBackLine(text: string): string {
  const t = text.trim();
  return /[.?!]$/.test(t) ? `I read: ${t} Is that right?` : `I read: ${t}. Is that right?`;
}

/** The photo option shows only on segment questions, online, with the admin switch on, never on tap-only parts. */
export function photoOptionShown(s: { online: boolean; switchOn: boolean; tapOnly: boolean; where: 'segment' | 'exam' | 'recheck' }): boolean {
  return s.where === 'segment' && s.online && s.switchOn && !s.tapOnly;
}

/** Size for the long side of 1280 px, keeping the shape. Never enlarges. */
export function fitLongSide(width: number, height: number): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= HANDWRITING_MAX_SIDE) return { width, height };
  const k = HANDWRITING_MAX_SIDE / long;
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

const QUALITIES = [0.8, 0.65, 0.5, 0.4, 0.3] as const;

/** The next JPEG quality to try while the photo is over 400 KB; null: give up and ask the pupil to type. */
export function nextQuality(current: number | null): number | null {
  if (current === null) return QUALITIES[0];
  const i = QUALITIES.indexOf(current as (typeof QUALITIES)[number]);
  return i >= 0 && i < QUALITIES.length - 1 ? (QUALITIES[i + 1] as number) : null;
}

/** Every image the camera or the resizer left in the app's cache folder (deleted at start-up and on leaving). */
export function cacheImagesToDelete(cacheRoot: string, files: readonly string[]): string[] {
  return files.filter(
    (f) => f.startsWith(cacheRoot) && /\/(ImagePicker|ImageManipulator)\//.test(f.slice(cacheRoot.length - 1)) && /\.(jpe?g|png|heic|webp)$/i.test(f),
  );
}
