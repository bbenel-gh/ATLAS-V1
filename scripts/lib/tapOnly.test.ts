/**
 * Runbook S41 item 3: every check question the 7 Dec quality gate marked
 * tap-only has tapOnly true in content/materials.json. Written before
 * scripts/lib/tapOnly.ts.
 */
import { compareTapOnly, parseTapOnlyList } from './tapOnly';

const content = {
  segments: [
    { code: 'OV', checkQuestions: [] },
    { code: '1A', checkQuestions: [{}, { tapOnly: true }, {}] },
    { code: '1B', checkQuestions: [{ tapOnly: false }, {}, { tapOnly: true }] },
  ],
};

describe('parseTapOnlyList', () => {
  it('reads one question per line as <part>-<try>, ignoring blanks, comments and case', () => {
    expect(parseTapOnlyList('# after the 7 Dec gate\n1a-2\n\n 1B-3  # wrong reasons\n')).toEqual({ keys: ['1A-2', '1B-3'], bad: [] });
  });

  it('reports lines it cannot read', () => {
    expect(parseTapOnlyList('1A-4\nhello\n1B-2')).toEqual({ keys: ['1B-2'], bad: ['1A-4', 'hello'] });
  });
});

describe('compareTapOnly', () => {
  it('all marked and nothing else: ok', () => {
    expect(compareTapOnly(content, ['1A-2', '1B-3'])).toEqual({ ok: true, notMarked: [], notInList: [], unknown: [] });
  });

  it('a gate question without tapOnly in the content is not marked', () => {
    expect(compareTapOnly(content, ['1A-2', '1B-3', '1B-1'])).toEqual({ ok: false, notMarked: ['1B-1'], notInList: [], unknown: [] });
  });

  it('a tapOnly question the gate did not list is reported too', () => {
    expect(compareTapOnly(content, ['1A-2'])).toEqual({ ok: false, notMarked: [], notInList: ['1B-3'], unknown: [] });
  });

  it('a question the content does not have is unknown', () => {
    expect(compareTapOnly(content, ['1A-2', '1B-3', '1E-1'])).toEqual({ ok: false, notMarked: [], notInList: [], unknown: ['1E-1'] });
  });
});

describe('parseTapOnlyList, the same question twice', () => {
  it('is listed once', () => {
    expect(parseTapOnlyList('1B-2\n1b-2').keys).toEqual(['1B-2']);
  });
});
