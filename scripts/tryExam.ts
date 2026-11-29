/**
 * The exam's server rules against atlas-dev (runbook S29; FR-27 to FR-30; D-28, D-67).
 * Usage: npm run try:exam
 *
 * PASS or FAIL, as fake pupil TEST-P2 (TEST-P1 tries a few things it must not):
 * locked until every part is done; the outline; Paper A, the start time and
 * the duration from the server; a second start resumes the same paper; no
 * direct inserts or hand-in from the phone; questions without the key and no
 * review before hand-in; answers saved, changed and refused when of the wrong
 * shape or another pupil's; submit-exam hands in and marks the objective
 * answers exactly as scoring.ts says (theory marking: try:theory); a second hand-in
 * changes nothing; answers refused after hand-in; the review after; a retake
 * is Paper B; a paper handed in late keeps the time it ran out; another pupil
 * cannot hand it in. TEST-P2's part statuses are put back and its exam rows
 * deleted at the end.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { scoreObjective } from '../src/domain/scoring.ts';
import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import { PUPILS, type TestUser } from './lib/testFixtures.ts';

const root = join(import.meta.dirname, '..');
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const envTestPath = join(root, '.env.test');
if (!existsSync(envTestPath)) {
  console.error('No .env.test. Run npm run seed:dev first.');
  process.exit(1);
}
const envTest = parseEnvFile(readFileSync(envTestPath, 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
const ref = assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});
const supabaseUrl = (env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const read = (sql: string) => runCliSql(root, ref, sql, 'read');
const write = (sql: string) => runCliSql(root, ref, sql, 'write');
const P2 = PUPILS.p2.id;
const TOPIC = 'B7-MATERIALS';
const LESSONS = `select s.id from public.segments s join public.topics t on t.id = s.topic_id where t.code = '${TOPIC}' and s.code <> 'OV'`;

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

async function signIn(u: TestUser): Promise<{ db: SupabaseClient; token: string }> {
  const password = envTest[u.passwordEnv];
  if (!password) throw new Error(`${u.passwordEnv} missing from .env.test. Run npm run seed:dev.`);
  const db = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.auth.signInWithPassword({ email: u.email, password });
  if (error || !data.session) throw new Error(`Cannot sign in as ${u.label}`);
  return { db, token: data.session.access_token };
}

async function submit(token: string, pupilId: string, attemptId: string, auto: boolean) {
  const res = await fetch(`${supabaseUrl}/functions/v1/submit-exam`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pupil_id: pupilId, attempt_id: attemptId, auto }),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown };
}

type Started = { attempt_id: string; paper: string; started_at: string; duration_seconds: number; server_now: string; resumed: boolean };

async function main() {
  const before = read(`select segment_id, status from public.segment_status where pupil_id = '${P2}' and segment_id in (${LESSONS});`);
  const p2 = await signIn(PUPILS.p2.user);
  const p1 = await signIn(PUPILS.p1.user);
  const startedAt = String(read('select now() as t;')[0]?.t);
  try {
    write(`delete from public.exam_attempts where pupil_id = '${P2}';
      delete from public.segment_status where pupil_id = '${P2}' and segment_id in (${LESSONS});`);

    console.log('\nUnlock (FR-27)');
    const locked = await p2.db.rpc('start_exam', { p_topic_code: TOPIC });
    check('Locked until every part is done: 42501', locked.error?.code === '42501', JSON.stringify(locked.error ?? locked.data));
    write(`insert into public.segment_status (pupil_id, segment_id, status)
      select '${P2}', id, case when row_number() over () = 1 then 'moved_on'::public.segment_state else 'complete'::public.segment_state end from (${LESSONS}) l;`);
    const outline = await p2.db.rpc('exam_outline', { p_topic_code: TOPIC });
    const o = outline.data as { paper?: string; objective?: number; theory?: number; duration_minutes?: number } | null;
    check('The outline: Paper A, its time and section sizes', o?.paper === 'A' && (o.objective ?? 0) > 0 && (o.theory ?? 0) > 0 && (o.duration_minutes ?? 0) > 0, JSON.stringify(outline.data ?? outline.error));

    console.log('\nStart (Paper A, the server clock)');
    const s1 = await p2.db.rpc('start_exam', { p_topic_code: TOPIC });
    const a = s1.data as Started | null;
    check('Open with complete and moved-on parts: Paper A, not resumed', !s1.error && a?.paper === 'A' && a.resumed === false, JSON.stringify(s1.data ?? s1.error));
    if (!a) throw new Error('no attempt, cannot go on');
    check('Duration from the paper, not the phone', a.duration_seconds === (o?.duration_minutes ?? 0) * 60, String(a.duration_seconds));
    check('Server now is at or after the start time', Date.parse(a.server_now) >= Date.parse(a.started_at), `${a.started_at} ${a.server_now}`);
    const s2 = await p2.db.rpc('start_exam', { p_topic_code: TOPIC });
    check('Starting again resumes the same paper', (s2.data as Started | null)?.attempt_id === a.attempt_id && (s2.data as Started).resumed === true, JSON.stringify(s2.data ?? s2.error));
    const clock = await p2.db.rpc('server_time');
    check('server_time answers', !clock.error && !Number.isNaN(Date.parse(String(clock.data))), JSON.stringify(clock));

    console.log('\nNothing straight from the phone');
    const paperB = String(read(`select p.id from public.exam_papers p join public.topics t on t.id = p.topic_id where t.code = '${TOPIC}' and p.label = 'B';`)[0]?.id);
    const ins = await p2.db.from('exam_attempts').insert({ pupil_id: P2, paper_id: paperB });
    check('No direct insert of an exam attempt (no choosing Paper B)', ins.error?.code === '42501', JSON.stringify(ins.error));
    const upd = await p2.db.from('exam_attempts').update({ submitted_at: new Date().toISOString() }).eq('id', a.attempt_id).select('id');
    check('No hand-in by updating the attempt', !!upd.error || (upd.data ?? []).length === 0, JSON.stringify(upd.data ?? upd.error));

    console.log('\nQuestions and answers');
    const itemsR = await p2.db.rpc('get_exam_items', { p_attempt_id: a.attempt_id });
    const items = (itemsR.data ?? []) as { id: string; kind: string; marks: number; options: string[] | null }[];
    const objective = items.filter((i) => i.kind === 'objective');
    const theory = items.filter((i) => i.kind === 'theory');
    check('Questions come without the key', items.length > 0 && items.every((i) => !('correct_option' in i)), JSON.stringify(Object.keys(items[0] ?? {})));
    const early = await p2.db.rpc('get_exam_review', { p_attempt_id: a.attempt_id });
    check('No review before hand-in', (early.data ?? []).length === 0, JSON.stringify(early.data));
    const keys = read(`select k.item_id, k.correct_option from public.exam_item_keys k where k.item_id in (${objective.map((i) => `'${i.id}'`).join(', ')});`);
    const correct = new Map(keys.map((k) => [String(k.item_id), Number(k.correct_option)]));
    // Item 1 right, item 2 wrong, item 3 right, the rest unanswered.
    const chosen: Record<string, number> = {};
    for (const [n, it] of objective.slice(0, 3).entries()) {
      const right = correct.get(it.id) ?? 0;
      chosen[it.id] = n === 1 ? (right + 1) % 4 : right;
    }
    const first = objective[0]!;
    await p2.db.rpc('save_exam_answer', { p_attempt_id: a.attempt_id, p_item_id: first.id, p_answer: null, p_option: (chosen[first.id]! + 2) % 4 });
    let saveOk = true;
    for (const [itemId, option] of Object.entries(chosen)) {
      const r = await p2.db.rpc('save_exam_answer', { p_attempt_id: a.attempt_id, p_item_id: itemId, p_answer: null, p_option: option });
      saveOk &&= !r.error;
    }
    check('Objective answers saved, one changed', saveOk);
    const thy = await p2.db.rpc('save_exam_answer', { p_attempt_id: a.attempt_id, p_item_id: theory[0]!.id, p_answer: 'Metals conduct heat.', p_option: null });
    check('A theory answer saved', !thy.error, JSON.stringify(thy.error));
    const rows = read(`select item_id, answer_option from public.exam_answers where attempt_id = '${a.attempt_id}' and item_id = '${first.id}';`);
    check('A changed answer is one row with the latest option', rows.length === 1 && Number(rows[0]?.answer_option) === chosen[first.id], JSON.stringify(rows));
    const textOnObjective = await p2.db.rpc('save_exam_answer', { p_attempt_id: a.attempt_id, p_item_id: first.id, p_answer: 'x', p_option: null });
    const badOption = await p2.db.rpc('save_exam_answer', { p_attempt_id: a.attempt_id, p_item_id: first.id, p_answer: null, p_option: 9 });
    check('Text on an objective item, or option 9: refused (22023)', textOnObjective.error?.code === '22023' && badOption.error?.code === '22023', `${JSON.stringify(textOnObjective.error)} ${JSON.stringify(badOption.error)}`);
    const other = await p1.db.rpc('save_exam_answer', { p_attempt_id: a.attempt_id, p_item_id: first.id, p_answer: null, p_option: 0 });
    check("Another pupil cannot answer on P2's paper (42501)", other.error?.code === '42501', JSON.stringify(other.error));

    console.log('\nHanding in (submit-exam)');
    const stranger = await submit(p1.token, PUPILS.p1.id, a.attempt_id, false);
    check("Another pupil cannot hand in P2's paper: 403", stranger.status === 403, JSON.stringify(stranger));
    const h1 = await submit(p2.token, P2, a.attempt_id, false);
    check('Handed in: 200', h1.status === 200, JSON.stringify(h1));
    const att = read(`select submitted_at, status, auto_submitted from public.exam_attempts where id = '${a.attempt_id}';`)[0];
    check('Submitted, by hand', att?.status === 'submitted' && att.auto_submitted === false && !!att.submitted_at, JSON.stringify(att));
    const marked = read(`select a.item_id, a.marks_awarded, i.kind from public.exam_answers a join public.exam_items i on i.id = a.item_id where a.attempt_id = '${a.attempt_id}';`);
    const expected = scoreObjective(objective.map((i) => ({ id: i.id, correctOption: correct.get(i.id) ?? 0, marks: i.marks })), chosen);
    const objectiveOk = marked.filter((m) => m.kind === 'objective').every((m) => Number(m.marks_awarded) === expected.perItem[String(m.item_id)]);
    check(`Objective marks match scoring.ts (${expected.marks} of ${expected.max})`, objectiveOk && marked.some((m) => m.kind === 'objective'), JSON.stringify(marked));
    // S30 (D-68): theory is now marked in the background after the reply; npm run try:theory checks it.
    const h2 = await submit(p2.token, P2, a.attempt_id, true);
    const att2 = read(`select submitted_at, auto_submitted from public.exam_attempts where id = '${a.attempt_id}';`)[0];
    check('A second hand-in changes nothing', h2.status === 200 && att2?.submitted_at === att?.submitted_at && att2?.auto_submitted === false, JSON.stringify(att2));
    const late = await p2.db.rpc('save_exam_answer', { p_attempt_id: a.attempt_id, p_item_id: objective[4]?.id ?? first.id, p_answer: null, p_option: 0 });
    check('No answer after hand-in (42501)', late.error?.code === '42501', JSON.stringify(late.error));
    const review = await p2.db.rpc('get_exam_review', { p_attempt_id: a.attempt_id });
    check('The review after hand-in', (review.data ?? []).length === items.length, `${(review.data ?? []).length} of ${items.length}`);

    console.log('\nRetake (Paper B) and a late hand-in');
    const s3 = await p2.db.rpc('start_exam', { p_topic_code: TOPIC });
    const b = s3.data as Started | null;
    check('A retake is Paper B', b?.paper === 'B' && b.resumed === false, JSON.stringify(s3.data ?? s3.error));
    if (b) {
      write(`update public.exam_attempts set started_at = now() - make_interval(secs => duration_seconds + 600) where id = '${b.attempt_id}';`);
      const h3 = await submit(p2.token, P2, b.attempt_id, true);
      const lateRow = read(`select extract(epoch from (submitted_at - (started_at + make_interval(secs => duration_seconds))))::float as gap, auto_submitted
        from public.exam_attempts where id = '${b.attempt_id}';`)[0];
      check('Handed in 10 minutes late: keeps the time it ran out, marked automatic', h3.status === 200 && Math.abs(Number(lateRow?.gap)) < 1 && lateRow?.auto_submitted === true, JSON.stringify(lateRow));
    }
  } finally {
    write(`delete from public.safeguarding_alerts where flag_id in (select id from public.flags where pupil_id = '${P2}' and created_at >= '${startedAt}');
      delete from public.flags where pupil_id = '${P2}' and kind in ('stalled', 'borderline', 'safeguarding') and created_at >= '${startedAt}';
      delete from public.exam_attempts where pupil_id = '${P2}';
      delete from public.segment_status where pupil_id = '${P2}' and segment_id in (${LESSONS});
      ${before.map((r) => `insert into public.segment_status (pupil_id, segment_id, status) values ('${P2}', '${String(r.segment_id)}', '${String(r.status)}');`).join('\n')}`);
    console.log("\nINFO  TEST-P2's exam rows deleted and its part statuses put back (re-seed before test:rls, which counts exam rows).");
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
