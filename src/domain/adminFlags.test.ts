/**
 * The admin flags page rules (runbook S35; specs/prd.md section 9 items 1 to 3,
 * FR-22, FR-25, FR-26, FR-30; D-73). Written before adminFlags.ts.
 */
import {
  arrangeFlags,
  decisionsFor,
  disagreementCount,
  flagStatus,
  sectionOf,
  theoryTotal,
  unhandledSafeguarding,
  validateDecision,
  type FlagRow,
} from './adminFlags';

const base: FlagRow = {
  id: 'f',
  kind: 'stalled',
  exam_answer_id: null,
  created_at: '2026-12-02T09:00:00Z',
  cleared_at: null,
  decided_at: null,
  admin_action: null,
  class_id: 'c7a',
  segment_code: '1A',
};
const flag = (over: Partial<FlagRow>): FlagRow => ({ ...base, ...over });

describe('sectionOf', () => {
  it('puts each flag in its own section; a borderline exam answer is a theory mark', () => {
    expect(sectionOf(flag({ kind: 'safeguarding' }))).toBe('safeguarding');
    expect(sectionOf(flag({ kind: 'safeguarding', exam_answer_id: 'x' }))).toBe('safeguarding');
    expect(sectionOf(flag({ kind: 'stalled' }))).toBe('stalled');
    expect(sectionOf(flag({ kind: 'borderline' }))).toBe('borderlineCheck');
    expect(sectionOf(flag({ kind: 'borderline', exam_answer_id: 'x' }))).toBe('borderlineTheory');
  });
});

describe('flagStatus', () => {
  it('a safeguarding flag stays open until it is marked as handled', () => {
    expect(flagStatus(flag({ kind: 'safeguarding' }))).toEqual({ done: false, label: 'Not handled yet' });
    expect(flagStatus(flag({ kind: 'safeguarding', admin_action: 'handled', decided_at: '2026-12-02T10:00:00Z' }))).toEqual({
      done: true,
      label: 'Handled 2026-12-02',
    });
  });

  it('a stalled flag shows the decision, and "Cleared by pupil" with the date once the pupil completes the segment', () => {
    expect(flagStatus(flag({}))).toEqual({ done: false, label: 'Waiting for a decision' });
    expect(flagStatus(flag({ admin_action: 'content_fix', decided_at: '2026-12-02T10:00:00Z' }))).toEqual({
      done: true,
      label: 'Content fix needed',
    });
    expect(flagStatus(flag({ admin_action: 'human_help', decided_at: '2026-12-02T10:00:00Z' }))).toEqual({
      done: true,
      label: 'Human help suggested',
    });
    expect(flagStatus(flag({ cleared_at: '2026-12-04T08:00:00Z' }))).toEqual({ done: true, label: 'Cleared by pupil 2026-12-04' });
    expect(flagStatus(flag({ admin_action: 'human_help', cleared_at: '2026-12-04T08:00:00Z' }))).toEqual({
      done: true,
      label: 'Cleared by pupil 2026-12-04',
    });
  });

  it('a borderline check shows the agreement', () => {
    expect(flagStatus(flag({ kind: 'borderline' }))).toEqual({ done: false, label: 'Waiting for review' });
    expect(flagStatus(flag({ kind: 'borderline', admin_action: 'agree' }))).toEqual({ done: true, label: 'Agreed' });
    expect(flagStatus(flag({ kind: 'borderline', admin_action: 'disagree' }))).toEqual({ done: true, label: 'Disagreed' });
  });

  it('a borderline theory mark is done once approved', () => {
    expect(flagStatus(flag({ kind: 'borderline', exam_answer_id: 'x' }))).toEqual({ done: false, label: 'Waiting for approval' });
    expect(flagStatus(flag({ kind: 'borderline', exam_answer_id: 'x', cleared_at: '2026-12-03T12:00:00Z' }))).toEqual({
      done: true,
      label: 'Approved 2026-12-03',
    });
  });
});

