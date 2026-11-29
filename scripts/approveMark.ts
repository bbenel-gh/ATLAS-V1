/**
 * Approves (or changes) the mark of a borderline theory answer, until the
 * admin dashboard does it (runbook S30 item 3; S35 builds the admin side).
 * Usage: npm run mark:approve -- --answer <exam answer id> --marks <n>
 *
 * Runs approve_exam_mark: a whole number from 0 to the question's marks, only
 * for a marked borderline answer. The borderline flag is cleared and the
 * paper's total worked out again; once nothing waits, the total is final and
 * mastery is decided (S32).
 * atlas-dev only (rule 15), through the Supabase CLI login (D-31).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';

const root = join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const value = (flag: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? (args[i + 1] ?? '') : '';
};
const answer = value('--answer');
const marksText = value('--marks');
const marks = Number(marksText);
if (!/^[0-9a-f-]{36}$/i.test(answer) || !/^\d+$/.test(marksText) || args.length !== 4) {
  console.error('Usage: npm run mark:approve -- --answer <exam answer id> --marks <whole number>');
  process.exit(1);
}
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
const ref = assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});

type Total = { state?: string; total?: number; max?: number; waiting?: number; mastery?: { mastered?: boolean; changed?: boolean } | null } | null;

try {
  const rows = runCliSql(root, ref, `select public.approve_exam_mark('${answer}', ${marks}) as total;`, 'write');
  const raw = rows[0]?.total;
  const t = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Total;
  const state = t?.state === 'final' ? 'final' : `provisional, ${String(t?.waiting ?? '?')} still being checked`;
  console.log(`Approved ${marks} ${marks === 1 ? 'mark' : 'marks'}. Paper: ${String(t?.total ?? '?')} of ${String(t?.max ?? '?')}, ${state}.`);
  if (t?.mastery?.mastered) console.log(t.mastery.changed ? 'Mastery reached on this paper (S32).' : 'Mastery was already reached.');
} catch (e) {
  const text = e instanceof Error ? e.message : String(e);
  const range = /whole number from 0 to \d+/.exec(text)?.[0];
  const why = /only a marked borderline/.test(text)
    ? 'That answer is not a marked borderline answer.'
    : range
      ? `The mark must be a ${range}.`
      : /no such theory answer/.test(text)
        ? 'No theory answer has that id.'
        : text;
  console.error(`Not approved. ${why}`);
  process.exit(1);
}
