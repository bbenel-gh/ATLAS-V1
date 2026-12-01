/**
 * Photo of handwriting (runbook S40; specs/B12.md; specs/ai-prompts.md
 * ai-read-handwriting as amended for D-78; CLAUDE.md rules 2, 3, 9, 13, 14).
 * Written before src/domain/handwriting.ts.
 */
import {
  cacheImagesToDelete,
  fitLongSide,
  HANDWRITING_MAX_BYTES,
  HANDWRITING_MAX_SIDE,
  HANDWRITING_MODEL,
  HANDWRITING_SYSTEM_PROMPT,
  base64Bytes,
  buildHandwritingUserMessage,
  handwritingInputSchema,
  interpretReadReply,
  nextQuality,
  parseHandwritingOutput,
  photoOptionShown,
  readBackLine,
} from './handwriting';

const IMAGE = 'iVBORw0KGgo'.padEnd(4000, 'A');
const input = {
  pupil_id: '11111111-1111-4111-8111-111111111111',
  segment_code: '1B',
  question_id: '22222222-2222-4222-8222-222222222222',
  field: 'answer' as const,
  image_base64: IMAGE,
  media_type: 'image/jpeg' as const,
};

describe('the model and the prompt', () => {
  it('is claude-sonnet-5-5', () => {
    expect(HANDWRITING_MODEL).toBe('claude-sonnet-5-5');
  });

  it('is the amended prompt in specs/ai-prompts.md, word for word', () => {
    expect(HANDWRITING_SYSTEM_PROMPT).toBe(
      [
        "You read a photo of a pupil's handwritten answer for ATLAS. Return JSON only.",
        'Copy the words exactly as written, including spelling mistakes. Do not correct, complete or improve anything.',
        'If part is unreadable, write [unclear] in its place.',
        'readable: false if you cannot read most of the writing, or the photo shows no handwriting.',
        'confidence: "low" if any word is a guess, otherwise "high".',
        'safeguarding: true only if the writing suggests the pupil may be in danger, being harmed, or in serious distress. Otherwise false.',
        'Return exactly: {"text": string, "readable": boolean, "confidence": "high"|"low", "safeguarding": boolean}',
      ].join('\n'),
    );
  });
});

describe('handwritingInputSchema', () => {
  it('takes the image, the question and the pupil id', () => {
    expect(handwritingInputSchema.safeParse(input).success).toBe(true);
    expect(handwritingInputSchema.safeParse({ ...input, field: 'reason' }).success).toBe(true);
  });

  it('refuses a name or anything else about the pupil (rule 2)', () => {
    expect(handwritingInputSchema.safeParse({ ...input, pupil_name: 'Ama' }).success).toBe(false);
    expect(handwritingInputSchema.safeParse({ ...input, class_name: '7A' }).success).toBe(false);
  });

  it('refuses an image over 400 KB, an empty image, or another type', () => {
    expect(handwritingInputSchema.safeParse({ ...input, image_base64: 'A'.repeat(Math.ceil((HANDWRITING_MAX_BYTES + 3) / 3) * 4) }).success).toBe(false);
    expect(handwritingInputSchema.safeParse({ ...input, image_base64: '' }).success).toBe(false);
    expect(handwritingInputSchema.safeParse({ ...input, media_type: 'image/gif' }).success).toBe(false);
    expect(handwritingInputSchema.safeParse({ ...input, image_base64: 'not base64 !' }).success).toBe(false);
  });

  it('only answers and reasons', () => {
    expect(handwritingInputSchema.safeParse({ ...input, field: 'exam' }).success).toBe(false);
  });
});

describe('buildHandwritingUserMessage', () => {
  it('the question and which box, nothing about the pupil', () => {
    expect(JSON.parse(buildHandwritingUserMessage('Why does a metal spoon get hot?', 'reason'))).toEqual({
      question: 'Why does a metal spoon get hot?',
      writing_is: 'the reason for the answer',
    });
    expect(JSON.parse(buildHandwritingUserMessage('Q', 'answer')).writing_is).toBe('the answer');
  });
});

describe('parseHandwritingOutput', () => {
  const ok = { text: 'Metal conducts heat', readable: true, confidence: 'high', safeguarding: false };

  it('reads a good output, trimming the text', () => {
    expect(parseHandwritingOutput(JSON.stringify({ ...ok, text: '  Metal conducts heat \n' }))).toEqual(ok);
  });

  it('refuses a wrong shape (rule 3: the caller retries once, then falls back)', () => {
    expect(() => parseHandwritingOutput('{"text":"x"}')).toThrow();
    expect(() => parseHandwritingOutput(JSON.stringify({ ...ok, confidence: 'medium' }))).toThrow();
    expect(() => parseHandwritingOutput('not json')).toThrow();
  });

  it('cuts very long text to 600 characters, the check limit', () => {
    expect(parseHandwritingOutput(JSON.stringify({ ...ok, text: 'a'.repeat(900) })).text).toHaveLength(600);
  });

  it('a readable output with no words counts as unreadable', () => {
    expect(parseHandwritingOutput(JSON.stringify({ ...ok, text: '   ' })).readable).toBe(false);
  });
});

