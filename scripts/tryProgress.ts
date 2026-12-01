/**
 * The progress views against atlas-dev (runbook S36 "You check"; specs/prd.md
 * section 9 items 4 and 5, section 12; CLAUDE.md rule 8; D-74).
 * Usage: npm run try:progress
 *
 * PASS or FAIL. Fake pupils TEST-P1 to TEST-P3 (class Test Basic 7A) are given
 * a known state in the Materials topic with SQL, then the three views are read
 * over the real API as the test admin, both test teachers, TEST-P1 and anon:
 *
 *   TEST-P1: overview done; 1A complete on try 1; 1B moved on after 3 tries;
 *            1C a wrong reason on try 1, sound on try 2 (complete on try 2);
 *            Paper A final at 85%; mastery achieved, re-check due in 3 days;
 *            two borderline checks (one agreed, one not) and one theory mark
 *            approved at the AI's total.
 *   TEST-P2: 1C a wrong reason on try 1, still unsound on try 2 (in progress);
 *            a re-check missed with 1 of 3 sound.
 *   TEST-P3: nothing yet (no profile: onboarding not done).
 *
 * Every pupil text written here carries a marker that must never appear in a
 * view or the CSV. At the end the rows are deleted and the earlier part
 * statuses, mastery rows and overview answers (as skipped, no text) put back.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { progressCsv, type ProgressRow, type SegmentProgress } from '../src/domain/adminProgress.ts';
import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import { CLASSES, PUPILS, USERS, type TestUser } from './lib/testFixtures.ts';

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
const url = env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const read = (sql: string) => runCliSql(root, ref, sql, 'read');
const write = (sql: string) => runCliSql(root, ref, sql, 'write');

const TOPIC = 'B7-MATERIALS';
const MARK = 'TRYPROGRESS-PUPIL-WORDS';
const P1 = PUPILS.p1.id;
const P2 = PUPILS.p2.id;
const P3 = PUPILS.p3.id;
const P4 = PUPILS.p4.id;
const OURS = [P1, P2, P3];
const inList = OURS.map((p) => `'${p}'`).join(', ');

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}

async function signIn(u: TestUser): Promise<SupabaseClient> {
  const password = envTest[u.passwordEnv];
  if (!password) throw new Error(`${u.passwordEnv} missing from .env.test. Run npm run seed:dev.`);
  const db = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.auth.signInWithPassword({ email: u.email, password });
  if (error) throw new Error(`Cannot sign in as ${u.label}`);
  return db;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

function content() {
  const topicId = str(read(`select id from public.topics where code = '${TOPIC}';`)[0]?.id);
  if (!topicId) throw new Error(`No ${TOPIC} topic in atlas-dev. Run npm run content:import.`);
  const segs = new Map(read(`select code, id from public.segments where topic_id = '${topicId}';`).map((r) => [String(r.code), String(r.id)]));
  const theory = read(`select p.id as paper_id, i.id as item_id, i.marks from public.exam_papers p
    join public.exam_items i on i.paper_id = p.id and i.kind = 'theory'
    where p.topic_id = '${topicId}' and p.label = 'A' order by i.sort_order limit 1;`)[0];
  const recheck = read(`select id, segment_id from public.recheck_items where topic_id = '${topicId}' order by id limit 3;`);
  if (!theory || recheck.length < 3 || !['1A', '1B', '1C'].every((c) => segs.has(c))) throw new Error('Materials content is incomplete in atlas-dev. Run npm run content:import.');
  return { topicId, segs, paperA: String(theory.paper_id), theoryItem: String(theory.item_id), theoryMax: Number(theory.marks), recheck };
}

function clearOurs(topicId: string) {
  const segsOf = `(select id from public.segments where topic_id = '${topicId}')`;
  write(`delete from public.flags where pupil_id in (${inList}) and (segment_id in ${segsOf}
           or exam_answer_id in (select x.id from public.exam_answers x join public.exam_attempts a on a.id = x.attempt_id
             join public.exam_papers p on p.id = a.paper_id where p.topic_id = '${topicId}'));
    delete from public.recheck_answers where pupil_id in (${inList}) and segment_id in ${segsOf};
    delete from public.mastery where pupil_id in (${inList}) and topic_id = '${topicId}';
    delete from public.exam_attempts where pupil_id in (${inList}) and paper_id in (select id from public.exam_papers where topic_id = '${topicId}');
    delete from public.attempts where pupil_id in (${inList}) and segment_id in ${segsOf};
    delete from public.segment_status where pupil_id in (${inList}) and segment_id in ${segsOf};
    delete from public.overview_responses where pupil_id in (${inList}) and topic_id = '${topicId}';`);
}

/** One judged attempt; the trigger moves the part's status (D-29). */
const attempt = (pupil: string, seg: string, tryNo: number, answer: 'yes' | 'no', reasoning: 'yes' | 'no') =>
  `insert into public.attempts (pupil_id, segment_id, try_number, answer, input_mode, reason, reason_input_mode, answer_verdict, reasoning_verdict)
   values ('${pupil}', '${seg}', ${tryNo}, '${MARK} answer', 'typed', '${MARK} reason', 'typed', '${answer}', '${reasoning}');`;

