import draft from '../../content/materials.json';

import {
  contentSchema,
  formatContentIssues,
  segmentCodeFor,
  validateContent,
  type Content,
  type ContentSegment,
} from './contentSchema';

/** A fresh copy of the draft file, safe to change in one test. */
const valid = (): Content => structuredClone(draft) as Content;

/** Paths of every error, written the way the checker prints them. */
function errorPaths(data: unknown): string[] {
  const result = validateContent(data);
  return result.ok ? [] : result.errors.map((e) => e.path);
}

function errorFor(data: unknown, path: string): string | undefined {
  const result = validateContent(data);
  return result.ok ? undefined : result.errors.find((e) => e.path === path)?.message;
}

/** A copy of a segment under a new code, with its misconception codes renamed to match. */
function renameSegment(s: ContentSegment, code: string): ContentSegment {
  const copy = structuredClone(s);
  const fix = (m: string) => m.replace(/^[0-9A-Z]+-/, `${code}-`);
  copy.code = code;
  copy.misconceptions.forEach((m) => { m.code = fix(m.code); });
  copy.versions.forEach((v) => { v.misconceptionTags = v.misconceptionTags.map(fix); });
  copy.checkQuestions.forEach((q) => q.reasonOptions.forEach((o) => {
    if (o.misconceptionCode) o.misconceptionCode = fix(o.misconceptionCode);
  }));
  return copy;
}

/** S33 (D-71): moves a re-check item to another part, with its reason codes renamed to match. */
function moveRecheck(r: Content['recheck'][number], code: string) {
  r.segmentCode = code;
  r.reasonOptions.forEach((o) => {
    if (o.misconceptionCode) o.misconceptionCode = o.misconceptionCode.replace(/^[0-9A-Z]+-/, `${code}-`);
  });
}

/** S31 (D-69): every exam question's part, changed the way the test changes the segments. */
function mapExamCodes(c: Content, f: (code: string) => string) {
  for (const paper of [c.exam.paperA, c.exam.paperB]) {
    paper.objective.forEach((i) => { i.segmentCode = f(i.segmentCode); });
    paper.theory.forEach((i) => { i.segmentCode = f(i.segmentCode); });
  }
}

/** The draft with n segments, all copies of 1A, coded 1A, 1B, and so on. */
function withSegments(n: number): Content {
  const c = valid();
  c.segments = Array.from({ length: n }, (_, i) => renameSegment(c.segments[0]!, segmentCodeFor('1', i)));
  c.recheck.forEach((r) => moveRecheck(r, '1A'));
  mapExamCodes(c, () => '1A');
  return c;
}

const seg = (c: Content, code: string) => {
  const s = c.segments.find((x) => x.code === code);
  if (!s) throw new Error(`no segment ${code}`);
  return s;
};

describe('the draft content file', () => {
  it('passes the schema', () => {
    const result = validateContent(draft);
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it('marks every piece of text as DRAFT', () => {
    const texts: string[] = [];
    const walk = (v: unknown, key: string) => {
      if (typeof v === 'string') {
        const notText = /url/i.test(key) || ['id', 'code', 'label', 'subject', 'level', 'boardColour', 'title', 'exampleWorld'].includes(key)
          || key === 'interestTags' || key === 'misconceptionTags' || key === 'prerequisites' || key === 'misconceptionCode' || key === 'segmentCode';
        if (!notText) texts.push(v);
      } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
      else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, k));
    };
    walk(draft, '');
    expect(texts.length).toBeGreaterThan(100);
    expect(texts.filter((t) => !t.startsWith('DRAFT:'))).toEqual([]);
  });

  it('uses the real segment titles from specs/prd.md section 7.1', () => {
    const c = valid();
    expect(c.segments.map((s) => [s.code, s.title])).toEqual([
      ['1A', 'What a material is'],
      ['1B', 'Properties of materials'],
      ['1C', 'Natural and man-made materials'],
      ['1D', 'Choosing a material for a use'],
      ['1E', 'Caring for and reusing materials'],
    ]);
  });

  it('holds the V1 totals in specs/prd.md section 7.2', () => {
    const c = valid();
    const videos = 1 + c.segments.reduce((n, s) => n + s.versions.length, 0);
    expect(videos).toBe(11);
    expect(c.segments.reduce((n, s) => n + s.checkQuestions.length, 0)).toBe(15);
    expect(c.exam.paperA.objective.length + c.exam.paperB.objective.length).toBe(20);
    expect(c.exam.paperA.theory.length + c.exam.paperB.theory.length).toBe(6);
    expect(c.recheck.length).toBe(3);
  });
});