describe('arrangeFlags', () => {
  const flags: FlagRow[] = [
    flag({ id: 's-old', kind: 'safeguarding', created_at: '2026-12-01T09:00:00Z' }),
    flag({ id: 'st-old', created_at: '2026-12-01T10:00:00Z' }),
    flag({ id: 'st-new', created_at: '2026-12-02T10:00:00Z', class_id: 'c7b', segment_code: '1B' }),
    flag({ id: 'b', kind: 'borderline', created_at: '2026-12-02T11:00:00Z' }),
    flag({ id: 't', kind: 'borderline', exam_answer_id: 'x', created_at: '2026-12-02T12:00:00Z', segment_code: null }),
    flag({ id: 's-new', kind: 'safeguarding', created_at: '2026-12-02T13:00:00Z', admin_action: 'handled', decided_at: '2026-12-02T14:00:00Z' }),
  ];
  const ids = (rows: FlagRow[]) => rows.map((f) => f.id);

  it('sorts every section newest first', () => {
    const a = arrangeFlags(flags, { kind: 'all', classId: null, segmentCode: null, state: 'all' });
    expect(ids(a.safeguarding)).toEqual(['s-new', 's-old']);
    expect(ids(a.stalled)).toEqual(['st-new', 'st-old']);
    expect(ids(a.borderlineCheck)).toEqual(['b']);
    expect(ids(a.borderlineTheory)).toEqual(['t']);
  });

  it('keeps safeguarding on top whatever kind is chosen', () => {
    const a = arrangeFlags(flags, { kind: 'stalled', classId: null, segmentCode: null, state: 'all' });
    expect(ids(a.safeguarding)).toEqual(['s-new', 's-old']);
    expect(ids(a.stalled)).toEqual(['st-new', 'st-old']);
    expect(a.borderlineCheck).toEqual([]);
    expect(a.borderlineTheory).toEqual([]);
  });

  it('filters by class, segment and open or done', () => {
    expect(ids(arrangeFlags(flags, { kind: 'all', classId: 'c7b', segmentCode: null, state: 'all' }).stalled)).toEqual(['st-new']);
    expect(ids(arrangeFlags(flags, { kind: 'all', classId: null, segmentCode: '1B', state: 'all' }).stalled)).toEqual(['st-new']);
    const open = arrangeFlags(flags, { kind: 'all', classId: null, segmentCode: null, state: 'open' });
    expect(ids(open.safeguarding)).toEqual(['s-old']);
    const done = arrangeFlags(flags, { kind: 'all', classId: null, segmentCode: null, state: 'done' });
    expect(ids(done.safeguarding)).toEqual(['s-new']);
  });

  it('a segment filter leaves out theory marks, which belong to no segment', () => {
    expect(arrangeFlags(flags, { kind: 'all', classId: null, segmentCode: '1A', state: 'all' }).borderlineTheory).toEqual([]);
  });
});

describe('unhandledSafeguarding', () => {
  it('counts safeguarding flags not yet handled, for the menu', () => {
    expect(
      unhandledSafeguarding([
        flag({ kind: 'safeguarding' }),
        flag({ kind: 'safeguarding', admin_action: 'handled' }),
        flag({ kind: 'stalled' }),
        flag({ kind: 'safeguarding' }),
      ]),
    ).toBe(2);
  });
});

describe('decisionsFor and validateDecision', () => {
  it('offers the actions of each section', () => {
    expect(decisionsFor('safeguarding')).toEqual([{ action: 'handled', label: 'Mark as handled' }]);
    expect(decisionsFor('stalled')).toEqual([
      { action: 'content_fix', label: 'Content fix needed' },
      { action: 'human_help', label: 'Human help suggested' },
    ]);
    expect(decisionsFor('borderlineCheck')).toEqual([
      { action: 'agree', label: 'Agree' },
      { action: 'disagree', label: 'Disagree' },
    ]);
    expect(decisionsFor('borderlineTheory')).toEqual([]);
  });

  it('needs a note, trimmed, at most 2000 characters', () => {
    expect(validateDecision('safeguarding', 'handled', '  Spoke with the pupil and the head teacher.  ')).toEqual({
      ok: true,
      note: 'Spoke with the pupil and the head teacher.',
    });
    expect(validateDecision('safeguarding', 'handled', '   ')).toEqual({ ok: false, error: 'Write a short note on what was done.' });
    expect(validateDecision('stalled', 'human_help', 'x'.repeat(2001))).toEqual({
      ok: false,
      error: 'A note can be at most 2000 characters.',
    });
  });

  it('refuses an action from another section', () => {
    expect(validateDecision('stalled', 'agree', 'note')).toEqual({ ok: false, error: 'That choice does not apply to this flag.' });
    expect(validateDecision('borderlineTheory', 'agree', 'note')).toEqual({ ok: false, error: 'That choice does not apply to this flag.' });
  });
});

