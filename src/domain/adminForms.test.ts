/**
 * The admin forms: classes, pupils, consent (runbook S34 items 3 to 5;
 * specs/prd.md FR-1, FR-4; D-72). Written before adminForms.ts.
 */
import {
  consentGivenAt,
  consentState,
  MAX_PUPILS_AT_ONCE,
  parseNameList,
  pinState,
  validateClassForm,
  validateConsentForm,
} from './adminForms';

describe('validateClassForm', () => {
  it('trims the name and level and keeps the teacher', () => {
    expect(validateClassForm({ name: '  Basic 7A ', level: ' Basic 7 ', teacherId: 't1' })).toEqual({
      ok: true,
      value: { name: 'Basic 7A', level: 'Basic 7', teacherId: 't1' },
    });
  });

  it('uses Basic 7 when the level is left empty', () => {
    expect(validateClassForm({ name: 'Basic 7A', level: '', teacherId: null })).toEqual({
      ok: true,
      value: { name: 'Basic 7A', level: 'Basic 7', teacherId: null },
    });
  });

  it('needs a name', () => {
    expect(validateClassForm({ name: '   ', level: 'Basic 7', teacherId: null })).toEqual({
      ok: false,
      errors: { name: 'Type a class name.' },
    });
  });

  it('refuses a name over 80 characters and a level over 40', () => {
    expect(validateClassForm({ name: 'x'.repeat(81), level: 'y'.repeat(41), teacherId: null })).toEqual({
      ok: false,
      errors: { name: 'A class name can be at most 80 characters.', level: 'A level can be at most 40 characters.' },
    });
  });

  it('allows exactly 80 and 40 characters', () => {
    expect(validateClassForm({ name: 'x'.repeat(80), level: 'y'.repeat(40), teacherId: null }).ok).toBe(true);
  });
});

describe('parseNameList', () => {
  it('takes one first name per line, trimmed, skipping blank lines', () => {
    expect(parseNameList('Ama\r\n  Kofi  \n\nEsi\n')).toEqual({ names: ['Ama', 'Kofi', 'Esi'], problems: [] });
  });

  it('keeps two pupils with the same name, since their codes differ', () => {
    expect(parseNameList('Ama\nAma').names).toEqual(['Ama', 'Ama']);
  });

  it('takes the first column of a pasted spreadsheet row and skips a header', () => {
    expect(parseNameList('First name\tSurname\nAma\tMensah\nKofi,Boateng').names).toEqual(['Ama', 'Kofi']);
  });

  it('names the line of a name that is too long and leaves it out', () => {
    expect(parseNameList(`Ama\n${'x'.repeat(41)}\nKofi`)).toEqual({
      names: ['Ama', 'Kofi'],
      problems: [{ line: 2, message: 'Line 2: a name can be at most 40 characters.' }],
    });
  });

  it('says so when there is no name at all', () => {
    expect(parseNameList(' \n\n')).toEqual({ names: [], problems: [{ line: 0, message: 'Type or paste at least one first name.' }] });
  });

  it(`refuses more than ${MAX_PUPILS_AT_ONCE} names at once`, () => {
    const text = Array.from({ length: MAX_PUPILS_AT_ONCE + 1 }, (_, i) => `Pupil ${i}`).join('\n');
    const result = parseNameList(text);
    expect(result.problems).toEqual([
      { line: 0, message: `Add at most ${MAX_PUPILS_AT_ONCE} pupils at once. This list has ${MAX_PUPILS_AT_ONCE + 1}.` },
    ]);
    expect(result.names).toEqual([]);
  });

  it(`accepts exactly ${MAX_PUPILS_AT_ONCE} names`, () => {
    const text = Array.from({ length: MAX_PUPILS_AT_ONCE }, (_, i) => `Pupil ${i}`).join('\n');
    expect(parseNameList(text).names).toHaveLength(MAX_PUPILS_AT_ONCE);
  });
});