describe('cross-field rules', () => {
  it('refuses a misconceptionTag that is not in the segment list, and names the path', () => {
    const c = valid();
    seg(c, '1B').versions[0]!.misconceptionTags = ['1B-M9'];
    expect(errorPaths(c)).toEqual(['segments[1].versions[0].misconceptionTags[0]']);
    expect(errorFor(c, 'segments[1].versions[0].misconceptionTags[0]')).toMatch(/1B-M9.*not in the misconception list of segment 1B/);
  });

  it('refuses a misconceptionTag from another segment', () => {
    const c = valid();
    seg(c, '1B').versions[0]!.misconceptionTags = ['1A-M1'];
    expect(errorPaths(c)).toEqual(['segments[1].versions[0].misconceptionTags[0]']);
  });

  it('refuses an overview misconceptionTag that no segment lists', () => {
    const c = valid();
    c.topic.overview.misconceptionTags = ['1C-M9'];
    expect(errorPaths(c)).toEqual(['topic.overview.misconceptionTags[0]']);
  });

  it('refuses a reason option code that is not in the segment list', () => {
    const c = valid();
    const option = seg(c, '1C').checkQuestions[2]!.reasonOptions.find((o) => !o.sound)!;
    option.misconceptionCode = '1C-M7';
    const index = seg(c, '1C').checkQuestions[2]!.reasonOptions.indexOf(option);
    expect(errorPaths(c)).toEqual([`segments[2].checkQuestions[2].reasonOptions[${index}].misconceptionCode`]);
  });

  it('refuses a misconception code that does not start with its segment code', () => {
    const c = valid();
    seg(c, '1D').misconceptions.push({ code: '1A-M5', text: 'DRAFT: wrong segment' });
    expect(errorPaths(c)).toContain('segments[3].misconceptions[2].code');
  });

  it('refuses the same misconception code twice in a segment', () => {
    const c = valid();
    const s = seg(c, '1D');
    s.misconceptions.push({ code: s.misconceptions[0]!.code, text: 'DRAFT: copy' });
    expect(errorPaths(c)).toContain('segments[3].misconceptions[2].code');
  });

  it('refuses a worked example of 120 words and accepts 119', () => {
    const c = valid();
    seg(c, '1A').workedExample.text = `DRAFT: ${Array.from({ length: 119 }, () => 'word').join(' ')}`;
    expect(errorPaths(c)).toEqual(['segments[0].workedExample.text']);
    seg(c, '1A').workedExample.text = `DRAFT: ${Array.from({ length: 118 }, () => 'word').join(' ')}`;
    expect(errorPaths(c)).toEqual([]);
  });

  it('refuses an exclamation mark in any text, wherever it is', () => {
    const c = valid();
    c.exam.paperB.theory[1]!.schemePoints[0]!.point = 'DRAFT: great point!';
    seg(c, '1E').misconceptions[0]!.text = 'DRAFT: oh!';
    expect(errorPaths(c).sort()).toEqual(['exam.paperB.theory[1].schemePoints[0].point', 'segments[4].misconceptions[0].text']);
  });

  it('refuses an em dash in any text', () => {
    const c = valid();
    const emDash = String.fromCharCode(0x2014);
    c.topic.title = `Materials ${emDash} draft`;
    c.recheck[0]!.question = `DRAFT: a ${emDash} b`;
    expect(errorPaths(c).sort()).toEqual(['recheck[0].question', 'topic.title']);
  });

  it('refuses an interest tag outside the allowed list', () => {
    const c = valid();
    seg(c, '1A').versions[1]!.interestTags = ['football', 'dancing' as 'music'];
    expect(errorPaths(c)).toEqual(['segments[0].versions[1].interestTags[1]']);
  });

  it('accepts "phones and computers" as one interest tag', () => {
    const c = valid();
    seg(c, '1A').versions[1]!.interestTags = ['phones and computers'];
    expect(errorPaths(c)).toEqual([]);
  });

  it('needs exactly one sound reason option', () => {
    const c = valid();
    for (const o of seg(c, '1B').checkQuestions[0]!.reasonOptions) o.sound = false;
    expect(errorPaths(c)).toContain('segments[1].checkQuestions[0].reasonOptions');
  });

  it('needs a misconception code on each unsound reason, and none on the sound one', () => {
    const c = valid();
    const options = seg(c, '1B').checkQuestions[1]!.reasonOptions;
    const sound = options.findIndex((o) => o.sound);
    const unsound = options.findIndex((o) => !o.sound);
    options[sound]!.misconceptionCode = '1B-M1';
    delete options[unsound]!.misconceptionCode;
    expect(errorPaths(c).sort()).toEqual([
      `segments[1].checkQuestions[1].reasonOptions[${sound}].misconceptionCode`,
      `segments[1].checkQuestions[1].reasonOptions[${unsound}].misconceptionCode`,
    ].sort());
  });

  it('needs exactly one tap option to be an accepted answer', () => {
    const c = valid();
    const q = seg(c, '1C').checkQuestions[0]!;
    q.tapOptions = ['DRAFT: one', 'DRAFT: two', 'DRAFT: three'];
    expect(errorPaths(c)).toEqual(['segments[2].checkQuestions[0].tapOptions']);
    q.tapOptions = [q.acceptedAnswers[0]!, q.acceptedAnswers[0]!.toUpperCase(), 'DRAFT: three'];
    expect(errorPaths(c)).toContain('segments[2].checkQuestions[0].tapOptions');
  });

  it('needs versions labelled a, b and so on, with no gaps or repeats', () => {
    const c = valid();
    seg(c, '1D').versions[1]!.label = 'a';
    expect(errorPaths(c)).toEqual(['segments[3].versions[1].label']);
  });

  it('needs the segments in order', () => {
    const c = valid();
    [c.segments[0], c.segments[1]] = [c.segments[1]!, c.segments[0]!];
    expect(errorPaths(c)).toEqual(expect.arrayContaining(['segments[0].code', 'segments[1].code']));
  });

  it('refuses a gap in the segment codes', () => {
    const c = withSegments(3);
    c.segments[2] = renameSegment(c.segments[2]!, '1D');
    expect(errorPaths(c)).toEqual(['segments[2].code']);
  });

  it('S31: needs every exam question to name a real segment', () => {
    const c = valid();
    c.exam.paperA.objective[4]!.segmentCode = '1F';
    c.exam.paperB.theory[1]!.segmentCode = '1Z';
    expect(errorPaths(c)).toEqual(['exam.paperA.objective[4].segmentCode', 'exam.paperB.theory[1].segmentCode']);
  });

  it('S31: a theory question needs a good answer for the results screen', () => {
    const c = valid();
    (c.exam.paperA.theory[0] as { suggestedAnswer?: string }).suggestedAnswer = undefined;
    expect(errorPaths(c)).toContain('exam.paperA.theory[0].suggestedAnswer');
  });

  it('needs every re-check item to name a real segment', () => {
    const c = valid();
    c.recheck[2]!.segmentCode = '1F';
    expect(errorPaths(c)).toEqual(['recheck[2].segmentCode']);
  });

  it('needs the scheme points of a theory item to cover its marks', () => {
    const c = valid();
    const item = c.exam.paperA.theory[0]!;
    item.marks = item.schemePoints.reduce((n, p) => n + p.marks, 0) + 1;
    expect(errorPaths(c)).toEqual(['exam.paperA.theory[0].schemePoints']);
  });

  it('needs exactly one accepted answer among the tap options of a re-check item', () => {
    const c = valid();
    c.recheck[1]!.tapOptions = ['DRAFT: one', 'DRAFT: two', 'DRAFT: three'];
    expect(errorPaths(c)).toEqual(['recheck[1].tapOptions']);
  });

  it('S33: a re-check item needs three reasons, exactly one sound, and the sound reasoning', () => {
    const c = valid();
    expect(c.recheck.every((r) => r.reasonOptions.length === 3 && r.referenceReasoning.length > 0)).toBe(true);
    c.recheck[0]!.reasonOptions.forEach((o) => { o.sound = false; });
    expect(errorPaths(c)).toContain('recheck[0].reasonOptions');
    const d = valid();
    (d.recheck[1] as { referenceReasoning?: string }).referenceReasoning = undefined;
    expect(errorPaths(d)).toContain('recheck[1].referenceReasoning');
    const e = valid();
    e.recheck[2]!.reasonOptions.pop();
    expect(errorPaths(e)).toContain('recheck[2].reasonOptions');
  });

  it("S33: a re-check reason's misconception code belongs to the item's segment", () => {
    const c = valid();
    const unsound = c.recheck[0]!.reasonOptions.findIndex((o) => !o.sound);
    c.recheck[0]!.reasonOptions[unsound]!.misconceptionCode = '1E-M1';
    expect(errorPaths(c)).toEqual([`recheck[0].reasonOptions[${unsound}].misconceptionCode`]);
    const sound = c.recheck[1]!.reasonOptions.findIndex((o) => o.sound);
    const d = valid();
    d.recheck[1]!.reasonOptions[sound]!.misconceptionCode = `${d.recheck[1]!.segmentCode}-M1`;
    expect(errorPaths(d)).toEqual([`recheck[1].reasonOptions[${sound}].misconceptionCode`]);
  });

  it('refuses a prerequisite that is the topic itself', () => {
    const c = valid();
    c.topic.prerequisites = [c.topic.id];
    expect(errorPaths(c)).toEqual(['topic.prerequisites[0]']);
  });
});