function build(c: ReturnType<typeof content>) {
  const s = (code: string) => c.segs.get(code)!;
  write([
    `insert into public.overview_responses (pupil_id, topic_id, summary_text, confusing_text) values ('${P1}', '${c.topicId}', '${MARK} summary', '${MARK} confusing');`,
    attempt(P1, s('1A'), 1, 'yes', 'yes'),
    attempt(P1, s('1B'), 1, 'no', 'no'),
    attempt(P1, s('1B'), 2, 'no', 'yes'),
    attempt(P1, s('1B'), 3, 'yes', 'no'),
    attempt(P1, s('1C'), 1, 'yes', 'no'),
    attempt(P1, s('1C'), 2, 'yes', 'yes'),
    attempt(P2, s('1C'), 1, 'no', 'no'),
    attempt(P2, s('1C'), 2, 'no', 'no'),
  ].join('\n'));

  // TEST-P1: Paper A, final, 17 of 20, with one theory mark approved at the AI's total.
  const awarded = Math.min(1, c.theoryMax);
  const exam = String(write(`insert into public.exam_attempts (pupil_id, paper_id, started_at, submitted_at, status, score, max_score)
    values ('${P1}', '${c.paperA}', now() - interval '40 minutes', now() - interval '5 minutes', 'marked', 17, 20) returning id;`)[0]?.id);
  const answer = String(write(`insert into public.exam_answers (attempt_id, item_id, pupil_id, answer, marks_awarded, borderline, ai_notes, approved_at)
    values ('${exam}', '${c.theoryItem}', '${P1}', '${MARK} theory', ${awarded}, true,
      '{"points": [{"id": "p1", "index": 0, "awarded": ${awarded}, "evidence": "x"}]}'::jsonb, now()) returning id;`)[0]?.id);
  write(`insert into public.flags (pupil_id, kind, exam_answer_id, cleared_at) values ('${P1}', 'borderline', '${answer}', now());
    insert into public.flags (pupil_id, kind, segment_id, admin_action, decided_at, cleared_at) values
      ('${P1}', 'borderline', '${s('1A')}', 'agree', now(), now()),
      ('${P1}', 'borderline', '${s('1C')}', 'disagree', now(), now());
    insert into public.mastery (pupil_id, topic_id, exam_attempt_id, status, exam_score, achieved_at, recheck_due_at)
      values ('${P1}', '${c.topicId}', '${exam}', 'achieved', 85, now(), now() + interval '3 days');`);

  // TEST-P2: a missed re-check, 1 of 3 sound.
  // One fixed due time for the mastery row and its answers (the view pairs them on it).
  const due = `'${new Date(Date.now() - 86_400_000).toISOString()}'::timestamptz`;
  const m2 = String(write(`insert into public.mastery (pupil_id, topic_id, status, exam_score, achieved_at, recheck_due_at, recheck_result, recheck_done_at)
    values ('${P2}', '${c.topicId}', 'revision', 82, now() - interval '4 days', ${due}, 'miss', now()) returning id;`)[0]?.id);
  write(c.recheck.map((r, i) => `insert into public.recheck_answers (id, pupil_id, mastery_id, due_at, recheck_item_id, segment_id, answer, input_mode,
      reason, reason_input_mode, sure, time_taken_ms, client_created_at, answer_verdict, reasoning_verdict)
    values (gen_random_uuid(), '${P2}', '${m2}', ${due}, '${String(r.id)}', '${String(r.segment_id)}', '${MARK} answer', 'typed',
      '${MARK} reason', 'typed', true, 1000, now(), '${i === 0 ? 'yes' : 'no'}', 'yes');`).join('\n'));
}

