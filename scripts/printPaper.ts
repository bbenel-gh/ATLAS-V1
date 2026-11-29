/**
 * Prints one handed-in paper for the exam hand-mark check (runbook S31 item 6;
 * docs/test-script.md "Exam hand-mark check"). Usage:
 *   npm run exam:print -- --attempt <exam attempt id>
 *
 * Writes content-work/pilot/paper-<first 8 of the id>.md (git-ignored): each
 * question with its options or scheme points, the pupil's answer, the app's
 * mark and status, and an empty "Hand mark" line for the content reviewer.
 * No pupil name: the paper is named by its attempt id only (rule 2 spirit).
 * atlas-dev only (rule 15), through the Supabase CLI login (D-31).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';

const root = join(import.meta.dirname, '..');
const args = process.argv.slice(2);
const i = args.indexOf('--attempt');
const attempt = i >= 0 ? (args[i + 1] ?? '') : '';
if (!/^[0-9a-f-]{36}$/i.test(attempt) || args.length !== 2) {
  console.error('Usage: npm run exam:print -- --attempt <exam attempt id>');
  process.exit(1);
}
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
const ref = assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});

const head = runCliSql(
  root,
  ref,
  `select p.label, a.repeat_paper, a.status, a.score, a.max_score, a.submitted_at from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id where a.id = '${attempt}';`,
  'read',
)[0];
if (!head || !head.submitted_at) {
  console.error('No handed-in paper has that id.');
  process.exit(1);
}
const rows = runCliSql(
  root,
  ref,
  `select r.kind, r.number, r.question, r.options, r.marks, r.segment_code, r.answer_option, r.answer, r.awarded, r.status, r.correct_option, k.scheme_points
   from public.exam_result_items('${attempt}') r left join public.exam_item_keys k on k.item_id = r.item_id
   order by r.kind, r.number;`,
  // Only a select, but the CLI's read-only role may not run exam_result_items (revoked from all but its owner).
  'write',
);

const json = <T,>(v: unknown, fallback: T): T => (typeof v === 'string' ? (JSON.parse(v) as T) : ((v as T | null) ?? fallback));
const letter = (n: number) => String.fromCharCode(65 + n);
const out: string[] = [];
out.push(`# Exam paper ${String(head.label)}${head.repeat_paper ? ' (repeat paper)' : ''}, attempt ${attempt.slice(0, 8)}`);
out.push('');
const total = head.score === null || head.score === undefined ? 'still being marked' : `${String(head.score)} of ${String(head.max_score)} (${head.status === 'marked' ? 'final' : 'provisional'})`;
out.push(`App total: ${total}. Handed in ${String(head.submitted_at)}.`);
out.push('');
out.push('Mark each question by hand with the scheme, without looking at the app mark first. Then compare line by line.');
for (const r of rows) {
  const kind = String(r.kind);
  out.push('');
  out.push(`## ${kind === 'objective' ? 'Objective' : 'Theory'} question ${String(r.number)} (part ${String(r.segment_code ?? '?')}, ${String(r.marks)} ${Number(r.marks) === 1 ? 'mark' : 'marks'})`);
  out.push('');
  out.push(String(r.question));
  out.push('');
  if (kind === 'objective') {
    json<string[]>(r.options, []).forEach((o, n) => out.push(`- ${letter(n)}. ${o}${n === Number(r.correct_option) ? '   (key)' : ''}`));
    out.push('');
    out.push(`Pupil chose: ${r.answer_option === null ? 'no answer' : letter(Number(r.answer_option))}`);
  } else {
    out.push('Scheme:');
    json<{ text: string; marks: number }[]>(r.scheme_points, []).forEach((p, n) => out.push(`- P${n + 1} (${p.marks}): ${p.text}`));
    out.push('');
    out.push(`Pupil wrote: ${String(r.answer ?? '').trim() || 'no answer'}`);
  }
  out.push('');
  out.push(`App mark: ${r.status === 'marked' ? String(r.awarded ?? 0) : r.status === 'checking' ? `${String(r.awarded)} (borderline, being checked by a teacher)` : String(r.status)}`);
  out.push('');
  out.push('Hand mark: ____   Same as the app? yes / no   Note: ________________');
}
const file = join(root, 'content-work', 'pilot', `paper-${attempt.slice(0, 8)}.md`);
writeFileSync(file, `${out.join('\n')}\n`);
console.log(`Wrote ${file} (${rows.length} questions). It holds a pupil's answers: print it, then delete it.`);