describe('number of segments', () => {
  it.each([1, 4, 5, 10, 26])('accepts a topic with %i segments', (n) => {
    expect(errorPaths(withSegments(n))).toEqual([]);
  });

  it('carries on past Z: the 27th and 28th segments are 1AA and 1AB', () => {
    const c = withSegments(28);
    expect(c.segments.slice(24).map((s) => s.code)).toEqual(['1Y', '1Z', '1AA', '1AB']);
    expect(errorPaths(c)).toEqual([]);
  });

  it('refuses a topic with no segments', () => {
    const c = valid();
    c.segments = [];
    c.recheck = [];
    expect(errorPaths(c)).toContain('segments');
  });

  it('accepts another topic number, like 2A, 2B', () => {
    const c = valid();
    c.segments = c.segments.map((s, i) => renameSegment(s, `2${String.fromCharCode(65 + i)}`));
    c.recheck.forEach((r) => moveRecheck(r, `2${r.segmentCode.slice(1)}`));
    mapExamCodes(c, (code) => `2${code.slice(1)}`);
    expect(errorPaths(c)).toEqual([]);
  });

  it('refuses segments that mix topic numbers', () => {
    const c = valid();
    c.segments[1] = renameSegment(c.segments[1]!, '2B');
    c.recheck = c.recheck.filter((r) => r.segmentCode !== '1B');
    c.recheck.push(structuredClone(c.recheck[0]!));
    mapExamCodes(c, (code) => (code === '1B' ? '1A' : code));
    expect(errorPaths(c)).toEqual(['segments[1].code']);
  });

  it('matches segment codes in code order, not text order, for codes after Z', () => {
    expect(segmentCodeFor('1', 0)).toBe('1A');
    expect(segmentCodeFor('1', 25)).toBe('1Z');
    expect(segmentCodeFor('1', 26)).toBe('1AA');
    expect(segmentCodeFor('12', 701)).toBe('12ZZ');
  });
});

