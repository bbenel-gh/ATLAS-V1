/**
 * The progress page rules (runbook S36; specs/prd.md section 9 items 4 and 5,
 * section 12; D-74). Written before adminProgress.ts.
 */
import {
  CSV_COLUMNS,
  csvCell,
  examCell,
  lastActiveLabel,
  masteryLabel,
  meanPercent,
  progressCsv,
  recheckLabel,
  segmentCell,
  share,
  sortedByName,
  yesNo,
  type ProgressRow,
} from './adminProgress';

const base: ProgressRow = {
  pupil_id: 'p1',
  class_id: 'c7a',
  class_name: 'Basic 7A',
  topic_id: 't',
  topic_code: 'B7-MATERIALS',
  display_name: 'Ama',
  onboarded: true,
  overview_done: true,
  segments: {
    '1A': { status: 'complete', tries: 0, round: 1 },
    '1B': { status: 'moved_on', tries: 3, round: 1 },
    '1C': { status: 'in_progress', tries: 1, round: 1 },
  },
  latest_paper: 'A',
  latest_percent: 85,
  latest_final: true,
  best_paper: 'A',
  best_percent: 85,
  mastery_status: 'achieved',
  recheck_result: null,
  recheck_sound: null,
  recheck_answered: 0,
  recheck_due_at: '2026-12-05T09:00:00Z',
  last_active: '2026-12-02T09:15:42Z',
};
const row = (over: Partial<ProgressRow>): ProgressRow => ({ ...base, ...over });

describe('segmentCell', () => {
  it('says not started when there is no row', () => {
    expect(segmentCell(undefined)).toBe('Not started');
    expect(segmentCell({ status: 'not_started', tries: 0, round: 1 })).toBe('Not started');
  });

  it('counts the try a part was completed on', () => {
    expect(segmentCell({ status: 'complete', tries: 0, round: 1 })).toBe('Complete on try 1');
    expect(segmentCell({ status: 'complete', tries: 2, round: 1 })).toBe('Complete on try 3');
  });

  it('says moved on after 3 tries', () => {
    expect(segmentCell({ status: 'moved_on', tries: 3, round: 1 })).toBe('Moved on after 3 tries');
  });

  it('shows the tries used so far while in progress', () => {
    expect(segmentCell({ status: 'in_progress', tries: 0, round: 1 })).toBe('In progress, no tries used yet');
    expect(segmentCell({ status: 'in_progress', tries: 1, round: 1 })).toBe('In progress, 1 of 3 tries used');
    expect(segmentCell({ status: 'in_progress', tries: 2, round: 1 })).toBe('In progress, 2 of 3 tries used');
  });

  it('names the round after the first (Relearn)', () => {
    expect(segmentCell({ status: 'complete', tries: 1, round: 2 })).toBe('Complete on try 2, round 2');
    expect(segmentCell({ status: 'moved_on', tries: 1, round: 2 })).toBe('Moved on after 3 tries, round 2 has 1 of 3 tries used');
    expect(segmentCell({ status: 'moved_on', tries: 0, round: 2 })).toBe('Moved on after 3 tries, round 2 started');
  });
});

describe('examCell', () => {
  it('says no exam yet', () => {
    expect(examCell(null, null, null)).toBe('No exam yet');
  });
  it('shows paper and percentage', () => {
    expect(examCell('A', 85, true)).toBe('Paper A, 85%');
    expect(examCell('B', 72.5, true)).toBe('Paper B, 73%');
  });
  it('marks a provisional score', () => {
    expect(examCell('A', 60, false)).toBe('Paper A, 60%, provisional');
  });
  it('says being marked with no score yet', () => {
    expect(examCell('A', null, false)).toBe('Paper A, being marked');
  });
});

describe('masteryLabel', () => {
  it('has a word for every state', () => {
    expect(masteryLabel(null)).toBe('Not yet');
    expect(masteryLabel('achieved')).toBe('Achieved, re-check to come');
    expect(masteryLabel('confirmed')).toBe('Confirmed');
    expect(masteryLabel('revision')).toBe('Back to revision');
  });
});