describe('theoryTotal', () => {
  const scheme = [{ marks: 1 }, { marks: 2 }, { marks: 1 }];

  it('adds the points given, each 0 or the full marks of its point', () => {
    expect(theoryTotal(scheme, [1, 2, 0], 4)).toEqual({ ok: true, total: 3 });
    expect(theoryTotal(scheme, [0, 0, 0], 4)).toEqual({ ok: true, total: 0 });
  });

  it('caps the total at the marks of the question', () => {
    expect(theoryTotal(scheme, [1, 2, 1], 3)).toEqual({ ok: true, total: 3 });
  });

  it('refuses part of a point, a mark per point that does not match, or too many marks', () => {
    expect(theoryTotal(scheme, [1, 1, 0], 4)).toEqual({ ok: false, error: 'Each point is 0 or its full marks.' });
    expect(theoryTotal(scheme, [1, 2], 4)).toEqual({ ok: false, error: 'Give a mark for every scheme point.' });
    expect(theoryTotal(scheme, [1, 2, 0, 1], 4)).toEqual({ ok: false, error: 'Give a mark for every scheme point.' });
  });
});

describe('disagreementCount', () => {
  it('counts borderline checks the admin disagreed with, for the pilot success measure', () => {
    expect(
      disagreementCount([
        flag({ kind: 'borderline', admin_action: 'disagree' }),
        flag({ kind: 'borderline', admin_action: 'agree' }),
        flag({ kind: 'borderline', admin_action: 'disagree' }),
        flag({ kind: 'borderline', exam_answer_id: 'x' }),
      ]),
    ).toBe(2);
  });
});

// S39 (D-77): an offline exam paper the server refused. Its answers are kept
// for the admin, who marks the flag handled with a note.
describe('exam_unsaved flags (S39)', () => {
  const unsaved = flag({ kind: 'exam_unsaved', segment_code: null });

  it('has its own section, after safeguarding', () => {
    expect(sectionOf(unsaved)).toBe('examUnsaved');
    const a = arrangeFlags([unsaved, flag({ id: 'st' })], { kind: 'all', classId: null, segmentCode: null, state: 'all' });
    expect(a.examUnsaved.map((f) => f.id)).toEqual(['f']);
    expect(a.stalled.map((f) => f.id)).toEqual(['st']);
  });

  it('the kind filter can show only these, or hide them', () => {
    expect(arrangeFlags([unsaved], { kind: 'examUnsaved', classId: null, segmentCode: null, state: 'all' }).examUnsaved).toHaveLength(1);
    expect(arrangeFlags([unsaved], { kind: 'stalled', classId: null, segmentCode: null, state: 'all' }).examUnsaved).toHaveLength(0);
  });

  it('waits for a decision until handled', () => {
    expect(flagStatus(unsaved)).toEqual({ done: false, label: 'Waiting for a decision' });
    expect(flagStatus({ ...unsaved, admin_action: 'handled', decided_at: '2026-12-03T10:00:00Z' })).toEqual({ done: true, label: 'Handled 2026-12-03' });
  });

  it('the only decision is "Mark as handled", with a note', () => {
    expect(decisionsFor('examUnsaved')).toEqual([{ action: 'handled', label: 'Mark as handled' }]);
    expect(validateDecision('examUnsaved', 'handled', ' Typed into the paper by hand. ')).toEqual({ ok: true, note: 'Typed into the paper by hand.' });
    expect(validateDecision('examUnsaved', 'agree', 'x').ok).toBe(false);
  });
});

describe('exam_unsaved flag handled with no date (S39)', () => {
  it('still reads as handled', () => {
    expect(flagStatus(flag({ kind: 'exam_unsaved', admin_action: 'handled', decided_at: null }))).toEqual({ done: true, label: 'Handled ' });
  });
});