/** The CLI gives uuid[] as a JSON array (or a Postgres literal); back to SQL. */
function uuidArray(v: unknown): string {
  const ids = Array.isArray(v) ? v.map(String) : String(v ?? '{}').replace(/[{}"]/g, '').split(',').filter(Boolean);
  if (!ids.every((id) => /^[0-9a-f-]{36}$/.test(id))) throw new Error('unexpected versions_seen');
  return `'{${ids.join(',')}}'::uuid[]`;
}

const seg = (r: Row | undefined, code: string) => ((r?.segments ?? {}) as Record<string, SegmentProgress>)[code];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function main() {
  console.log(`Progress views against atlas-dev, ${new Date().toISOString()}`);
  const c = content();
  const classA = read(`select id from public.pupils where class_id = '${CLASSES.A.id}';`).map((r) => String(r.id));
  if (!same([...classA].sort(), [...OURS].sort())) console.log(`INFO  Test Basic 7A has ${classA.length} pupils; the class counts below expect only TEST-P1 to P3.`);
  const onboarded = new Set(read(`select pupil_id from public.profiles where pupil_id in (${inList}) and onboarded_at is not null;`).map((r) => String(r.pupil_id)));

  const segsOf = `(select id from public.segments where topic_id = '${c.topicId}')`;
  const beforeStatus = read(`select pupil_id, segment_id, status, tries_used, round, round_done, versions_seen from public.segment_status where pupil_id in (${inList}) and segment_id in ${segsOf};`);
  const beforeMastery = read(`select pupil_id, status, exam_score, achieved_at, recheck_due_at, recheck_result, recheck_done_at from public.mastery where pupil_id in (${inList}) and topic_id = '${c.topicId}';`);
  const beforeOverview = read(`select pupil_id, created_at from public.overview_responses where pupil_id in (${inList}) and topic_id = '${c.topicId}';`);

  try {
    clearOurs(c.topicId);
    build(c);

    const admin = await signIn(USERS.admin);
    const progress = await admin.from('admin_progress').select('*').eq('topic_id', c.topicId).in('pupil_id', [...OURS, P4]);
    const rows = (progress.data ?? []) as Row[];
    const by = (p: string) => rows.find((r) => r.pupil_id === p);
    const [r1, r2, r3] = [by(P1), by(P2), by(P3)];
    check('Admin reads a progress row for TEST-P1 to P3 and TEST-P4', !progress.error && !!r1 && !!r2 && !!r3 && !!by(P4), progress.error?.message);

    console.log('\nTEST-P1');
    check('Onboarding as in the profile', r1?.onboarded === onboarded.has(P1), JSON.stringify(r1?.onboarded));
    check('Overview done', r1?.overview_done === true);
    check('1A complete on try 1', same(seg(r1, '1A'), { round: 1, tries: 0, status: 'complete' }) || (seg(r1, '1A')?.status === 'complete' && seg(r1, '1A')?.tries === 0), JSON.stringify(seg(r1, '1A')));
    check('1B moved on after 3 tries', seg(r1, '1B')?.status === 'moved_on' && seg(r1, '1B')?.tries === 3, JSON.stringify(seg(r1, '1B')));
    check('1C complete on try 2', seg(r1, '1C')?.status === 'complete' && seg(r1, '1C')?.tries === 1, JSON.stringify(seg(r1, '1C')));
    check('1D and 1E not started (no row)', !seg(r1, '1D') && !seg(r1, '1E'));
    check('Latest and best exam: Paper A, 85%, final', r1?.latest_paper === 'A' && Number(r1?.latest_percent) === 85 && r1?.latest_final === true
      && r1?.best_paper === 'A' && Number(r1?.best_percent) === 85, JSON.stringify(r1));
    check('Mastery achieved, re-check due, none answered', r1?.mastery_status === 'achieved' && !!r1?.recheck_due_at && r1?.recheck_result === null && Number(r1?.recheck_answered) === 0, JSON.stringify(r1));
    check('Last active is set', !!r1?.last_active);

    console.log('\nTEST-P2 and TEST-P3');
    check('TEST-P2: overview not done', r2?.overview_done === false);
    check('TEST-P2: 1C in progress with 2 tries used', seg(r2, '1C')?.status === 'in_progress' && seg(r2, '1C')?.tries === 2, JSON.stringify(seg(r2, '1C')));
    check('TEST-P2: no exam', r2?.latest_paper === null && r2?.best_paper === null);
    check('TEST-P2: back to revision, re-check missed with 1 of 3 sound', r2?.mastery_status === 'revision' && r2?.recheck_result === 'miss'
      && Number(r2?.recheck_sound) === 1 && Number(r2?.recheck_answered) === 3, JSON.stringify(r2));
    check('TEST-P3: not onboarded, nothing started, no mastery', r3?.onboarded === false && same(r3?.segments, {}) && r3?.mastery_status === null, JSON.stringify(r3));
    // Last active counts every topic (D-75): the seed gives TEST-P3 an attempt
    // and an overview answer on the test topic, and nothing else, so it must be
    // exactly the later of those two.
    const p3Attempts = await admin.from('attempts').select('created_at').eq('pupil_id', P3);
    const p3Overview = await admin.from('overview_responses').select('created_at').eq('pupil_id', P3);
    const p3Times = [...(p3Attempts.data ?? []), ...(p3Overview.data ?? [])].map((r) => Date.parse(r.created_at));
    const p3Expected = p3Times.length > 0 ? Math.max(...p3Times) : null;
    check('TEST-P3: last active is her latest seeded action, from any topic',
      (p3Expected === null ? r3?.last_active === null : Date.parse(String(r3?.last_active)) === p3Expected),
      `got ${String(r3?.last_active)}, expected ${p3Expected === null ? 'null' : new Date(p3Expected).toISOString()}`);

    console.log('\nStall counts, Test Basic 7A');
    const stalls = await admin.from('admin_stall_counts').select('*').eq('topic_id', c.topicId).eq('class_id', CLASSES.A.id);
    const st = (code: string) => ((stalls.data ?? []) as Row[]).find((r) => r.segment_code === code);
    check('One row per segment, no overview', !stalls.error && (stalls.data ?? []).length === c.segs.size - (c.segs.has('OV') ? 1 : 0) && !st('OV'), stalls.error?.message ?? String(stalls.data?.length));
    check('1A: 1 started, 1 complete, none moved on', Number(st('1A')?.pupils_started) === 1 && Number(st('1A')?.pupils_complete) === 1 && Number(st('1A')?.pupils_moved_on) === 0, JSON.stringify(st('1A')));
    check('1B: 1 moved on, still moved on', Number(st('1B')?.pupils_moved_on) === 1 && Number(st('1B')?.pupils_still_moved_on) === 1, JSON.stringify(st('1B')));
    check('1C: 2 started, 2 wrong-reason retries, 1 ended sound after the second video', Number(st('1C')?.pupils_started) === 2
      && Number(st('1C')?.wrong_reason_retries) === 2 && Number(st('1C')?.ended_sound) === 1, JSON.stringify(st('1C')));
    check('1B: its wrong reasons on try 1 count (1 retry, ended sound on try 2)', Number(st('1B')?.wrong_reason_retries) === 1 && Number(st('1B')?.ended_sound) === 1, JSON.stringify(st('1B')));

    console.log('\nPilot measures, Test Basic 7A');
    const pilot = await admin.from('admin_pilot_measures').select('*').eq('topic_id', c.topicId).eq('class_id', CLASSES.A.id).single();
    const pm = (pilot.data ?? {}) as Row;
    const n = (k: string) => Number(pm[k]);
    check('3 pupils, onboarded as in the profiles, 1 from onboarding to exam', n('pupils') === 3 && n('onboarded') === onboarded.size && n('onboarding_to_exam') === (onboarded.has(P1) ? 1 : 0), JSON.stringify(pm));
    check('Segments within 3 tries: 2 of 4 started', n('parts_within_3') === 2 && n('parts_started') === 4, JSON.stringify(pm));
    check('Paper A: 1 pupil, 85% average', n('paper_a_pupils') === 1 && n('paper_a_mean') === 85, JSON.stringify(pm));
    check('Re-check: 1 pupil, 0 passed, 1 sound on average', n('recheck_pupils') === 1 && n('recheck_passed') === 0 && n('recheck_mean_sound') === 1, JSON.stringify(pm));
    check('AI agreement: 1 of 2 checks agreed, 1 of 1 theory mark unchanged', n('checks_decided') === 2 && n('checks_agreed') === 1
      && n('theory_approved') === 1 && n('theory_unchanged') === 1, JSON.stringify(pm));

    console.log('\nNo pupil words anywhere');
    const all = JSON.stringify([rows, stalls.data, pilot.data]);
    check('No view row holds the pupil words written here', !all.includes(MARK));
    const csv = progressCsv(rows.map((r) => ({ ...r, latest_percent: r.latest_percent === null ? null : Number(r.latest_percent), best_percent: r.best_percent === null ? null : Number(r.best_percent), recheck_answered: Number(r.recheck_answered), recheck_sound: r.recheck_sound === null ? null : Number(r.recheck_sound) }) as unknown as ProgressRow), ['1A', '1B', '1C', '1D', '1E']);
    check('The CSV has the display names and no pupil words', csv.includes(PUPILS.p1.name) && !csv.includes(MARK) && !csv.includes(P1), csv.split('\r\n')[0]);
    const cols = read(`select table_name, column_name from information_schema.columns where table_schema = 'public'
      and table_name in ('admin_progress', 'admin_stall_counts', 'admin_pilot_measures', 'admin_exam_sittings') order by 1, 2;`);
    const banned = cols.filter((r) => /answer|reason|summary|confus|read_back|note|text|code$|pin|email|user_id/.test(String(r.column_name)) && !/^(segment_code|topic_code|recheck_answered|wrong_reason_retries)$/.test(String(r.column_name)));
    check('No view column can hold pupil text (column names)', cols.length > 40 && banned.length === 0, JSON.stringify(banned));

    console.log('\nWho reads what (CLAUDE.md rule 8)');
    const t7a = await signIn(USERS.teacher7A);
    const ta = await t7a.from('admin_progress').select('pupil_id').in('pupil_id', [...OURS, P4]);
    check('Teacher 7A reads TEST-P1 to P3 and not TEST-P4', !ta.error && same([...new Set((ta.data ?? []).map((r) => r.pupil_id))].sort(), [...OURS].sort()), JSON.stringify(ta.data ?? ta.error));
    const tp = await t7a.from('admin_pilot_measures').select('class_id, checks_decided, theory_approved').eq('topic_id', c.topicId);
    check('Teacher 7A: pilot measures for their class only, and no flags counted (D-73)',
      !tp.error && (tp.data ?? []).every((r) => r.class_id === CLASSES.A.id) && (tp.data ?? []).every((r) => r.checks_decided === 0 && r.theory_approved === 0), JSON.stringify(tp.data ?? tp.error));
    const ts = await t7a.from('admin_stall_counts').select('class_id').eq('topic_id', c.topicId);
    check('Teacher 7A: stall counts for their class only', !ts.error && (ts.data ?? []).length > 0 && (ts.data ?? []).every((r) => r.class_id === CLASSES.A.id), JSON.stringify(ts.data ?? ts.error));
    const t7b = await signIn(USERS.teacher7B);
    const tb = await t7b.from('admin_progress').select('pupil_id').in('pupil_id', OURS);
    check('Teacher 7B reads none of TEST-P1 to P3', !tb.error && (tb.data ?? []).length === 0, JSON.stringify(tb.data ?? tb.error));
    const p1 = await signIn(USERS.p1);
    for (const view of ['admin_progress', 'admin_stall_counts', 'admin_pilot_measures', 'admin_exam_sittings'] as const) {
      const own = await p1.from(view).select('*').limit(5);
      check(`TEST-P1 reads nothing from ${view}, not even their own row`, (own.data ?? []).length === 0, JSON.stringify(own.data));
      const anon = await createClient(url, anonKey, { auth: { persistSession: false } }).from(view).select('*').limit(1);
      check(`anon cannot read ${view}`, anon.error !== null || (anon.data ?? []).length === 0, JSON.stringify(anon.data));
    }
  } finally {
    clearOurs(c.topicId);
    const ts = (v: unknown) => (v === null || v === undefined ? 'null' : `'${String(v)}'`);
    write([
      ...beforeStatus.map((r) => `insert into public.segment_status (pupil_id, segment_id, status, tries_used, round, round_done, versions_seen)
        values ('${String(r.pupil_id)}', '${String(r.segment_id)}', '${String(r.status)}', ${Number(r.tries_used)}, ${Number(r.round)}, ${r.round_done === true}, ${uuidArray(r.versions_seen)});`),
      ...beforeMastery.map((r) => `insert into public.mastery (pupil_id, topic_id, status, exam_score, achieved_at, recheck_due_at, recheck_result, recheck_done_at)
        values ('${String(r.pupil_id)}', '${c.topicId}', '${String(r.status)}', ${r.exam_score === null ? 'null' : Number(r.exam_score)}, ${ts(r.achieved_at)}, ${ts(r.recheck_due_at)}, ${ts(r.recheck_result)}, ${ts(r.recheck_done_at)});`),
      ...beforeOverview.map((r) => `insert into public.overview_responses (pupil_id, topic_id, skipped, created_at) values ('${String(r.pupil_id)}', '${c.topicId}', true, ${ts(r.created_at)});`),
      'select 1;',
    ].join('\n'));
    console.log('\nINFO  The rows made here are deleted; part statuses, mastery rows and overview answers (as skipped) put back.');
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