describe('recheckLabel', () => {
  it('shows the result with sound answers out of 3', () => {
    expect(recheckLabel(row({ recheck_result: 'pass', recheck_sound: 3, recheck_answered: 3 }))).toBe('Passed, 3 of 3');
    expect(recheckLabel(row({ recheck_result: 'miss', recheck_sound: 1, recheck_answered: 3 }))).toBe('Missed, 1 of 3');
  });
  it('shows the due date while waiting', () => {
    expect(recheckLabel(row({}))).toBe('Due 2026-12-05');
  });
  it('says started when some answers are in', () => {
    expect(recheckLabel(row({ recheck_answered: 2, recheck_sound: 1 }))).toBe('Started, 2 of 3 answered');
  });
  it('says not yet with no re-check', () => {
    expect(recheckLabel(row({ recheck_due_at: null }))).toBe('Not yet');
  });
  it('reads a missing sound count as 0', () => {
    expect(recheckLabel(row({ recheck_result: 'miss', recheck_sound: null }))).toBe('Missed, 0 of 3');
  });
});

describe('small labels', () => {
  it('yesNo', () => {
    expect(yesNo(true)).toBe('Done');
    expect(yesNo(false)).toBe('Not yet');
  });
  it('lastActiveLabel', () => {
    expect(lastActiveLabel(null)).toBe('Not yet');
    expect(lastActiveLabel('2026-12-02T09:15:42Z')).toBe('2026-12-02 09:15');
  });
});

describe('share', () => {
  it('shows n of d with a whole percentage', () => {
    expect(share(3, 5)).toBe('3 of 5 (60%)');
    expect(share(1, 3)).toBe('1 of 3 (33%)');
    expect(share(0, 4)).toBe('0 of 4 (0%)');
  });
  it('says no data yet when there is nothing to count', () => {
    expect(share(0, 0)).toBe('No data yet');
  });
});

describe('meanPercent', () => {
  it('rounds the mean and counts the pupils', () => {
    expect(meanPercent(84.6, 3)).toBe('85% average, 3 pupils');
    expect(meanPercent(70, 1)).toBe('70% average, 1 pupil');
  });
  it('says no data yet', () => {
    expect(meanPercent(null, 0)).toBe('No data yet');
    expect(meanPercent(50, 0)).toBe('No data yet');
  });
});

describe('sortedByName', () => {
  it('sorts by display name without changing the input', () => {
    const rows = [row({ pupil_id: 'b', display_name: 'kofi' }), row({ pupil_id: 'a', display_name: 'Ama' })];
    expect(sortedByName(rows).map((r) => r.pupil_id)).toEqual(['a', 'b']);
    expect(rows[0]!.pupil_id).toBe('b');
  });
});

describe('csvCell', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });
  it('stops a spreadsheet running a cell as a formula', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-1')).toBe("'-1");
    expect(csvCell('@x')).toBe("'@x");
    expect(csvCell('\tx')).toBe("'\tx");
    expect(csvCell('=a,b')).toBe('"\'=a,b"');
  });
});

describe('progressCsv', () => {
  const codes = ['1A', '1B', '1C', '1D', '1E'];

  it('has a header and one line per pupil, sorted by name', () => {
    const csv = progressCsv([row({ display_name: 'Kofi' }), row({ display_name: 'Ama' })], codes);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toBe('Pupil,Class,Onboarding,Overview,1A,1B,1C,1D,1E,Exam latest,Exam best,Mastery,Re-check,Last active');
    expect(lines).toHaveLength(3);
    expect(lines[1]!.startsWith('Ama,Basic 7A,Done,Done,Complete on try 1,Moved on after 3 tries,"In progress, 1 of 3 tries used",Not started,Not started,')).toBe(true);
    expect(lines[1]!.endsWith('"Paper A, 85%","Paper A, 85%","Achieved, re-check to come",Due 2026-12-05,2026-12-02 09:15')).toBe(true);
  });

  it('names a pupil with no class', () => {
    const csv = progressCsv([row({ class_name: null })], codes);
    expect(csv.split('\r\n')[1]).toContain(',No class,');
  });

  it('protects names from formulas', () => {
    const csv = progressCsv([row({ display_name: '=HYPERLINK("x")' })], codes);
    expect(csv.split('\r\n')[1]!.startsWith('"\'=HYPERLINK(""x"")"')).toBe(true);
  });

  it('holds no pupil text: only display names and labels (runbook S36 item 5)', () => {
    const banned = /answer|reason|summary|confus|read.?back|note|text|code$|pin|email/i;
    expect(CSV_COLUMNS.filter((c) => banned.test(c))).toEqual([]);
    const csv = progressCsv([row({})], codes);
    expect(csv).not.toMatch(/p1|c7a|B7-MATERIALS/);
  });
});
