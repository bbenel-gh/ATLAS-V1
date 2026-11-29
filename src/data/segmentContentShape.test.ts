import { LESSON_CONTENT_SELECT, toTopicContent } from './segmentContentShape';

const segment = (code: string, sort_order: number, extra: object = {}) => ({
  code,
  title: `Title ${code}`,
  sort_order,
  video_versions: [
    { label: 'b', misconception_tags: ['1A-M2'], interest_tags: ['farming'] },
    { label: 'a', misconception_tags: [], interest_tags: ['football'] },
  ],
  check_items: [
    { id: 'q3', try_number: 3, question: 'Q3', tap_options: ['x', 'y', 'z'], tap_correct: [false, false, true], reason_options: [] },
    {
      id: 'q1',
      try_number: 1,
      question: 'Q1',
      tap_options: ['x', 'y', 'z'],
      tap_correct: [true, false, false],
      reason_options: [{ text: 'sound', code: null }, { text: 'heavy', code: '1A-M1' }, { text: 'old' }],
    },
  ],
  worked_examples: { body: `Worked ${code}` },
  ...extra,
});

const row = {
  code: 'B7-MATERIALS',
  title: 'Diversity of Matter: Materials',
  subject: 'Integrated Science',
  class_level: 'Basic 7',
  content_version: 'v1',
  segments: [segment('1B', 2, { worked_examples: [{ body: 'From a list' }] }), segment('OV', 0, { worked_examples: null }), segment('1A', 1)],
};

describe('toTopicContent', () => {
  const t = toTopicContent(row);

  it('keeps the segments in lesson order, overview included', () => {
    expect(t.segmentCodes).toEqual(['OV', '1A', '1B']);
    expect(t).toMatchObject({ topicCode: 'B7-MATERIALS', classLevel: 'Basic 7', subject: 'Integrated Science', contentVersion: 'v1' });
  });

  it('sorts versions by label and check items by try', () => {
    const s = t.segments['1A'];
    expect(s?.versions.map((v) => v.label)).toEqual(['a', 'b']);
    expect(s?.versions[1]).toEqual({ label: 'b', misconceptionTags: ['1A-M2'], interestTags: ['farming'] });
    expect(s?.checkItems.map((i) => i.tryNumber)).toEqual([1, 3]);
  });

  it('turns a missing reason code into null', () => {
    expect(t.segments['1A']?.checkItems[0]?.reasonOptions).toEqual([
      { text: 'sound', code: null },
      { text: 'heavy', code: '1A-M1' },
      { text: 'old', code: null },
    ]);
  });

  it('reads the worked example as an object, a list or nothing', () => {
    expect(t.segments['1A']?.workedExample).toEqual({ text: 'Worked 1A', photoUrl: null });
    expect(t.segments['1B']?.workedExample).toEqual({ text: 'From a list', photoUrl: null });
    expect(t.segments.OV?.workedExample).toBeNull();
  });

  it('keeps a worked-example photo only when it is a web address (S23)', () => {
    const photo = (image_url: unknown) =>
      toTopicContent({ ...row, segments: [segment('1A', 1, { worked_examples: { body: 'W', image_url } })] }).segments['1A']
        ?.workedExample?.photoUrl;
    expect(photo('https://media.example/1A.jpg')).toBe('https://media.example/1A.jpg');
    expect(photo(' https://media.example/1A.jpg ')).toBe('https://media.example/1A.jpg');
    expect(photo(null)).toBeNull();
    expect(photo('')).toBeNull();
    expect(photo('file:///sdcard/x.jpg')).toBeNull();
  });

  it('reads the reference reasoning for each question, empty when missing (S23)', () => {
    const one = toTopicContent({
      ...row,
      segments: [
        segment('1A', 1, {
          check_items: [
            { id: 'q1', try_number: 1, question: 'Q1', tap_options: [], tap_correct: [], reason_options: [], reference_reasoning: 'Because.' },
            { id: 'q2', try_number: 2, question: 'Q2', tap_options: [], tap_correct: [], reason_options: [], reference_reasoning: null },
          ],
        }),
      ],
    });
    expect(one.segments['1A']?.checkItems.map((i) => i.referenceReasoning)).toEqual(['Because.', '']);
    expect(t.segments['1A']?.checkItems[0]?.referenceReasoning).toBe('');
  });

  it('reads tap-only per question; a copy from before S27 has none and is not tap-only (D-65)', () => {
    const one = toTopicContent({
      ...row,
      segments: [
        segment('1A', 1, {
          check_items: [
            { id: 'q1', try_number: 1, question: 'Q1', tap_options: [], tap_correct: [], reason_options: [], tap_only: true },
            { id: 'q2', try_number: 2, question: 'Q2', tap_options: [], tap_correct: [], reason_options: [], tap_only: false },
          ],
        }),
      ],
    });
    expect(one.segments['1A']?.checkItems.map((i) => i.tapOnly)).toEqual([true, false]);
    expect(t.segments['1A']?.checkItems.map((i) => i.tapOnly)).toEqual([false, false]);
    expect(LESSON_CONTENT_SELECT).toContain('tap_only');
  });

  it('keeps one correct-tap flag per tap option, in order (D-56)', () => {
    expect(t.segments['1A']?.checkItems.map((i) => i.tapCorrect)).toEqual([
      [true, false, false],
      [false, false, true],
    ]);
  });

  it('holds no accepted answers, even if the server sent them', () => {
    const withAnswers = {
      ...row,
      segments: [segment('1A', 1, { check_items: [{ ...segment('1A', 1).check_items[1], accepted_answers: ['iron'] }] })],
    };
    expect(JSON.stringify(toTopicContent(withAnswers))).not.toContain('iron');
  });

  it('refuses a row of the wrong shape', () => {
    expect(() => toTopicContent({ code: 'B7' })).toThrow();
  });
});