describe('interpretReadReply (phone)', () => {
  it('text to confirm', () => {
    expect(interpretReadReply(200, { ok: true, text: 'Metal', confidence: 'low' })).toEqual({ kind: 'read', text: 'Metal', lowConfidence: true });
  });

  it('unreadable: type instead', () => {
    expect(interpretReadReply(200, { unreadable: true })).toEqual({ kind: 'unreadable' });
  });

  it('safeguarding: a neutral message, no text shown (rule 14)', () => {
    expect(interpretReadReply(200, { safeguarding: true })).toEqual({ kind: 'safeguarding' });
  });

  it('a fallback, a cap, a refusal, a server error or no answer: type instead, calmly', () => {
    expect(interpretReadReply(200, { fallback: true })).toEqual({ kind: 'typeInstead' });
    expect(interpretReadReply(403, { error: 'forbidden' })).toEqual({ kind: 'typeInstead' });
    expect(interpretReadReply(500, null)).toEqual({ kind: 'typeInstead' });
    expect(interpretReadReply(null, null)).toEqual({ kind: 'typeInstead' });
    expect(interpretReadReply(200, { ok: true, text: '' })).toEqual({ kind: 'typeInstead' });
  });
});

describe('readBackLine', () => {
  it('"I read: <text>. Is that right?"', () => {
    expect(readBackLine('metal conducts heat')).toBe('I read: metal conducts heat. Is that right?');
  });

  it('no doubled full stop', () => {
    expect(readBackLine('Metal conducts heat. ')).toBe('I read: Metal conducts heat. Is that right?');
    expect(readBackLine('Is it metal?')).toBe('I read: Is it metal? Is that right?');
  });
});

describe('photoOptionShown', () => {
  const base = { online: true, switchOn: true, tapOnly: false, where: 'segment' as const };

  it('on segment answers and reasons, online, with the admin switch on', () => {
    expect(photoOptionShown(base)).toBe(true);
  });

  it('never in the exam or the re-check, never offline, never with the switch off, never on tap-only parts', () => {
    expect(photoOptionShown({ ...base, where: 'exam' })).toBe(false);
    expect(photoOptionShown({ ...base, where: 'recheck' })).toBe(false);
    expect(photoOptionShown({ ...base, online: false })).toBe(false);
    expect(photoOptionShown({ ...base, switchOn: false })).toBe(false);
    expect(photoOptionShown({ ...base, tapOnly: true })).toBe(false);
  });
});

describe('image size', () => {
  it('fits the long side into 1280 px, keeping the shape, never enlarging', () => {
    expect(HANDWRITING_MAX_SIDE).toBe(1280);
    expect(fitLongSide(4000, 3000)).toEqual({ width: 1280, height: 960 });
    expect(fitLongSide(3000, 4000)).toEqual({ width: 960, height: 1280 });
    expect(fitLongSide(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('lowers the quality step by step, and says when to stop', () => {
    expect(nextQuality(null)).toBe(0.8);
    expect(nextQuality(0.8)).toBe(0.65);
    expect(nextQuality(0.65)).toBe(0.5);
    expect(nextQuality(0.5)).toBe(0.4);
    expect(nextQuality(0.4)).toBe(0.3);
    expect(nextQuality(0.3)).toBeNull();
  });

  it('counts the bytes in base64', () => {
    expect(HANDWRITING_MAX_BYTES).toBe(400_000);
    expect(base64Bytes('QUJD')).toBe(3);
    expect(base64Bytes('QUI=')).toBe(2);
    expect(base64Bytes('QQ==')).toBe(1);
    expect(base64Bytes('')).toBe(0);
  });
});

describe('cacheImagesToDelete', () => {
  it('every image the camera or the resizer left in the app cache, nothing else', () => {
    const cache = 'file:///data/user/0/app/cache/';
    expect(
      cacheImagesToDelete(cache, [
        `${cache}ImagePicker/a.jpg`,
        `${cache}ImageManipulator/b.jpeg`,
        `${cache}ImagePicker/c.png`,
        `${cache}media/OV-a-360.mp4`,
        `${cache}notes.json`,
        'file:///data/user/0/app/files/media/x.jpg',
      ]),
    ).toEqual([`${cache}ImagePicker/a.jpg`, `${cache}ImageManipulator/b.jpeg`, `${cache}ImagePicker/c.png`]);
  });
});
