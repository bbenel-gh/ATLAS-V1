/**
 * Exam set-up for the phone checks on atlas-dev (runbook S29 You check; D-67).
 * Fake test pupils only (rule 15). atlas-dev only (assertAtlasDev).
 *
 * Usage: npm run exam:dev -- [--pupil p1|p2|p4] [--unlock] [--lock] [--reset] [--minutes N]
 *   --unlock     marks every lesson part of the Materials topic complete for the pupil
 *   --lock       removes those part statuses again (the exam is locked)
 *   --reset      deletes the pupil's exam attempts and answers, so the next start is Paper A
 *   --minutes N  sets both Materials papers to N minutes (3 for the phone check;
 *                30 puts the content value back, as does npm run content:import)
 * Example for the phone check: npm run exam:dev -- --pupil p1 --reset --unlock --minutes 3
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

const args = process.argv.slice(2);
const at = (flag: string) => args.indexOf(flag);
const pupilKey = (at('--pupil') >= 0 ? args[at('--pupil') + 1] : 'p1') as keyof typeof PUPILS;
const pupil = PUPILS[pupilKey];
if (!pupil || pupil.consent === null) {
  console.error('--pupil must be p1, p2 or p4 (a test pupil with consent).');
  process.exit(1);
}
const minutesText = at('--minutes') >= 0 ? args[at('--minutes') + 1] : undefined;
const minutes = minutesText === undefined ? null : Number(minutesText);
if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 180)) {
  console.error('--minutes must be a whole number from 1 to 180.');
  process.exit(1);
}

const LESSONS = `select s.id from public.segments s join public.topics t on t.id = s.topic_id where t.code = 'B7-MATERIALS' and s.code <> 'OV'`;

if (args.includes('--reset')) {
  write(`delete from public.exam_attempts where pupil_id = '${pupil.id}';`);
  console.log(`${pupil.user.label}: exam attempts deleted.`);
}
if (args.includes('--lock')) {
  write(`delete from public.segment_status where pupil_id = '${pupil.id}' and segment_id in (${LESSONS});`);
  console.log(`${pupil.user.label}: Materials part statuses removed (exam locked).`);
}
if (args.includes('--unlock')) {
  write(`insert into public.segment_status (pupil_id, segment_id, status)
    select '${pupil.id}', id, 'complete' from (${LESSONS}) l
    on conflict (pupil_id, segment_id) do update set status = 'complete';`);
  console.log(`${pupil.user.label}: every Materials part complete (exam open).`);
}
if (minutes !== null) {
  write(`update public.exam_papers set duration_minutes = ${minutes}
    where topic_id = (select id from public.topics where code = 'B7-MATERIALS');`);
  console.log(`Materials papers A and B: ${minutes} minutes. A paper already started keeps its own time.`);
}
const papers = read(`select p.label, p.duration_minutes from public.exam_papers p join public.topics t on t.id = p.topic_id
  where t.code = 'B7-MATERIALS' order by p.label;`);
console.log(`Now: ${papers.map((p) => `paper ${String(p.label)} ${String(p.duration_minutes)} min`).join(', ')}`);