describe('shape rules', () => {
  it.each([
    ['a video over 180 seconds', (c: Content) => { seg(c, '1A').versions[0]!.durationSeconds = 181; }, 'segments[0].versions[0].durationSeconds'],
    ['a board colour that is not hex', (c: Content) => { seg(c, '1A').versions[0]!.boardColour = 'cream'; }, 'segments[0].versions[0].boardColour'],
    ['a video URL that is not https', (c: Content) => { seg(c, '1A').versions[0]!.url360 = 'http://media.example/x'; }, 'segments[0].versions[0].url360'],
    ['2 tap options', (c: Content) => { seg(c, '1A').checkQuestions[0]!.tapOptions.pop(); }, 'segments[0].checkQuestions[0].tapOptions'],
    ['2 check questions', (c: Content) => { seg(c, '1A').checkQuestions.pop(); }, 'segments[0].checkQuestions'],
    ['1 video version', (c: Content) => { seg(c, '1A').versions.pop(); }, 'segments[0].versions'],
    ['9 objective items', (c: Content) => { c.exam.paperA.objective.pop(); }, 'exam.paperA.objective'],
    ['3 options on an objective item', (c: Content) => { c.exam.paperA.objective[0]!.options.pop(); }, 'exam.paperA.objective[0].options'],
    ['a correctIndex of 4', (c: Content) => { c.exam.paperB.objective[3]!.correctIndex = 4; }, 'exam.paperB.objective[3].correctIndex'],
    ['4 theory items', (c: Content) => { c.exam.paperB.theory.push(structuredClone(c.exam.paperB.theory[0]!)); }, 'exam.paperB.theory'],
    ['2 re-check items', (c: Content) => { c.recheck.pop(); }, 'recheck'],
    ['an unknown field (a typo)', (c: Content) => { (seg(c, '1A') as Record<string, unknown>).titel = 'x'; }, 'segments[0]'],
  ])('refuses %s', (_label, change, path) => {
    const c = valid();
    change(c);
    expect(errorPaths(c)).toContain(path);
  });
});

