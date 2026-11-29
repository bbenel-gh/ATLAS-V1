/**
 * Mastery set-up for the phone checks on atlas-dev (runbook S32 You check;
 * D-70). Fake test pupils only (rule 15). atlas-dev only (assertAtlasDev).
 *
 * Hands in a Paper B for the pupil with marks set to at least --percent, then
 * works the total out with recompute_exam_total, the function submit-exam,
 * the marking sweep and approve_exam_mark use, so mastery is decided as for a
 * real paper. The phone then opens it through "Your exam results".
 *
 * Usage: npm run mastery:dev -- --pupil p1|p2|p4 --percent N [--moved-on 1E] [--provisional]
 *   --percent N     the paper's score, at least N percent (rounded down, as scoring.ts)
 *   --moved-on CODE leaves that part at moved_on (three failed tries); every other part complete
 *   --provisional   one theory answer is borderline, waiting for a teacher, with 0 marks;
 *                   the script prints its id for npm run mark:approve
 * Also: --clear deletes the pupil's exam rows and Materials mastery row, and stops.
 * Afterwards: npm run seed:dev (test:rls counts the seeded rows).
 * Example: npm run mastery:dev -- --pupil p2 --percent 85 --moved-on 1E
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import { PUPILS } from './lib/testFixtures.ts';

const root = join(import.meta.dirname, '..');
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
const ref = assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});
const write = (sql: string) => runCliSql(root, ref, sql, 'write');
const read = (sql: string) => runCliSql(root, ref, sql, 'read');

const TOPIC = 'B7-MATERIALS';
const LESSONS = `select s.id from public.segments s join public.topics t on t.id = s.topic_id where t.code = '${TOPIC}' and s.code <> 'OV'`;

const args = process.argv.slice(2);
const at = (flag: string) => args.indexOf(flag);
const value = (flag: string) => (at(flag) >= 0 ? args[at(flag) + 1] : undefined);
const pupil = PUPILS[(value('--pupil') ?? 'p1') as keyof typeof PUPILS];
if (!pupil || pupil.consent === null) {
  console.error('--pupil must be p1, p2 or p4 (a test pupil with consent).');
  process.exit(1);
}
const clearRows = () =>
  write(`delete from public.flags where pupil_id = '${pupil.id}' and exam_answer_id is not null;
    delete from public.exam_attempts where pupil_id = '${pupil.id}';
    delete from public.mastery m using public.topics t where t.id = m.topic_id and t.code = '${TOPIC}' and m.pupil_id = '${pupil.id}';`);

if (at('--clear') >= 0) {
  clearRows();
  console.log(`Cleared ${pupil.user.label}'s exam rows and Materials mastery. Run npm run seed:dev before test:rls.`);
  process.exit(0);
}

const percent = Number(value('--percent'));
const movedOn = value('--moved-on');
const provisional = at('--provisional') >= 0;
if (!Number.isInteger(percent) || percent < 0 || percent > 100 || (movedOn !== undefined && !/^1[A-Z]$/.test(movedOn))) {
  console.error('Usage: npm run mastery:dev -- --pupil p1|p2|p4 --percent N [--moved-on 1E] [--provisional]');
  process.exit(1);
}

const items = read(`select p.id as paper_id, i.id, i.kind, i.marks from public.exam_papers p
  join public.topics t on t.id = p.topic_id join public.exam_items i on i.paper_id = p.id
  where t.code = '${TOPIC}' and p.label = 'B' order by i.kind, i.sort_order;`).map((r) => ({
  paperId: String(r.paper_id),
  id: String(r.id),
  kind: String(r.kind),
  marks: Number(r.marks),
}));
if (items.length === 0) {
  console.error('No Paper B in atlas-dev. Run npm run content:import.');
  process.exit(1);
}
const max = items.reduce((s, i) => s + i.marks, 0);
const borderlineItem = provisional ? items.find((i) => i.kind === 'theory') : undefined;
const room = max - (borderlineItem?.marks ?? 0);
const total = Math.min(room, Math.ceil((percent * max) / 100));

clearRows();
write(`delete from public.segment_status where pupil_id = '${pupil.id}' and segment_id in (${LESSONS});
  insert into public.segment_status (pupil_id, segment_id, status, tries_used)
  select '${pupil.id}', s.id, case when s.code = '${movedOn ?? ''}' then 'moved_on' else 'complete' end::public.segment_state,
    case when s.code = '${movedOn ?? ''}' then 3 else 0 end
  from public.segments s where s.id in (${LESSONS});`);
const attempt = String(
  write(`insert into public.exam_attempts (pupil_id, paper_id, started_at, submitted_at, status)
    values ('${pupil.id}', '${items[0]!.paperId}', now() - interval '20 minutes', now(), 'submitted') returning id;`)[0]?.id,
);
let left = total;
const rows = items.map((i) => {
  const b = i.id === borderlineItem?.id;
  const m = b ? 0 : Math.min(i.marks, left);
  if (!b) left -= m;
  return `('${attempt}', '${i.id}', '${pupil.id}', ${i.kind === 'theory' ? "'A test answer.'" : 'null'}, ${i.kind === 'objective' ? 0 : 'null'}, ${m}, ${b})`;
});
const made = write(`insert into public.exam_answers (attempt_id, item_id, pupil_id, answer, answer_option, marks_awarded, borderline)
  values ${rows.join(', ')} returning id, borderline;`);
const reply = write(`select public.recompute_exam_total('${attempt}') as t;`)[0]?.t;
const t = (typeof reply === 'string' ? JSON.parse(reply) : reply) as { state: string; total: number; max: number; mastery: { mastered?: boolean } | null };

console.log(`${pupil.user.label}: Paper B handed in, ${t.total} of ${t.max} (${Math.floor((t.total * 100) / t.max)}%), ${t.state}.`);
if (movedOn) console.log(`Part ${movedOn} left at moved on.`);
const waiting = made.find((r) => r.borderline === true || r.borderline === 't');
if (waiting) console.log(`Being checked by a teacher: answer ${String(waiting.id)}. Approve with npm run mark:approve -- --answer ${String(waiting.id)} --marks <n>`);
console.log(t.mastery?.mastered ? 'Mastery: reached. Open the topic, then "Your exam results".' : 'Mastery: not yet.');
console.log('Afterwards: npm run seed:dev');
