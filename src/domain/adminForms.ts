/**
 * The admin forms: classes, pupils and consent (runbook S34 items 3 to 5;
 * specs/prd.md FR-1, FR-4; D-72).
 *
 * Pure TypeScript. The limits match the database checks in
 * supabase/migrations/20261124190000_people.sql, so a form never sends what the
 * database would refuse.
 */

const CLASS_NAME_MAX = 80;
const LEVEL_MAX = 40;
const NAME_MAX = 40;
const FORM_REF_MAX = 80;
const DEFAULT_LEVEL = 'Basic 7';

/** A class is about 30 to 45 pupils; 60 leaves room and keeps one paste to one print run. */
export const MAX_PUPILS_AT_ONCE = 60;

type Result<T, K extends string> = { ok: true; value: T } | { ok: false; errors: Partial<Record<K, string>> };

export type ClassForm = {
  name: string;
  level: string;
  teacherId: string | null;
};

export function validateClassForm(input: ClassForm): Result<ClassForm, 'name' | 'level'> {
  const name = input.name.trim();
  const level = input.level.trim() || DEFAULT_LEVEL;
  const errors: Partial<Record<'name' | 'level', string>> = {};
  if (name === '') errors.name = 'Type a class name.';
  else if (name.length > CLASS_NAME_MAX) errors.name = `A class name can be at most ${CLASS_NAME_MAX} characters.`;
  if (level.length > LEVEL_MAX) errors.level = `A level can be at most ${LEVEL_MAX} characters.`;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, level, teacherId: input.teacherId } };
}

export type NameProblem = { line: number; message: string };

const HEADERS = new Set(['name', 'names', 'first name', 'first_name', 'firstname', 'nickname', 'pupil']);

/**
 * One first name or nickname per line. A pasted spreadsheet row keeps only its
 * first column (tab or comma), and a header row is skipped. Line 0 in a
 * problem means the whole list.
 */
export function parseNameList(text: string): {
  names: string[];
  problems: NameProblem[];
} {
  const names: string[] = [];
  const problems: NameProblem[] = [];
  text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const name = (raw.split(/[\t,]/)[0] ?? '').trim();
      if (name === '') return;
      if (names.length === 0 && problems.length === 0 && HEADERS.has(name.toLowerCase())) return;
      if (name.length > NAME_MAX) {
        problems.push({
          line: index + 1,
          message: `Line ${index + 1}: a name can be at most ${NAME_MAX} characters.`,
        });
        return;
      }
      names.push(name);
    });
  if (names.length === 0 && problems.length === 0) {
    return {
      names: [],
      problems: [{ line: 0, message: 'Type or paste at least one first name.' }],
    };
  }
  if (names.length > MAX_PUPILS_AT_ONCE) {
    return {
      names: [],
      problems: [
        {
          line: 0,
          message: `Add at most ${MAX_PUPILS_AT_ONCE} pupils at once. This list has ${names.length}.`,
        },
      ],
    };
  }
  return { names, problems };
}

export type ConsentForm = { date: string; formRef: string };

function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

/** Ghana keeps UTC all year, so "today" in Accra is the UTC date. */
export function validateConsentForm(input: ConsentForm, now: Date): Result<ConsentForm, 'date' | 'formRef'> {
  const date = input.date.trim();
  const formRef = input.formRef.trim();
  const errors: Partial<Record<'date' | 'formRef', string>> = {};
  if (!isRealDate(date)) errors.date = 'Type the date the form was signed, as YYYY-MM-DD.';
  else if (date > now.toISOString().slice(0, 10)) errors.date = 'The date the form was signed cannot be after today.';
  if (formRef === '') errors.formRef = 'Type the reference written on the paper form.';
  else if (formRef.length > FORM_REF_MAX) errors.formRef = `A form reference can be at most ${FORM_REF_MAX} characters.`;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { date, formRef } };
}

/** Noon in Accra on the signing date, so no time zone shows it as the day before. */
export function consentGivenAt(date: string): string {
  return new Date(`${date}T12:00:00Z`).toISOString();
}

export type ConsentRow = {
  id: string;
  method: 'paper' | 'in_app';
  given_at: string;
  form_ref: string | null;
  withdrawn_at: string | null;
};

export type ConsentState =
  | { kind: 'none' }
  | {
      kind: 'active';
      id: string;
      method: 'paper' | 'in_app';
      givenAt: string;
      formRef: string | null;
    }
  | { kind: 'withdrawn'; withdrawnAt: string };

/** Matches the pupil gate (src/data/pupilAuth.ts): any consent not withdrawn lets the pupil in. */
export function consentState(rows: readonly ConsentRow[]): ConsentState {
  const active = rows.filter((r) => r.withdrawn_at === null).sort((a, b) => b.given_at.localeCompare(a.given_at))[0];
  if (active) {
    return {
      kind: 'active',
      id: active.id,
      method: active.method,
      givenAt: active.given_at,
      formRef: active.form_ref,
    };
  }
  // No active row left, so every row here has a withdrawal date.
  const withdrawn = rows
    .map((r) => r.withdrawn_at ?? '')
    .sort()
    .at(-1);
  return withdrawn ? { kind: 'withdrawn', withdrawnAt: withdrawn } : { kind: 'none' };
}

export type PinState = { kind: 'noPin' | 'set' | 'locked'; label: string };

export function pinState(row: { has_pin: boolean; locked_until: string | null }, now: Date): PinState {
  const until = row.locked_until ? new Date(row.locked_until).getTime() : null;
  if (until !== null && until > now.getTime()) {
    const minutes = Math.ceil((until - now.getTime()) / 60_000);
    return {
      kind: 'locked',
      label: `Locked for ${minutes} more minute${minutes === 1 ? '' : 's'}`,
    };
  }
  return row.has_pin ? { kind: 'set', label: 'PIN set' } : { kind: 'noPin', label: 'No PIN yet' };
}