describe('tapOnly (S27, D-65)', () => {
  it('is optional: the draft has none and passes', () => {
    expect(contentSchema.safeParse(valid()).success).toBe(true);
  });

  it('accepts true or false on a check question', () => {
    const c = valid();
    (seg(c, '1B').checkQuestions[0] as Record<string, unknown>).tapOnly = true;
    (seg(c, '1B').checkQuestions[1] as Record<string, unknown>).tapOnly = false;
    expect(errorPaths(c)).toEqual([]);
  });

  it('refuses anything that is not true or false', () => {
    const c = valid();
    (seg(c, '1B').checkQuestions[0] as Record<string, unknown>).tapOnly = 'yes';
    expect(errorPaths(c)).toContain('segments[1].checkQuestions[0].tapOnly');
  });
});

describe('formatContentIssues', () => {
  it('writes each error as a JSON path and a plain-English sentence', () => {
    const c = valid();
    seg(c, '1A').versions[0]!.durationSeconds = 200;
    seg(c, '1A').checkQuestions[0]!.tapOptions.pop();
    delete (seg(c, '1B') as Partial<Content['segments'][number]>).objective;
    const result = contentSchema.safeParse(c);
    expect(result.success).toBe(false);
    if (result.success) return;
    const errors = formatContentIssues(result.error.issues, c);
    expect(errors).toEqual(expect.arrayContaining([
      { path: 'segments[0].versions[0].durationSeconds', message: 'must be 180 or less (it is 200)' },
      { path: 'segments[0].checkQuestions[0].tapOptions', message: 'must have exactly 3 items (it has 2)' },
      { path: 'segments[1].objective', message: 'is missing. It must be text' },
    ]));
  });
});

describe('video qualities (D-46)', () => {
  it('accepts a version with only 360p and 480p', () => {
    expect(validateContent(valid()).ok).toBe(true);
  });

  it('accepts optional 720p and 1080p links', () => {
    const data = valid();
    data.topic.overview.url720 = 'https://media.test/mat-OV-a-720.mp4';
    data.topic.overview.url1080 = 'https://media.test/mat-OV-a-1080.mp4';
    expect(validateContent(data).ok).toBe(true);
  });

  it('refuses a 720p link that is not https, and names the path', () => {
    const data = valid();
    data.topic.overview.url720 = 'http://media.test/mat-OV-a-720.mp4';
    expect(errorPaths(data)).toContain('topic.overview.url720');
  });
});