describe('validateConsentForm', () => {
  const today = new Date('2026-12-02T10:00:00Z');

  it('accepts a past date and a form reference, trimmed', () => {
    expect(validateConsentForm({ date: '2026-11-30', formRef: ' DET-07 ' }, today)).toEqual({
      ok: true,
      value: { date: '2026-11-30', formRef: 'DET-07' },
    });
  });

  it('accepts today', () => {
    expect(validateConsentForm({ date: '2026-12-02', formRef: 'F1' }, today).ok).toBe(true);
  });

  it('refuses a date after today', () => {
    expect(validateConsentForm({ date: '2026-12-03', formRef: 'F1' }, today)).toEqual({
      ok: false,
      errors: { date: 'The date the form was signed cannot be after today.' },
    });
  });

  it.each(['', '2026-13-01', '2026-02-30', '30/11/2026', '2026-1-5'])('refuses the date "%s"', (date) => {
    expect(validateConsentForm({ date, formRef: 'F1' }, today)).toEqual({
      ok: false,
      errors: { date: 'Type the date the form was signed, as YYYY-MM-DD.' },
    });
  });

  it('needs a form reference of at most 80 characters', () => {
    expect(validateConsentForm({ date: '2026-11-30', formRef: '  ' }, today)).toEqual({
      ok: false,
      errors: { formRef: 'Type the reference written on the paper form.' },
    });
    expect(validateConsentForm({ date: '2026-11-30', formRef: 'x'.repeat(81) }, today)).toEqual({
      ok: false,
      errors: { formRef: 'A form reference can be at most 80 characters.' },
    });
  });

  it('judges "today" in Accra (UTC), so a late evening in Accra is still today', () => {
    expect(validateConsentForm({ date: '2026-12-02', formRef: 'F1' }, new Date('2026-12-02T23:30:00Z')).ok).toBe(true);
    expect(validateConsentForm({ date: '2026-12-03', formRef: 'F1' }, new Date('2026-12-02T23:30:00Z')).ok).toBe(false);
  });
});

describe('consentGivenAt', () => {
  it('stores the signing date at noon in Accra, so it never shows as the day before', () => {
    expect(consentGivenAt('2026-11-30')).toBe('2026-11-30T12:00:00.000Z');
  });
});

describe('consentState', () => {
  it('is none with no consent rows', () => {
    expect(consentState([])).toEqual({ kind: 'none' });
  });

  it('is active from the newest consent not withdrawn', () => {
    expect(
      consentState([
        { id: 'a', method: 'paper', given_at: '2026-11-20T12:00:00Z', form_ref: 'OLD', withdrawn_at: '2026-11-25T09:00:00Z' },
        { id: 'b', method: 'paper', given_at: '2026-11-28T12:00:00Z', form_ref: 'NEW', withdrawn_at: null },
      ]),
    ).toEqual({ kind: 'active', id: 'b', method: 'paper', givenAt: '2026-11-28T12:00:00Z', formRef: 'NEW' });
  });

  it('picks the newest of two consents not withdrawn', () => {
    expect(
      consentState([
        { id: 'a', method: 'in_app', given_at: '2026-11-21T12:00:00Z', form_ref: null, withdrawn_at: null },
        { id: 'b', method: 'paper', given_at: '2026-11-29T12:00:00Z', form_ref: 'P2', withdrawn_at: null },
        { id: 'c', method: 'paper', given_at: '2026-11-25T12:00:00Z', form_ref: 'P1', withdrawn_at: null },
      ]),
    ).toMatchObject({ kind: 'active', id: 'b' });
  });

  it('is active for an in-app guardian consent with no form reference', () => {
    expect(
      consentState([{ id: 'c', method: 'in_app', given_at: '2026-11-28T08:00:00Z', form_ref: null, withdrawn_at: null }]),
    ).toEqual({ kind: 'active', id: 'c', method: 'in_app', givenAt: '2026-11-28T08:00:00Z', formRef: null });
  });

  it('is withdrawn with the latest withdrawal date when every consent is withdrawn', () => {
    expect(
      consentState([
        { id: 'a', method: 'paper', given_at: '2026-11-20T12:00:00Z', form_ref: 'A', withdrawn_at: '2026-11-25T09:00:00Z' },
        { id: 'b', method: 'in_app', given_at: '2026-11-26T12:00:00Z', form_ref: null, withdrawn_at: '2026-11-27T09:00:00Z' },
      ]),
    ).toEqual({ kind: 'withdrawn', withdrawnAt: '2026-11-27T09:00:00Z' });
  });
});

describe('pinState', () => {
  const now = new Date('2026-12-02T10:00:00Z');

  it('is "No PIN yet" before the first sign-in or after a reset', () => {
    expect(pinState({ has_pin: false, locked_until: null }, now)).toEqual({ kind: 'noPin', label: 'No PIN yet' });
  });

  it('is "PIN set" when a PIN is set and the code is not locked', () => {
    expect(pinState({ has_pin: true, locked_until: null }, now)).toEqual({ kind: 'set', label: 'PIN set' });
    expect(pinState({ has_pin: true, locked_until: '2026-12-02T09:59:00Z' }, now)).toEqual({ kind: 'set', label: 'PIN set' });
  });

  it('is locked with the minutes left, rounded up', () => {
    expect(pinState({ has_pin: true, locked_until: '2026-12-02T10:14:01Z' }, now)).toEqual({
      kind: 'locked',
      label: 'Locked for 15 more minutes',
    });
    expect(pinState({ has_pin: true, locked_until: '2026-12-02T10:00:30Z' }, now)).toEqual({
      kind: 'locked',
      label: 'Locked for 1 more minute',
    });
  });
});
