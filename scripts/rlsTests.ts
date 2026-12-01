/**
 * Row Level Security suite against atlas-dev (runbook S07, CLAUDE.md rule 8).
 *
 * Usage: npm run seed:dev   (once, or after changing the seed)
 *        npm run test:rls
 *
 * Signs in over the real API, with the public anon key, as each test user that
 * scripts/seedDev.ts created, and proves what each one can and cannot see or
 * change. Every check prints PASS or FAIL. Any FAIL exits with code 1.
 *
 * Reads are limited to the seeded test rows (ids starting 7e57), so other data
 * in atlas-dev never makes a check pass or fail. Write attempts that are
 * supposed to be refused are re-read as the admin to prove nothing changed.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { generatePupilCode } from '../src/domain/pupilCode.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import {
  CLASS_7A_PUPIL_IDS,
  CLASSES,
  CONTENT,
  PUPIL_IDS,
  PUPILS,
  rowIds,
  SCHOOL,
  STAFF,
  USERS,
  type TestUser,
} from './lib/testFixtures.ts';

const root = join(import.meta.dirname, '..');
const appEnv = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const envTestPath = join(root, '.env.test');
if (!existsSync(envTestPath)) {
  console.error('No .env.test. Run npm run seed:dev first.');
  process.exit(1);
}
const envTest = parseEnvFile(readFileSync(envTestPath, 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
assertAtlasDev({
  supabaseUrl: appEnv.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});
const url = appEnv.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = appEnv.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// Output ---------------------------------------------------------------------------

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
function section(title: string) {
  console.log(`\n${title}`);
}

// Clients --------------------------------------------------------------------------

function newClient(): SupabaseClient {
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function signIn(u: TestUser): Promise<SupabaseClient> {
  const password = envTest[u.passwordEnv];
  if (!password) throw new Error(`${u.passwordEnv} missing from .env.test. Run npm run seed:dev.`);
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({ email: u.email, password });
  check(`${u.label} signs in`, !error, error?.message);
  if (error) throw new Error(`Cannot sign in as ${u.label}`);
  return client;
}

// Read helpers ---------------------------------------------------------------------

type Rows = { rows: Record<string, unknown>[]; error: string | null; network: boolean };

/**
 * S37 (D-75): a dropped connection is not a refusal. supabase-js reports it as
 * an error with no code and "fetch failed", which a "cannot" check would
 * otherwise count as a PASS.
 */
function isNetworkError(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && !error.code && /fetch failed|network|timeout/i.test(error.message ?? '');
}

/** Refused by the database (an error with a code), not lost on the way. */
function refused(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && !isNetworkError(error);
}

async function read(client: SupabaseClient, table: string, columns: string, column: string, ids: string[]): Promise<Rows> {
  const { data, error } = await client.from(table).select(columns).in(column, ids);
  return { rows: (data ?? []) as unknown as Record<string, unknown>[], error: error?.message ?? null, network: isNetworkError(error) };
}

const sorted = (values: unknown[]) => values.map(String).sort();
const sameSet = (a: unknown[], b: unknown[]) => JSON.stringify(sorted([...new Set(a)])) === JSON.stringify(sorted([...new Set(b)]));

/** Sees exactly the rows whose `column` is in `expected`, out of the test ids in `scope`. */
async function seesOnly(
  client: SupabaseClient,
  who: string,
  table: string,
  column: string,
  scope: string[],
  expected: string[],
  what = table,
) {
  const { rows, error } = await read(client, table, column, column, scope);
  const got = rows.map((r) => r[column]);
  const ok = !error && sameSet(got, expected) && (expected.length === 0 || got.length > 0);
  check(`${who} sees only ${what} rows ${expected.length === 0 ? '(none)' : `for ${expected.length} expected`}`, ok,
    error ?? `got ${JSON.stringify(sorted(got))}, expected ${JSON.stringify(sorted(expected))}`);
}

/** Reads nothing: either refused outright or an empty result. */
async function seesNothing(client: SupabaseClient, name: string, table: string, column: string, ids: string[]) {
  const { rows, error, network } = await read(client, table, column, column, ids);
  check(name, rows.length === 0 && !network, network ? `network error: ${error}` : error ? undefined : `got ${rows.length} rows`);
}

/** A column read that must be refused, even on the user's own row. */
async function columnRefused(client: SupabaseClient, name: string, table: string, columns: string, column: string, ids: string[]) {
  const { rows, error } = await read(client, table, columns, column, ids);
  const leaked = rows.some((r) => Object.keys(r).some((k) => columns.split(',').map((c) => c.trim()).includes(k) && r[k] !== undefined));
  check(name, error !== null && !leaked, error === null ? `no error, ${rows.length} rows returned` : undefined);
}

// Write helpers --------------------------------------------------------------------

/** An update that must change nothing: refused, or matching no visible row. */
async function updateRefused(
  client: SupabaseClient,
  name: string,
  table: string,
  values: Record<string, unknown>,
  column: string,
  idValue: string,
) {
  const { data, error } = await client.from(table).update(values).eq(column, idValue).select(column);
  const changed = (data ?? []).length;
  check(name, !isNetworkError(error) && (error !== null || changed === 0), isNetworkError(error) ? `network error: ${error?.message}` : `no error and ${changed} row(s) updated`);
}

async function insertRefused(client: SupabaseClient, name: string, table: string, values: Record<string, unknown>) {
  const { error } = await client.from(table).insert(values);
  check(name, refused(error), error ? `network error: ${error.message}` : 'insert was accepted');
}

// The suite ------------------------------------------------------------------------

const P1 = PUPILS.p1.id;
const P2 = PUPILS.p2.id;
const P4 = PUPILS.p4.id;
const r1 = rowIds(1);
const r2 = rowIds(2);
const r4 = rowIds(4);

/** Pupil-owned tables, keyed by pupil_id (profiles uses pupil_id as its key). */
const PUPIL_TABLES = [
  'profiles',
  'consents',
  'attempts',
  'segment_status',
  'overview_responses',
  'exam_attempts',
  'exam_answers',
  'mastery',
] as const;

const ALL_TABLES = [
  'schools', 'staff', 'classes', 'pupils', 'consents', 'app_settings', 'profiles', 'topics', 'segments',
  'video_versions', 'check_items', 'worked_examples', 'exam_papers', 'exam_items', 'exam_item_keys',
  'recheck_items', 'overview_responses', 'attempts', 'segment_status', 'flags', 'exam_attempts',
  'exam_answers', 'mastery', 'ai_calls', 'signin_rate', 'class_topics', 'check_results', 'recheck_answers',
  'admin_audit', 'exam_reservations', 'exam_unsaved_papers',
] as const;

/**
 * S10 (D-31, D-36): the pupil-signin database functions are for the service
 * role only. Nobody signed in, and nobody signed out, may run them: they would
 * let a caller test PINs without the lockout, set a PIN, unlock a pupil or read
 * which codes exist.
 */
async function signinFunctionChecks(who: string, client: SupabaseClient) {
  const calls: [string, Record<string, unknown>][] = [
    ['pupil_signin_lookup', { p_code: PUPILS.p1.code }],
    ['check_pupil_pin', { p_pupil_id: P1, p_pin: '0000' }],
    ['set_pupil_pin', { p_pupil_id: P1, p_pin: '0000' }],
    ['lock_pupil', { p_pupil_id: P1, p_until: null }],
    ['link_pupil_user', { p_pupil_id: P1, p_user_id: P1 }],
    ['signin_rate_hit', { p_key: '0'.repeat(64), p_minute: new Date().toISOString(), p_limit: 1000 }],
  ];
  for (const [fn, args] of calls) {
    const { data, error } = await client.rpc(fn, args);
    // 42501 = permission denied. Any other error (a typo in the arguments, say)
    // would prove nothing, so it fails.
    check(`${who} cannot run ${fn} (permission denied)`, error?.code === '42501', error ? `${error.code}: ${error.message}` : `returned ${JSON.stringify(data)}`);
  }
  const rate = await client.from('signin_rate').select('key').limit(1);
  check(`${who} reads nothing from signin_rate`, (rate.data ?? []).length === 0, rate.error ? undefined : `got ${(rate.data ?? []).length} rows`);
}

/**
 * S26 (D-64): the daily cap functions are for the service role only, and the
 * admin's usage view shows rows to an admin only (it runs as the caller, so
 * the ai_calls policies apply).
 */
async function aiCapChecks(who: string, client: SupabaseClient, isAdmin: boolean) {
  const calls: [string, Record<string, unknown>][] = [
    ['reserve_ai_call', { p_pupil_id: P1, p_job: 'check', p_model: 'x', p_input: {}, p_pupil_cap: 120 }],
    ['finish_ai_call', { p_call_id: 1, p_model: 'x', p_output: {}, p_ok: true, p_latency_ms: 1 }],
  ];
  for (const [fn, args] of calls) {
    const { data, error } = await client.rpc(fn, args);
    check(`${who} cannot run ${fn} (permission denied)`, error?.code === '42501', error ? `${error.code}: ${error.message}` : `returned ${JSON.stringify(data)}`);
  }
  const view = await client.from('ai_usage_daily').select('day, job, calls').limit(5);
  if (isAdmin) {
    check(`${who} reads ai_usage_daily`, !view.error && (view.data ?? []).length > 0, view.error ? `${view.error.code}: ${view.error.message}` : 'no rows');
  } else {
    check(`${who} reads nothing from ai_usage_daily`, (view.data ?? []).length === 0, view.error ? undefined : `got ${(view.data ?? []).length} rows`);
  }
}

/**
 * S27 (D-65): safeguarding alerts are read by an admin only and written only
 * through the service role functions; tap_only is read like the rest of a
 * check item.
 */
async function alertChecks(who: string, client: SupabaseClient, isAdmin: boolean) {
  const calls: [string, Record<string, unknown>][] = [
    ['claim_safeguarding_alerts', { p_limit: 1 }],
    ['record_safeguarding_alert', { p_alert_id: P1, p_status: 'sent', p_next_try_at: null, p_error: null }],
    ['alert_cron_secret_ok', { p_secret: 'x' }],
    ['kick_safeguarding_alerts', {}],
  ];
  for (const [fn, args] of calls) {
    const { data, error } = await client.rpc(fn, args);
    check(`${who} cannot run ${fn} (permission denied)`, error?.code === '42501', error ? `${error.code}: ${error.message}` : `returned ${JSON.stringify(data)}`);
  }
  const alerts = await client.from('safeguarding_alerts').select('id, status').limit(5);
  if (isAdmin) check(`${who} may read safeguarding_alerts`, !alerts.error, alerts.error ? `${alerts.error.code}: ${alerts.error.message}` : undefined);
  else check(`${who} reads nothing from safeguarding_alerts`, (alerts.data ?? []).length === 0, alerts.error ? undefined : `got ${(alerts.data ?? []).length} rows`);
  const add = await client.from('safeguarding_alerts').insert({ flag_id: P1 });
  check(`${who} cannot add a safeguarding alert`, !!add.error, 'insert was accepted');
  if (!isAdmin && who !== 'anon') {
    const tap = await client.from('check_items').select('id, tap_only').eq('id', CONTENT.checkItemId);
    check(`${who} reads tap_only on a check item`, !tap.error && tap.data?.[0]?.tap_only === false, tap.error ? `${tap.error.code}: ${tap.error.message}` : JSON.stringify(tap.data));
  }
}

/**
 * S30 (D-68): theory marking is written by the service role only; an admin
 * approves (an answer that is not borderline is refused with 55000, which
 * proves the admin got past the role check without changing anything); a
 * pupil reads only their own marking status.
 */
async function theoryMarkingChecks(who: string, client: SupabaseClient, role: 'anon' | 'pupil' | 'teacher' | 'admin') {
  const calls: [string, Record<string, unknown>][] = [
    ['recompute_exam_total', { p_attempt_id: rowIds(1).examAttempt }],
    ['claim_theory_answers', { p_attempt_id: rowIds(1).examAttempt }],
    ['save_theory_mark', { p_answer_id: rowIds(1).examAnswer, p_marks: 0, p_borderline: false, p_safeguarding: false, p_notes: {} }],
    ['theory_marking_due', { p_limit: 1 }],
    ['kick_theory_marking', {}],
    // BL-17 (D-80): the abandoned-paper sweep is for the server only too.
    ['abandoned_exam_papers', { p_limit: 1 }],
    ['kick_abandoned_exams', {}],
  ];
  for (const [fn, args] of calls) {
    const { data, error } = await client.rpc(fn, args);
    check(`${who} cannot run ${fn} (permission denied)`, error?.code === '42501', error ? `${error.code}: ${error.message}` : `returned ${JSON.stringify(data)}`);
  }
  const approve = await client.rpc('approve_exam_mark', { p_answer_id: rowIds(1).examAnswer, p_marks: 0 });
  if (role === 'admin') {
    check(`${who} passes the approve_exam_mark role check (55000: not borderline)`, approve.error?.code === '55000' || approve.error?.code === '22023', JSON.stringify(approve.error ?? approve.data));
  } else {
    check(`${who} cannot approve a mark (permission denied)`, approve.error?.code === '42501', JSON.stringify(approve.error ?? approve.data));
  }
  const status = await client.rpc('exam_marking_status', { p_attempt_id: rowIds(2).examAttempt });
  if (role === 'anon') check(`${who} cannot read a marking status (permission denied)`, status.error?.code === '42501', JSON.stringify(status.error ?? status.data));
  else check(`${who} reads nothing from P2's marking status`, !status.error && status.data === null, JSON.stringify(status.error ?? status.data));
}

/**
 * S31 (D-69): results are read only through get_exam_results, by the pupil
 * whose paper it is; the helpers behind it are for the server only.
 */
async function resultsChecks(who: string, client: SupabaseClient, role: 'anon' | 'pupil' | 'teacher' | 'admin') {
  const calls: [string, Record<string, unknown>][] = [
    ['exam_result_items', { p_attempt_id: rowIds(2).examAttempt }],
    ['exam_weak_segments', { p_attempt_id: rowIds(2).examAttempt }],
    ['segments_worked_on', { p_pupil: P1, p_topic: P1, p_from: '2026-01-01T00:00:00Z', p_to: '2026-12-31T00:00:00Z' }],
    ['exam_sittings_done', { p_pupil: P1, p_topic: P1 }],
  ];
  for (const [fn, args] of calls) {
    const { data, error } = await client.rpc(fn, args);
    check(`${who} cannot run ${fn} (permission denied)`, error?.code === '42501', error ? `${error.code}: ${error.message}` : `returned ${JSON.stringify(data)}`);
  }
  const res = await client.rpc('get_exam_results', { p_attempt_id: rowIds(2).examAttempt });
  const weak = await client.rpc('exam_revision_segments');
  const latest = await client.rpc('latest_exam_attempt', { p_topic_code: CONTENT.topicCode });
  if (role === 'anon') {
    check(`${who} cannot read results, revision parts or the latest paper (permission denied)`, res.error?.code === '42501' && weak.error?.code === '42501' && latest.error?.code === '42501', JSON.stringify([res.error, weak.error, latest.error]));
  } else {
    check(`${who} reads nothing from P2's results`, !res.error && res.data === null, JSON.stringify(res.error ?? res.data));
    check(`${who} gets no revision parts or latest paper of P2's`, !weak.error && !latest.error && latest.data !== rowIds(2).examAttempt, JSON.stringify([weak.error, latest.data]));
  }
}

/** S29 (D-67): the exam is started, answered and handed in through the server only. */
async function examFunctionChecks() {
  const anon = newClient();
  const calls: [string, Record<string, unknown>][] = [
    ['start_exam', { p_topic_code: CONTENT.topicCode }],
    ['exam_outline', { p_topic_code: CONTENT.topicCode }],
    ['server_time', {}],
    ['save_exam_answer', { p_attempt_id: P1, p_item_id: P1, p_answer: null, p_option: 0 }],
  ];
  for (const [fn, args] of calls) {
    const { data, error } = await anon.rpc(fn, args);
    check(`anon cannot run ${fn} (permission denied)`, error?.code === '42501', error ? `${error.code}: ${error.message}` : `returned ${JSON.stringify(data)}`);
  }
  const p3 = await signIn(USERS.p3);
  const noConsent = await p3.rpc('start_exam', { p_topic_code: CONTENT.topicCode });
  check('P3 (no consent) cannot start an exam', noConsent.error?.code === '42501', JSON.stringify(noConsent.error ?? noConsent.data));
  const p1 = await signIn(USERS.p1);
  const answer = await p1.from('exam_answers').insert({ attempt_id: rowIds(1).examAttempt, item_id: CONTENT.objectiveItemId, pupil_id: P1, answer_option: 0 });
  check('P1 cannot insert an exam answer directly (save_exam_answer only)', !!answer.error, 'insert was accepted');
  const handIn = await p1.from('exam_attempts').update({ submitted_at: new Date().toISOString() }).eq('id', rowIds(1).examAttempt).select('id');
  check('P1 cannot hand in by updating the attempt (submit-exam only)', !!handIn.error || (handIn.data ?? []).length === 0, JSON.stringify(handIn.data));
}

// Seeded owners per pupil table, so "sees only" knows which test pupils have rows.
const OWNERS: Record<(typeof PUPIL_TABLES)[number], string[]> = {
  // P3 has no profile and no consent, on purpose (seedDev: the new pupil).
  profiles: [P1, P2, P4],
  consents: [P1, P2, P4],
  attempts: PUPIL_IDS,
  segment_status: PUPIL_IDS,
  overview_responses: PUPIL_IDS,
  exam_attempts: [P1, P2, P4],
  exam_answers: [P1, P2, P4],
  mastery: [P1, P2, P4],
};

async function anonChecks() {
  section('anon (not signed in)');
  const anon = newClient();
  for (const table of ALL_TABLES) {
    const { data, error } = await anon.from(table).select('*').limit(1);
    check(`anon reads nothing from ${table}`, (data ?? []).length === 0, error ? undefined : `got ${(data ?? []).length} rows`);
  }
  const items = await anon.rpc('get_exam_items', { p_attempt_id: r1.examAttempt });
  check('anon cannot call get_exam_items', items.error !== null || (items.data ?? []).length === 0);
  const review = await anon.rpc('get_exam_review', { p_attempt_id: r1.examAttempt });
  check('anon cannot call get_exam_review', review.error !== null || (review.data ?? []).length === 0);
  // S33 (D-71): the re-check functions.
  const due = await anon.rpc('recheck_due');
  check('anon cannot call recheck_due', due.error !== null || (due.data ?? []).length === 0);
  const rItems = await anon.rpc('get_recheck_items', { p_topic_code: 'B7-MATERIALS' });
  check('anon cannot call get_recheck_items', rItems.error !== null || (rItems.data ?? []).length === 0);
}

async function pupilChecks(admin: SupabaseClient) {
  section('P1 (TEST-P1, Test Basic 7A)');
  const p1 = await signIn(USERS.p1);

  await seesOnly(p1, 'P1', 'pupils', 'id', PUPIL_IDS, [P1], 'pupil');
  for (const table of PUPIL_TABLES) {
    await seesOnly(p1, 'P1', table, 'pupil_id', PUPIL_IDS, OWNERS[table].includes(P1) ? [P1] : [], table);
  }
  for (const table of PUPIL_TABLES) {
    await seesNothing(p1, `P1 cannot read P2's ${table}`, table, 'pupil_id', [P2]);
  }
  await seesNothing(p1, "P1 cannot read P2's pupil row", 'pupils', 'id', [P2]);
  await seesNothing(p1, 'P1 cannot read the pupil in 7B', 'pupils', 'id', [P4]);
  await seesOnly(p1, 'P1', 'classes', 'id', [CLASSES.A.id, CLASSES.B.id], [CLASSES.A.id], 'class');
  await seesNothing(p1, 'P1 cannot read staff rows', 'staff', 'id', Object.values(STAFF).map((s) => s.id));

  // S15 (D-44): topics the teacher set. Own class only, read only.
  await seesOnly(p1, 'P1', 'class_topics', 'class_id', [CLASSES.A.id, CLASSES.B.id], [CLASSES.A.id], 'class_topics (own class)');
  await insertRefused(p1, 'P1 cannot set a topic for their class', 'class_topics', { class_id: CLASSES.A.id, topic_id: CONTENT.topicId });
  const p1Delete = await p1.from('class_topics').delete().eq('class_id', CLASSES.A.id).select('class_id');
  check('P1 cannot remove a topic from their class', p1Delete.error !== null || (p1Delete.data ?? []).length === 0,
    `${(p1Delete.data ?? []).length} row(s) deleted`);

  // Flags and the AI log: not even their own (P1 has one of each).
  await seesNothing(p1, 'P1 cannot read flags, not even their own', 'flags', 'pupil_id', PUPIL_IDS);
  await seesNothing(p1, 'P1 cannot read ai_calls, not even their own', 'ai_calls', 'pupil_id', PUPIL_IDS);
  const settings = await p1.from('app_settings').select('id');
  check('P1 cannot read app_settings', (settings.data ?? []).length === 0);

  // PIN fields.
  await columnRefused(p1, 'P1 cannot read pin_hash, not even their own', 'pupils', 'pin_hash', 'id', [P1]);
  await columnRefused(p1, 'P1 cannot read failed_pin_count or locked_until', 'pupils', 'failed_pin_count, locked_until', 'id', [P1]);

  // Exam answers.
  await seesNothing(p1, 'P1 cannot read exam_items directly', 'exam_items', 'paper_id', [CONTENT.paperId]);
  await seesNothing(p1, 'P1 cannot read exam correct options or scheme points (exam_item_keys)', 'exam_item_keys', 'item_id',
    [CONTENT.objectiveItemId, CONTENT.theoryItemId]);
  const items = await p1.rpc('get_exam_items', { p_attempt_id: r1.examAttempt });
  const itemRows = (items.data ?? []) as Record<string, unknown>[];
  check('P1 gets the questions of their own open attempt', !items.error && itemRows.length === 2, items.error?.message);
  check('Those questions carry no correct option, scheme points or suggested answer',
    itemRows.every((r) => !('correct_option' in r) && !('scheme_points' in r) && !('suggested_answer' in r)));
  const review = await p1.rpc('get_exam_review', { p_attempt_id: r1.examAttempt });
  check('P1 gets no answer key before submitting', (review.data ?? []).length === 0, review.error?.message);
  const otherItems = await p1.rpc('get_exam_items', { p_attempt_id: r2.examAttempt });
  check("P1 gets no questions through P2's attempt", (otherItems.data ?? []).length === 0);
  const otherReview = await p1.rpc('get_exam_review', { p_attempt_id: r2.examAttempt });
  check("P1 gets no answer key through P2's attempt", (otherReview.data ?? []).length === 0);

  // S33 (D-71): the re-check key is staff only; pupils get items only through get_recheck_items, with mastery.
  const recheckRows = await p1.from('recheck_items').select('id, accepted_answers').limit(5);
  check('P1 cannot read recheck_items (the re-check key)', (recheckRows.data ?? []).length === 0, recheckRows.error?.message);
  const noMastery = await p1.rpc('get_recheck_items', { p_topic_code: 'B7-MATERIALS' });
  check('P1 gets no re-check items without mastery in that topic', !noMastery.error && (noMastery.data ?? []).length === 0, noMastery.error?.message);
  await insertRefused(p1, 'P1 cannot write a re-check answer directly', 'recheck_answers', {
    id: '00000000-0000-4000-8000-00000000aa01', pupil_id: P1,
  });
  for (const fn of ['finish_recheck', 'dev_make_recheck_due', 'decide_mastery'] as const) {
    const args = fn === 'finish_recheck'
      ? { p_mastery_id: r1.mastery, p_due_at: new Date().toISOString(), p_passed: true, p_missed_segment_codes: [] }
      : fn === 'dev_make_recheck_due' ? { p_pupil_id: P1 } : { p_attempt_id: r1.examAttempt };
    const r = await p1.rpc(fn, args as never);
    check(`P1 cannot run ${fn}`, r.error !== null, JSON.stringify(r.data));
  }

  // Marks and progress: refused, then proven unchanged by the admin.
  await updateRefused(p1, 'P1 cannot set marks on their own exam answer', 'exam_answers', { marks_awarded: 5 }, 'id', r1.examAnswer);
  await updateRefused(p1, 'P1 cannot mark their own answer as approved', 'exam_answers', { approved_at: new Date().toISOString() }, 'id', r1.examAnswer);
  await updateRefused(p1, 'P1 cannot set a score on their own exam attempt', 'exam_attempts', { score: 100, max_score: 100 }, 'id', r1.examAttempt);
  await updateRefused(p1, 'P1 cannot change the AI verdict on their own attempt', 'attempts', { answer_verdict: 'yes', reasoning_verdict: 'yes' }, 'id', r1.attempt);
  await updateRefused(p1, 'P1 cannot mark their own segment complete', 'segment_status', { status: 'complete' }, 'pupil_id', P1);
  await updateRefused(p1, 'P1 cannot change their own mastery', 'mastery', { status: 'confirmed', exam_score: 100 }, 'pupil_id', P1);
  await updateRefused(p1, "P1 cannot change P2's profile", 'profiles', { interests: ['changed'] }, 'pupil_id', P2);
  // S14 (D-41): onboarding lets a pupil set their own name and class level,
  // within the rules. Everything else on their row stays out of reach.
  await updateRefused(p1, 'P1 cannot move themselves to another class', 'pupils', { class_id: CLASSES.B.id }, 'id', P1);
  await updateRefused(p1, 'P1 cannot change their own status', 'pupils', { status: 'suspended' }, 'id', P1);
  await updateRefused(p1, 'P1 cannot set a name with digits', 'pupils', { display_name: 'Ama 2' }, 'id', P1);
  await updateRefused(p1, 'P1 cannot set a name over 20 characters', 'pupils', { display_name: 'Abcdefghij Klmnopqrst' }, 'id', P1);
  await updateRefused(p1, 'P1 cannot set class level Basic 12', 'pupils', { class_level: 'Basic 12' }, 'id', P1);
  await updateRefused(p1, "P1 cannot change P2's name", 'pupils', { display_name: 'Changed' }, 'id', P2);
  const renamed = await p1.from('pupils').update({ display_name: 'Ama-Test', class_level: 'Basic 8' }).eq('id', P1).select('display_name, class_level');
  check('P1 can set their own name and class level (onboarding)',
    !renamed.error && renamed.data?.[0]?.display_name === 'Ama-Test' && renamed.data[0].class_level === 'Basic 8',
    JSON.stringify(renamed.data ?? renamed.error));
  const restored = await p1.from('pupils').update({ display_name: PUPILS.p1.name, class_level: 'Basic 7' }).eq('id', P1).select('id');
  check('P1 can set them back', !restored.error && (restored.data ?? []).length === 1, restored.error?.message);
  const finished = await p1.from('profiles').update({ onboarded_at: new Date().toISOString(), onboarding: { name_ms: 1 } }).eq('pupil_id', P1).select('pupil_id');
  check('P1 can record their own onboarding answers and finish', !finished.error && (finished.data ?? []).length === 1, finished.error?.message);
  await updateRefused(p1, "P1 cannot finish P2's onboarding", 'profiles', { onboarded_at: new Date().toISOString() }, 'pupil_id', P2);
  // S17 (D-49): the overview words are written only by ai-overview.
  await updateRefused(p1, 'P1 cannot set their own overview keywords', 'profiles', { overview_keywords: ['forged'] }, 'pupil_id', P1);
  await updateRefused(p1, 'P1 cannot set their own overview interests', 'profiles', { overview_interests: ['forged'] }, 'pupil_id', P1);
  await updateRefused(p1, 'P1 cannot set their own overview confusions', 'profiles', { overview_confusions: ['forged'] }, 'pupil_id', P1);
  await updateRefused(p1, 'P1 cannot write the AI result on their own overview answer', 'overview_responses', { ai_result: { keywords: ['forged'] } }, 'pupil_id', P1);
  await insertRefused(p1, 'P1 cannot write a flag', 'flags', { pupil_id: P1, kind: 'safeguarding' });
  await insertRefused(p1, 'P1 cannot write an AI call log row', 'ai_calls', { job: 'check', model: 'x', pupil_id: P1, ok: true });
  await insertRefused(p1, 'P1 cannot save an attempt with their own verdict', 'attempts', {
    pupil_id: P1, segment_id: CONTENT.segmentId, try_number: 2, input_mode: 'typed', answer: 'x', answer_verdict: 'yes', reasoning_verdict: 'yes',
  });
  await insertRefused(p1, 'P1 cannot save an attempt as P2', 'attempts', {
    pupil_id: P2, segment_id: CONTENT.segmentId, try_number: 2, input_mode: 'typed', answer: 'x',
  });
  // S20 (D-54): only save-attempt writes attempts, even with no verdict.
  await insertRefused(p1, 'P1 cannot insert any attempt directly, even their own with no verdict', 'attempts', {
    pupil_id: P1, segment_id: CONTENT.segmentId, try_number: 2, input_mode: 'typed', answer: 'x',
  });
  await seesNothing(p1, 'P1 cannot read check_results, not even their own', 'check_results', 'pupil_id', PUPIL_IDS);
  const round = await p1.rpc('start_segment_round', { p_segment_id: CONTENT.segmentId, p_round: 5 });
  check('P1 cannot jump to a later round', round.error !== null, JSON.stringify(round.data));
  // BL-15 control: with consent, P1 may still save their own overview answer.
  const own = await p1.from('overview_responses').insert({ pupil_id: P1, topic_id: CONTENT.topicId, skipped: true }).select('id');
  check('P1 (consent) can still save their own overview answer', !own.error && (own.data ?? []).length === 1, own.error?.message);
  if (own.data?.[0]?.id) await admin.from('overview_responses').delete().eq('id', own.data[0].id);

  const answer = await admin.from('exam_answers').select('marks_awarded, approved_at').eq('id', r1.examAnswer).single();
  check("Admin confirms P1's marks did not change", Number(answer.data?.marks_awarded) === 0 && answer.data?.approved_at === null,
    JSON.stringify(answer.data ?? answer.error));
  const attempt = await admin.from('exam_attempts').select('score, status').eq('id', r1.examAttempt).single();
  check("Admin confirms P1's exam score did not change", attempt.data?.score === null && attempt.data?.status === 'in_progress',
    JSON.stringify(attempt.data ?? attempt.error));
  const verdict = await admin.from('attempts').select('answer_verdict').eq('id', r1.attempt).single();
  check("Admin confirms P1's AI verdict did not change", verdict.data?.answer_verdict === 'no', JSON.stringify(verdict.data ?? verdict.error));
  const status = await admin.from('segment_status').select('status, tries_used').eq('pupil_id', P1).eq('segment_id', CONTENT.segmentId).single();
  check("Admin confirms P1's segment is still in progress", status.data?.status === 'in_progress' && status.data?.tries_used === 1,
    JSON.stringify(status.data ?? status.error));
  const name = await admin.from('pupils').select('display_name, class_level, class_id, status').eq('id', P1).single();
  check("Admin confirms P1's row is back as seeded: name, class level, class and status",
    name.data?.display_name === PUPILS.p1.name && name.data.class_level === 'Basic 7' && name.data.class_id === PUPILS.p1.classId && name.data.status === 'active',
    JSON.stringify(name.data ?? name.error));
  const p2Name = await admin.from('pupils').select('display_name').eq('id', P2).single();
  check("Admin confirms P2's name did not change", p2Name.data?.display_name === PUPILS.p2.name, JSON.stringify(p2Name.data ?? p2Name.error));

  for (const key of ['p2', 'p3', 'p4'] as const) {
    const pupil = PUPILS[key];
    section(`${pupil.user.label}`);
    const client = await signIn(pupil.user);
    await seesOnly(client, pupil.user.label, 'pupils', 'id', PUPIL_IDS, [pupil.id], 'pupil');
    await seesOnly(client, pupil.user.label, 'attempts', 'pupil_id', PUPIL_IDS, [pupil.id], 'attempts');
    await seesOnly(client, pupil.user.label, 'consents', 'pupil_id', PUPIL_IDS, OWNERS.consents.includes(pupil.id) ? [pupil.id] : [], 'consents');
    await seesNothing(client, `${pupil.user.label} cannot read P1's profile`, 'profiles', 'pupil_id', [P1]);
    await seesNothing(client, `${pupil.user.label} cannot read flags`, 'flags', 'pupil_id', PUPIL_IDS);
    if (key === 'p3') {
      // BL-15 (S20): no consent, no lesson rows, even through the API directly.
      await insertRefused(client, 'P3 (no consent) cannot save an overview answer', 'overview_responses', {
        pupil_id: pupil.id, topic_id: CONTENT.topicId, skipped: true,
      });
      await insertRefused(client, 'P3 (no consent) cannot start an exam attempt', 'exam_attempts', {
        pupil_id: pupil.id, paper_id: CONTENT.paperId,
      });
      const round = await client.rpc('start_segment_round', { p_segment_id: CONTENT.segmentId, p_round: 1 });
      check('P3 (no consent) cannot start a segment round', round.error?.code === '42501', JSON.stringify(round.error ?? round.data));
    }
  }
}

async function teacherChecks(admin: SupabaseClient) {
  section('Teacher of Test Basic 7A');
  const t7a = await signIn(USERS.teacher7A);
  await seesOnly(t7a, 'Teacher 7A', 'pupils', 'id', PUPIL_IDS, CLASS_7A_PUPIL_IDS, 'pupil (P1 to P3, not P4)');
  for (const table of PUPIL_TABLES) {
    await seesOnly(t7a, 'Teacher 7A', table, 'pupil_id', PUPIL_IDS, OWNERS[table].filter((p) => CLASS_7A_PUPIL_IDS.includes(p)), table);
  }
  // S35 (D-73): a teacher reads flags only when an admin allows it, and then only their own class's.
  await seesNothing(t7a, 'Teacher 7A reads no flags until an admin allows it', 'flags', 'pupil_id', PUPIL_IDS);
  const selfAllow = await t7a.from('staff').update({ can_read_flags: true }).eq('id', STAFF.teacher7A.id).select('id');
  check('Teacher 7A cannot allow themselves to read flags', !!selfAllow.error || (selfAllow.data ?? []).length === 0, JSON.stringify(selfAllow.data));
  const allow = await admin.from('staff').update({ can_read_flags: true }).eq('id', STAFF.teacher7A.id).select('id');
  check('Admin allows Teacher 7A to read flags', !allow.error && (allow.data ?? []).length === 1, allow.error?.message);
  await seesOnly(t7a, 'Teacher 7A (allowed)', 'flags', 'pupil_id', PUPIL_IDS, [P1, P2], 'flags');
  await seesNothing(t7a, "Teacher 7A (allowed) still cannot read P4's flags", 'flags', 'pupil_id', [P4]);
  const disallow = await admin.from('staff').update({ can_read_flags: false }).eq('id', STAFF.teacher7A.id).select('id');
  check('Admin switches it off again', !disallow.error && (disallow.data ?? []).length === 1, disallow.error?.message);
  await seesNothing(t7a, 'Teacher 7A reads no flags once it is switched off', 'flags', 'pupil_id', PUPIL_IDS);
  await seesNothing(t7a, 'Teacher 7A cannot read P4 at all', 'pupils', 'id', [P4]);
  await seesOnly(t7a, 'Teacher 7A', 'classes', 'id', [CLASSES.A.id, CLASSES.B.id], [CLASSES.A.id], 'class');
  await seesOnly(t7a, 'Teacher 7A', 'staff', 'id', Object.values(STAFF).map((s) => s.id), [STAFF.teacher7A.id], 'staff');
  await seesNothing(t7a, 'Teacher 7A cannot read ai_calls', 'ai_calls', 'pupil_id', PUPIL_IDS);
  await seesNothing(t7a, 'Teacher 7A cannot read the exam answer key', 'exam_item_keys', 'item_id', [CONTENT.objectiveItemId, CONTENT.theoryItemId]);
  await columnRefused(t7a, 'Teacher 7A cannot read pin_hash', 'pupils', 'pin_hash', 'id', CLASS_7A_PUPIL_IDS);
  await updateRefused(t7a, 'Teacher 7A cannot move P1 to another class', 'pupils', { class_id: CLASSES.B.id }, 'id', P1);
  await updateRefused(t7a, "Teacher 7A cannot change P1's onboarding answers", 'profiles', { interests: ['music'], onboarded_at: null }, 'pupil_id', P1);
  await updateRefused(t7a, 'Teacher 7A cannot clear a flag (admin job)', 'flags', { cleared_at: new Date().toISOString() }, 'id', r1.flag);

  // S15 (D-44): class_topics. The admin removes 7B's row first, so a refused
  // insert for 7B is refused by RLS, not by the primary key.
  await seesOnly(t7a, 'Teacher 7A', 'class_topics', 'class_id', [CLASSES.A.id, CLASSES.B.id], [CLASSES.A.id], 'class_topics');
  const testRow = (classId: string) => ({ class_id: classId, topic_id: CONTENT.topicId });
  const removed = await t7a.from('class_topics').delete().match(testRow(CLASSES.A.id)).select('class_id');
  check('Teacher 7A can remove a topic from 7A', !removed.error && (removed.data ?? []).length === 1, removed.error?.message ?? `${(removed.data ?? []).length} rows`);
  await insertRefused(t7a, 'Teacher 7A cannot set a topic in the name of another teacher', 'class_topics',
    { ...testRow(CLASSES.A.id), set_by: STAFF.teacher7B.id });
  const added = await t7a.from('class_topics').insert(testRow(CLASSES.A.id)).select('set_by');
  check('Teacher 7A can set a topic for 7A, recorded as set by them',
    !added.error && added.data?.[0]?.set_by === STAFF.teacher7A.id, JSON.stringify(added.data ?? added.error));
  const adminRemoved = await admin.from('class_topics').delete().match(testRow(CLASSES.B.id)).select('class_id');
  check("Admin can remove 7B's topic", !adminRemoved.error && (adminRemoved.data ?? []).length === 1, adminRemoved.error?.message);
  await insertRefused(t7a, 'Teacher 7A cannot set a topic for 7B', 'class_topics', testRow(CLASSES.B.id));
  const adminAdded = await admin.from('class_topics').insert({ ...testRow(CLASSES.B.id), set_by: STAFF.teacher7B.id }).select('class_id');
  check("Admin can set 7B's topic back", !adminAdded.error && (adminAdded.data ?? []).length === 1, adminAdded.error?.message);
  const t7aDeleteB = await t7a.from('class_topics').delete().eq('class_id', CLASSES.B.id).select('class_id');
  check('Teacher 7A cannot remove a topic from 7B', t7aDeleteB.error !== null || (t7aDeleteB.data ?? []).length === 0,
    `${(t7aDeleteB.data ?? []).length} row(s) deleted`);

  section('Teacher of Test Basic 7B');
  const t7b = await signIn(USERS.teacher7B);
  await seesOnly(t7b, 'Teacher 7B', 'pupils', 'id', PUPIL_IDS, [P4], 'pupil (P4 only)');
  await seesOnly(t7b, 'Teacher 7B', 'attempts', 'pupil_id', PUPIL_IDS, [P4], 'attempts');
  await seesNothing(t7b, 'Teacher 7B reads no flags (not allowed)', 'flags', 'pupil_id', PUPIL_IDS);
  await seesOnly(t7b, 'Teacher 7B', 'class_topics', 'class_id', [CLASSES.A.id, CLASSES.B.id], [CLASSES.B.id], 'class_topics');
}

async function adminChecks(admin: SupabaseClient) {
  section('Admin (test-admin)');
  const staffIds = Object.values(STAFF).map((s) => s.id);
  const expected: { table: string; column: string; ids: string[]; count: number }[] = [
    { table: 'schools', column: 'id', ids: [SCHOOL.id], count: 1 },
    { table: 'staff', column: 'id', ids: staffIds, count: 3 },
    { table: 'classes', column: 'id', ids: [CLASSES.A.id, CLASSES.B.id], count: 2 },
    { table: 'pupils', column: 'id', ids: PUPIL_IDS, count: 4 },
    { table: 'profiles', column: 'pupil_id', ids: PUPIL_IDS, count: 3 },
    { table: 'consents', column: 'pupil_id', ids: PUPIL_IDS, count: 3 },
    { table: 'attempts', column: 'pupil_id', ids: PUPIL_IDS, count: 4 },
    { table: 'segment_status', column: 'pupil_id', ids: PUPIL_IDS, count: 4 },
    { table: 'overview_responses', column: 'pupil_id', ids: PUPIL_IDS, count: 4 },
    { table: 'exam_attempts', column: 'pupil_id', ids: PUPIL_IDS, count: 3 },
    { table: 'exam_answers', column: 'pupil_id', ids: PUPIL_IDS, count: 3 },
    { table: 'mastery', column: 'pupil_id', ids: PUPIL_IDS, count: 3 },
    { table: 'flags', column: 'pupil_id', ids: PUPIL_IDS, count: 3 },
    { table: 'ai_calls', column: 'pupil_id', ids: PUPIL_IDS, count: 3 },
    { table: 'topics', column: 'id', ids: [CONTENT.topicId], count: 1 },
    { table: 'segments', column: 'id', ids: [CONTENT.segmentId], count: 1 },
    { table: 'video_versions', column: 'id', ids: [CONTENT.videoVersionId], count: 1 },
    { table: 'check_items', column: 'id', ids: [CONTENT.checkItemId], count: 1 },
    { table: 'exam_papers', column: 'id', ids: [CONTENT.paperId], count: 1 },
    { table: 'exam_items', column: 'paper_id', ids: [CONTENT.paperId], count: 2 },
    { table: 'exam_item_keys', column: 'item_id', ids: [CONTENT.objectiveItemId, CONTENT.theoryItemId], count: 2 },
  ];
  for (const e of expected) {
    const { rows, error } = await read(admin, e.table, e.column, e.column, e.ids);
    check(`Admin sees all ${e.count} test ${e.table} rows`, !error && rows.length === e.count, error ?? `got ${rows.length}`);
  }
  const settings = await admin.from('app_settings').select('public_signup_enabled');
  check('Admin reads app_settings', !settings.error && (settings.data ?? []).length === 1, settings.error?.message);
  // Not even an admin reads PIN hashes through the API. Only the service role does.
  await columnRefused(admin, 'Admin cannot read pin_hash either (service role only)', 'pupils', 'pin_hash', 'id', PUPIL_IDS);
}

/**
 * S34 (D-72): the admin audit and the admin PIN functions. Only an admin reads
 * the audit or runs the functions; the audit holds column names, never values,
 * so no pupil name reaches it.
 */
async function adminShellChecks(who: string, client: SupabaseClient, isAdmin: boolean) {
  const audit = await client.from('admin_audit').select('id').limit(1);
  if (!isAdmin) check(`${who} reads nothing from admin_audit`, (audit.data ?? []).length === 0);
  const write = await client.from('admin_audit').insert({ action: 'classes.update', changed: [] });
  check(`${who} cannot write admin_audit`, write.error !== null, 'insert was accepted');
  if (!isAdmin) {
    const states = await client.rpc('admin_pin_states', { p_class_id: CLASSES.A.id });
    check(`${who} cannot call admin_pin_states`, states.error !== null, 'call was accepted');
    const reset = await client.rpc('admin_reset_pin', { p_pupil_id: P1 });
    check(`${who} cannot call admin_reset_pin`, reset.error !== null, 'call was accepted');
    const unlock = await client.rpc('admin_unlock_code', { p_pupil_id: P1 });
    check(`${who} cannot call admin_unlock_code`, unlock.error !== null, 'call was accepted');
    return;
  }

  // Admin: the dashboard's own reads (src/data/admin.ts), as written there.
  const classList = await client.from('classes').select('id, name, level, teacher_id, join_code, pupils(id)').in('id', [CLASSES.A.id, CLASSES.B.id]);
  check('Admin reads the Classes page list with pupil ids', !classList.error && (classList.data ?? []).length === 2, classList.error?.message);
  const pupilList = await client.from('pupils')
    .select('id, display_name, code, status, created_at, consents(id, method, given_at, form_ref, withdrawn_at)')
    .eq('class_id', CLASSES.A.id);
  check('Admin reads the Pupils page list with consents',
    !pupilList.error && sameSet((pupilList.data ?? []).map((r) => r.id), CLASS_7A_PUPIL_IDS), pupilList.error?.message);

  // Admin: PIN states for class 7A, without the hash.
  const states = await client.rpc('admin_pin_states', { p_class_id: CLASSES.A.id });
  const rows = (states.data ?? []) as Record<string, unknown>[];
  check('Admin reads PIN states for Test Basic 7A, no hash',
    !states.error && sameSet(rows.map((r) => r.pupil_id), CLASS_7A_PUPIL_IDS) && rows.every((r) => typeof r.has_pin === 'boolean' && !('pin_hash' in r)),
    states.error?.message ?? JSON.stringify(rows));

  const since = new Date(Date.now() - 60_000).toISOString();
  const unlock = await client.rpc('admin_unlock_code', { p_pupil_id: P1 });
  check('Admin unlocks a code', !unlock.error && unlock.data === true, unlock.error?.message);

  // A throwaway pupil for reset and the audit, deleted again at the end.
  const code = generatePupilCode((n) => new Uint8Array(randomBytes(n)));
  const made = await client.from('pupils')
    .insert({ class_id: CLASSES.A.id, display_name: 'Auditcheck Name', code, signed_up_by: 'admin' })
    .select('id').single();
  check('Admin adds a pupil', !made.error && !!made.data, made.error?.message);
  const tempId = (made.data as { id: string } | null)?.id;
  if (tempId) {
    const reset = await client.rpc('admin_reset_pin', { p_pupil_id: tempId });
    check('Admin resets a PIN', !reset.error && reset.data === true, reset.error?.message);
    const renamed = await client.from('pupils').update({ display_name: 'Auditcheck Other' }).eq('id', tempId);
    check('Admin renames the pupil', !renamed.error, renamed.error?.message);
    const consent = await client.from('consents')
      .insert({ pupil_id: tempId, method: 'paper', recorded_by: STAFF.admin.id, given_at: new Date().toISOString(), form_ref: 'AUDIT-FORM' });
    check('Admin records a paper consent', !consent.error, consent.error?.message);
    const withdrawn = await client.from('consents').update({ withdrawn_at: new Date().toISOString() }).eq('pupil_id', tempId).is('withdrawn_at', null);
    check('Admin withdraws the consent', !withdrawn.error, withdrawn.error?.message);

    const log = await client.from('admin_audit').select('staff_id, action, target_id, changed, at').gte('at', since);
    const lines = (log.data ?? []) as { staff_id: string; action: string; target_id: string; changed: string[] }[];
    const has = (action: string, target: string) => lines.some((l) => l.action === action && l.target_id === target && l.staff_id === STAFF.admin.id);
    check('Audit has the unlock, by the admin', has('pupils.unlock_code', P1), JSON.stringify(lines));
    check('Audit has the new pupil, the reset, the rename, the consent and the withdrawal',
      has('pupils.insert', tempId) && has('pupils.reset_pin', tempId) && has('pupils.update', tempId)
        && lines.some((l) => l.action === 'consents.insert') && lines.some((l) => l.action === 'consents.update'),
      JSON.stringify(lines.map((l) => l.action)));
    const rename = lines.find((l) => l.action === 'pupils.update' && l.target_id === tempId);
    check('The rename names the column only', JSON.stringify(rename?.changed) === JSON.stringify(['display_name']), JSON.stringify(rename));
    const text = JSON.stringify(lines);
    check('No pupil text in the audit (no names, no form reference)', !/Auditcheck|AUDIT-FORM/.test(text));
    const reread = await client.from('pupils').select('id').eq('id', tempId);
    check('The reset pupil is still there', (reread.data ?? []).length === 1);
    const gone = await client.from('pupils').delete().eq('id', tempId);
    check('Admin deletes the throwaway pupil', !gone.error, gone.error?.message);
  }
}

/**
 * S35 (D-73): the flags page functions are for admins only. The admin checks
 * use throwaway flags (no safeguarding flag, which would send a real alert
 * email), and delete them again.
 */
async function adminFlagsChecks(who: string, client: SupabaseClient, isAdmin: boolean) {
  const list = await client.rpc('admin_flag_list');
  const decide = await client.rpc('admin_decide_flag', { p_flag_id: rowIds(1).flag, p_action: 'agree', p_note: 'RLS check' });
  const review = await client.rpc('admin_review_theory', { p_answer_id: rowIds(1).examAnswer, p_points: [0] });
  if (!isAdmin) {
    check(`${who} cannot call admin_flag_list`, list.error !== null, 'call was accepted');
    check(`${who} cannot call admin_decide_flag`, decide.error !== null, 'call was accepted');
    check(`${who} cannot call admin_review_theory`, review.error !== null, 'call was accepted');
    return;
  }
  const rows = (list.data ?? []) as { id: string; pupil_name: string; class_name: string | null }[];
  const seeded = rows.filter((r) => [1, 2, 4].some((n) => r.id === rowIds(n).flag));
  check('Admin lists every seeded flag with the pupil name and class', !list.error && seeded.length === 3 && seeded.every((r) => r.pupil_name && r.class_name),
    list.error?.message ?? JSON.stringify(seeded));
  check('Admin cannot approve marks on an objective answer', review.error?.code === '22023', review.error?.message ?? 'accepted');

  // Throwaway flags for P1, deleted at the end.
  const made = await client.from('flags').insert([
    { pupil_id: P1, kind: 'stalled', segment_id: CONTENT.segmentId, note: 'RLS throwaway' },
    { pupil_id: P1, kind: 'borderline', segment_id: CONTENT.segmentId, note: 'RLS throwaway' },
  ]).select('id, kind');
  const made2 = (made.data ?? []) as { id: string; kind: string }[];
  const stalled = made2.find((f) => f.kind === 'stalled')?.id;
  const borderline = made2.find((f) => f.kind === 'borderline')?.id;
  check('Admin makes two throwaway flags', !made.error && !!stalled && !!borderline, made.error?.message);
  if (stalled && borderline) {
    const wrong = await client.rpc('admin_decide_flag', { p_flag_id: stalled, p_action: 'agree', p_note: 'x' });
    check('A stalled flag refuses "agree"', wrong.error?.code === '22023', wrong.error?.message ?? 'accepted');
    const empty = await client.rpc('admin_decide_flag', { p_flag_id: borderline, p_action: 'agree', p_note: '   ' });
    check('A decision with no note is refused', empty.error?.code === '22023', empty.error?.message ?? 'accepted');
    const fix = await client.rpc('admin_decide_flag', { p_flag_id: stalled, p_action: 'content_fix', p_note: 'Version B confuses melting and dissolving.' });
    const agree = await client.rpc('admin_decide_flag', { p_flag_id: borderline, p_action: 'disagree', p_note: 'The reason was sound.' });
    check('Admin decides both', !fix.error && !agree.error, fix.error?.message ?? agree.error?.message);
    const after = await client.from('flags').select('id, admin_action, admin_note, decided_by, cleared_at').in('id', [stalled, borderline]);
    const byId = new Map(((after.data ?? []) as { id: string; admin_action: string; admin_note: string; decided_by: string; cleared_at: string | null }[]).map((r) => [r.id, r]));
    check('The stalled flag keeps its decision and stays open until the pupil completes the segment (FR-26)',
      byId.get(stalled)?.admin_action === 'content_fix' && byId.get(stalled)?.cleared_at === null && byId.get(stalled)?.decided_by === STAFF.admin.id,
      JSON.stringify(byId.get(stalled)));
    check('The borderline check is closed as "disagree"', byId.get(borderline)?.admin_action === 'disagree' && byId.get(borderline)?.cleared_at !== null,
      JSON.stringify(byId.get(borderline)));
    const audit = await client.from('admin_audit').select('action, target_id, changed').in('target_id', [stalled, borderline]);
    const lines = (audit.data ?? []) as { action: string; changed: string[] }[];
    check('The decisions are in the audit, column names only',
      lines.filter((l) => l.action === 'flags.update').length === 2 && !JSON.stringify(lines).includes('melting'),
      JSON.stringify(lines));
    const gone = await client.from('flags').delete().in('id', [stalled, borderline]);
    check('Admin deletes the throwaway flags', !gone.error, gone.error?.message);
  }
}

/**
 * S36 (D-74): the progress views read through RLS (security_invoker) and need
 * a staff row. An admin reads every test pupil, a teacher only their class,
 * a pupil and anon nothing (not even their own row).
 */
async function progressViewChecks(who: string, client: SupabaseClient, expected: string[]) {
  const classIds = [CLASSES.A.id, CLASSES.B.id];
  const expectedClasses = [...new Set(PUPILS_LIST_CLASS(expected))];
  if (expected.length === 0) {
    // D-75: anon is refused outright (no grant), a pupil gets no rows. Either is "nothing".
    await seesNothing(client, `${who} reads no progress rows`, 'admin_progress', 'pupil_id', PUPIL_IDS);
    await seesNothing(client, `${who} reads no exam sittings`, 'admin_exam_sittings', 'pupil_id', PUPIL_IDS);
    await seesNothing(client, `${who} reads no stall counts`, 'admin_stall_counts', 'class_id', classIds);
    await seesNothing(client, `${who} reads no pilot measures`, 'admin_pilot_measures', 'class_id', classIds);
    return;
  }
  await seesOnly(client, who, 'admin_progress', 'pupil_id', PUPIL_IDS, expected, 'progress');
  // The seeded exam attempts are not handed in, so no role sees a sitting; npm run try:progress covers a handed-in one.
  if (expected.length === 0) await seesNothing(client, `${who} reads no exam sittings`, 'admin_exam_sittings', 'pupil_id', PUPIL_IDS);
  await seesOnly(client, who, 'admin_stall_counts', 'class_id', classIds, expectedClasses, 'stall count');
  await seesOnly(client, who, 'admin_pilot_measures', 'class_id', classIds, expectedClasses, 'pilot measure');
}
const PUPILS_LIST_CLASS = (ids: string[]) => Object.values(PUPILS).filter((p) => ids.includes(p.id)).map((p) => p.classId);

/**
 * S37 (D-75): dashboard privacy. For every table, the column that holds the
 * test rows, all test ids in scope, and one row the 7A teacher can usually see
 * (so a refused update or delete is refused for a row in reach, not one that
 * was invisible anyway). class_topics is left out: D-44 lets a teacher set
 * topics for their own class, proven in the S15 lines above.
 */
const TEACHER_WRITE_SCOPE: Record<string, { column: string; ids: (string | boolean)[]; target: string | boolean; serviceOnly?: true }> = {
  schools: { column: 'id', ids: [SCHOOL.id], target: SCHOOL.id },
  staff: { column: 'id', ids: Object.values(STAFF).map((s) => s.id), target: STAFF.teacher7A.id },
  classes: { column: 'id', ids: [CLASSES.A.id, CLASSES.B.id], target: CLASSES.A.id },
  pupils: { column: 'id', ids: PUPIL_IDS, target: P1 },
  consents: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  app_settings: { column: 'id', ids: [true], target: true },
  profiles: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  topics: { column: 'id', ids: [CONTENT.topicId], target: CONTENT.topicId },
  segments: { column: 'id', ids: [CONTENT.segmentId], target: CONTENT.segmentId },
  video_versions: { column: 'id', ids: [CONTENT.videoVersionId], target: CONTENT.videoVersionId },
  check_items: { column: 'id', ids: [CONTENT.checkItemId], target: CONTENT.checkItemId },
  worked_examples: { column: 'segment_id', ids: [CONTENT.segmentId], target: CONTENT.segmentId },
  exam_papers: { column: 'id', ids: [CONTENT.paperId], target: CONTENT.paperId },
  exam_items: { column: 'paper_id', ids: [CONTENT.paperId], target: CONTENT.paperId },
  exam_item_keys: { column: 'item_id', ids: [CONTENT.objectiveItemId, CONTENT.theoryItemId], target: CONTENT.objectiveItemId },
  recheck_items: { column: 'segment_id', ids: [CONTENT.segmentId], target: CONTENT.segmentId },
  overview_responses: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  attempts: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  segment_status: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  flags: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  exam_attempts: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  exam_answers: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  mastery: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  ai_calls: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  // No signed-in role has any grant on these two, the admin included.
  signin_rate: { column: 'key', ids: ['0'.repeat(64)], target: '0'.repeat(64), serviceOnly: true },
  check_results: { column: 'pupil_id', ids: PUPIL_IDS, target: P1, serviceOnly: true },
  recheck_answers: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  admin_audit: { column: 'staff_id', ids: Object.values(STAFF).map((s) => s.id), target: STAFF.admin.id },
  // S38 (D-76): only the exam functions write reservations.
  exam_reservations: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  // S39 (D-77): only report_unsaved_exam writes these.
  exam_unsaved_papers: { column: 'pupil_id', ids: PUPIL_IDS, target: P1 },
  safeguarding_alerts: { column: 'flag_id', ids: [r1.flag, r2.flag, r4.flag], target: r1.flag },
};

/** Every admin-only function the dashboard uses, with harmless arguments. */
const ADMIN_FUNCTIONS: [string, Record<string, unknown>][] = [
  ['admin_flag_list', {}],
  ['admin_decide_flag', { p_flag_id: r1.flag, p_action: 'agree', p_note: 'S37 privacy check' }],
  ['admin_review_theory', { p_answer_id: r1.examAnswer, p_points: [0] }],
  ['approve_exam_mark', { p_answer_id: r1.examAnswer, p_marks: 0 }],
  ['admin_pin_states', { p_class_id: CLASSES.B.id }],
  ['admin_reset_pin', { p_pupil_id: P4 }],
  ['admin_unlock_code', { p_pupil_id: P4 }],
];

/** The dashboard's views: counts per pupil, class and day. */
const ADMIN_VIEWS: [string, string, (string | boolean)[]][] = [
  ['admin_progress', 'pupil_id', PUPIL_IDS],
  ['admin_exam_sittings', 'pupil_id', PUPIL_IDS],
  ['admin_stall_counts', 'class_id', [CLASSES.A.id, CLASSES.B.id]],
  ['admin_pilot_measures', 'class_id', [CLASSES.A.id, CLASSES.B.id]],
];

async function testRowCounts(admin: SupabaseClient): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const [table, s] of Object.entries(TEACHER_WRITE_SCOPE)) {
    const { count, error } = await admin.from(table).select(s.column, { count: 'exact', head: true }).in(s.column, s.ids);
    // -1 refused by the database, -2 lost on the network (never a pass).
    counts[table] = isNetworkError(error) ? -2 : error ? -1 : (count ?? 0);
  }
  return counts;
}

/** Nothing came back, and not because the connection dropped. */
function readsNone(name: string, res: { data: unknown[] | null; error: { code?: string; message?: string } | null }) {
  const n = (res.data ?? []).length;
  check(name, n === 0 && !isNetworkError(res.error), isNetworkError(res.error) ? `network error: ${res.error?.message}` : `got ${n} rows`);
}

async function dashboardPrivacyChecks(admin: SupabaseClient) {
  const t7a = await signIn(USERS.teacher7A);

  // 1. Teacher of 7A: no 7B progress, no flags, no AI log, no usage, no audit, no settings.
  await seesNothing(t7a, 'Teacher 7A reads no 7B progress row', 'admin_progress', 'pupil_id', [P4]);
  await seesNothing(t7a, 'Teacher 7A reads no 7B stall counts', 'admin_stall_counts', 'class_id', [CLASSES.B.id]);
  await seesNothing(t7a, 'Teacher 7A reads no 7B pilot measures', 'admin_pilot_measures', 'class_id', [CLASSES.B.id]);
  await seesNothing(t7a, 'Teacher 7A reads no 7B exam sittings', 'admin_exam_sittings', 'pupil_id', [P4]);
  await seesNothing(t7a, 'Teacher 7A reads no flags', 'flags', 'pupil_id', PUPIL_IDS);
  await seesNothing(t7a, 'Teacher 7A reads no ai_calls', 'ai_calls', 'pupil_id', PUPIL_IDS);
  readsNone('Teacher 7A reads no AI usage', await t7a.from('ai_usage_daily').select('day').limit(5));
  readsNone('Teacher 7A reads no audit rows', await t7a.from('admin_audit').select('id').limit(5));
  readsNone('Teacher 7A reads no app settings', await t7a.from('app_settings').select('global_daily_ai_cap'));

  // 2. Teacher of 7A writes nothing, anywhere (except class_topics, D-44).
  const before = await testRowCounts(admin);
  for (const [table, s] of Object.entries(TEACHER_WRITE_SCOPE)) {
    const ins = await t7a.from(table).insert({});
    check(`Teacher 7A cannot insert into ${table} (permission denied)`, ins.error?.code === '42501',
      ins.error ? `${ins.error.code}: ${ins.error.message}` : 'insert was accepted');
    // Sets the key to the value it already has: harmless if it were allowed, and seen.
    const upd = await t7a.from(table).update({ [s.column]: s.target }).eq(s.column, s.target).select(s.column);
    const del = await t7a.from(table).delete().eq(s.column, s.target).select(s.column);
    if (s.serviceOnly) {
      check(`Teacher 7A cannot update ${table} (no privilege)`, refused(upd.error), `${(upd.data ?? []).length} row(s) updated`);
      check(`Teacher 7A cannot delete from ${table} (no privilege)`, refused(del.error), `${(del.data ?? []).length} row(s) deleted`);
    } else {
      check(`Teacher 7A cannot update ${table}`, refused(upd.error) || (!upd.error && (upd.data ?? []).length === 0), `${(upd.data ?? []).length} row(s) updated`);
      check(`Teacher 7A cannot delete from ${table}`, refused(del.error) || (!del.error && (del.data ?? []).length === 0), `${(del.data ?? []).length} row(s) deleted`);
    }
  }
  const after = await testRowCounts(admin);
  const serviceOnly = Object.keys(TEACHER_WRITE_SCOPE).filter((t) => TEACHER_WRITE_SCOPE[t]?.serviceOnly);
  check(`The admin cannot read ${serviceOnly.join(' or ')} either (service role only)`, serviceOnly.every((t) => before[t] === -1 && after[t] === -1),
    serviceOnly.map((t) => `${t}: ${before[t]}`).join(', '));
  const changed = Object.keys(before).filter((t) => !serviceOnly.includes(t) && (before[t] !== after[t] || before[t] === -1));
  check('Admin re-reads every table: the test rows are all still there', changed.length === 0,
    changed.map((t) => `${t}: ${before[t]} then ${after[t]}`).join(', '));

  // 3. No admin function runs for a teacher, a pupil or anyone signed out.
  const p1 = await signIn(USERS.p1);
  for (const [who, client] of [['Teacher 7A', t7a], ['P1', p1], ['anon', newClient()]] as const) {
    for (const [fn, args] of ADMIN_FUNCTIONS) {
      const { data, error } = await client.rpc(fn, args);
      check(`${who} cannot run ${fn}`, refused(error), error ? `network error: ${error.message}` : `returned ${JSON.stringify(data)}`);
    }
  }

  // 4. A pupil token (and anon) calling the dashboard's views gets nothing.
  for (const [who, client] of [['P1', p1], ['anon', newClient()]] as const) {
    for (const [view, column, ids] of ADMIN_VIEWS) {
      readsNone(`${who} reads nothing from ${view}`, await client.from(view).select(column).in(column, ids));
    }
    for (const view of ['ai_usage_daily', 'admin_audit', 'app_settings']) {
      readsNone(`${who} reads nothing from ${view}`, await client.from(view).select('*').limit(5));
    }
  }

  // 5. The admin reads every view and sets the global cap, which is audited by column name only.
  for (const [view, column, ids] of ADMIN_VIEWS.filter(([v]) => v !== 'admin_exam_sittings')) {
    const { data, error } = await admin.from(view).select(column).in(column, ids);
    check(`Admin reads ${view}`, !error && (data ?? []).length > 0, error?.message ?? 'no rows');
  }
  const sittings = await admin.from('admin_exam_sittings').select('pupil_id').limit(1);
  check('Admin may read admin_exam_sittings', !sittings.error, sittings.error?.message);
  const usageAdmin = await admin.from('ai_usage_daily').select('day').limit(1);
  check('Admin reads AI usage', !usageAdmin.error && (usageAdmin.data ?? []).length > 0, usageAdmin.error?.message ?? 'no rows');

  const cap = await admin.from('app_settings').select('global_daily_ai_cap').single();
  const original = cap.data?.global_daily_ai_cap;
  check('Admin reads the global daily cap', !cap.error && typeof original === 'number', cap.error?.message);
  if (typeof original === 'number') {
    const since = new Date(Date.now() - 60_000).toISOString();
    const testCap = original === 1999 ? 1998 : 1999;
    const set = await admin.from('app_settings').update({ global_daily_ai_cap: testCap }).eq('id', true).select('global_daily_ai_cap, updated_by');
    check('Admin sets the global cap, stamped with their staff id on the server',
      !set.error && set.data?.[0]?.global_daily_ai_cap === testCap && set.data?.[0]?.updated_by === STAFF.admin.id,
      set.error?.message ?? JSON.stringify(set.data));
    const tooHigh = await admin.from('app_settings').update({ global_daily_ai_cap: 20001 }).eq('id', true);
    check('A cap above 20000 is refused (23514)', tooHigh.error?.code === '23514', tooHigh.error?.message ?? 'accepted');
    const back = await admin.from('app_settings').update({ global_daily_ai_cap: original }).eq('id', true).select('global_daily_ai_cap');
    check('Admin puts the cap back', !back.error && back.data?.[0]?.global_daily_ai_cap === original, back.error?.message);
    const lines = await admin.from('admin_audit').select('staff_id, action, target_id, changed').eq('action', 'app_settings.update').gte('at', since);
    const rows = (lines.data ?? []) as { staff_id: string; changed: string[]; target_id: string | null }[];
    check('Both cap changes are in the audit, by the admin, column name only',
      rows.length === 2 && rows.every((r) => r.staff_id === STAFF.admin.id && JSON.stringify(r.changed) === '["global_daily_ai_cap"]' && r.target_id === null),
      JSON.stringify(rows));
  }
}

/**
 * S38 (D-76): reservations. A pupil reads only their own and writes none
 * directly; anon can run neither function. P1 holds a reservation after this
 * (the seed removes it with the test pupil's rows).
 */
/**
 * S40 (D-78): a pupil's phone may ask whether the photo option is on, never
 * change it; app_settings stays admin only; nobody signed out asks at all.
 */
async function handwritingSwitchChecks(admin: SupabaseClient) {
  const anon = newClient();
  const aAsk = await anon.rpc('handwriting_enabled');
  check('anon cannot call handwriting_enabled', aAsk.error !== null, JSON.stringify(aAsk.data));
  const p1 = await signIn(USERS.p1);
  const ask = await p1.rpc('handwriting_enabled');
  check('P1 can ask whether the photo option is on', !ask.error && typeof ask.data === 'boolean', JSON.stringify(ask.error ?? ask.data));
  const read = await p1.from('app_settings').select('handwriting_enabled');
  check('P1 cannot read app_settings', (read.data ?? []).length === 0, JSON.stringify(read.data));
  const flip = await p1.from('app_settings').update({ handwriting_enabled: true }).eq('id', true).select('id');
  check('P1 cannot turn the photo option on', refused(flip.error) || (flip.data ?? []).length === 0, JSON.stringify(flip.data));
  const t7a = await signIn(USERS.teacher7A);
  const tflip = await t7a.from('app_settings').update({ handwriting_enabled: true }).eq('id', true).select('id');
  check('Teacher 7A cannot turn the photo option on', refused(tflip.error) || (tflip.data ?? []).length === 0, JSON.stringify(tflip.data));
  const still = await admin.from('app_settings').select('handwriting_enabled').single();
  check('The switch is still off (admin reads it)', !still.error && still.data?.handwriting_enabled === false, JSON.stringify(still.data ?? still.error));
}

async function offlineExamChecks() {
  const anon = newClient();
  const aRes = await anon.rpc('reserve_exam_paper', { p_topic_code: 'B7-MATERIALS' });
  check('anon cannot call reserve_exam_paper', aRes.error !== null, JSON.stringify(aRes.data));
  const aClaim = await anon.rpc('claim_offline_exam', { p_attempt_id: r1.examAttempt, p_reservation_id: r1.examAttempt, p_started_at: new Date().toISOString() });
  check('anon cannot call claim_offline_exam', aClaim.error !== null, JSON.stringify(aClaim.data));
  const p1 = await signIn(USERS.p1);
  const p2 = await signIn(USERS.p2);
  const made = await p1.rpc('reserve_exam_paper', { p_topic_code: 'B7-MATERIALS' });
  const id = (made.data as { reservation_id?: string } | null)?.reservation_id;
  check('P1 can reserve its next paper', !made.error && typeof id === 'string', JSON.stringify(made.error));
  if (!id) return;
  const mine = await p1.from('exam_reservations').select('id').eq('id', id);
  check('P1 reads its own reservation', (mine.data ?? []).length === 1, JSON.stringify(mine.error ?? mine.data));
  await seesNothing(p2, 'P2 reads no reservation of P1', 'exam_reservations', 'pupil_id', [P1]);
  await insertRefused(p1, 'P1 cannot write a reservation directly', 'exam_reservations', { pupil_id: P1, topic_id: CONTENT.topicId, paper_id: CONTENT.paperId });
  const upd = await p1.from('exam_reservations').update({ used_at: new Date().toISOString() }).eq('id', id).select('id');
  check('P1 cannot mark its reservation used', refused(upd.error) || (upd.data ?? []).length === 0, JSON.stringify(upd.data));
  const steal = await p2.rpc('claim_offline_exam', { p_attempt_id: crypto.randomUUID(), p_reservation_id: id, p_started_at: new Date().toISOString() });
  check("P2 cannot open P1's reservation", (steal.data as { outcome?: string } | null)?.outcome === 'stale' || refused(steal.error), JSON.stringify(steal.data ?? steal.error));

  // S39 (D-77): unsaved papers. Nobody signed out reports one; a pupil reads none, not even their own.
  const aReport = await anon.rpc('report_unsaved_exam', {
    p_client_id: r1.examAttempt,
    p_reservation_id: id,
    p_started_at: new Date().toISOString(),
    p_handed_in_at: null as unknown as string,
    p_answers: [],
  });
  check('anon cannot call report_unsaved_exam', aReport.error !== null, JSON.stringify(aReport.data));
  await seesNothing(p1, 'P1 reads no unsaved exam paper', 'exam_unsaved_papers', 'pupil_id', PUPIL_IDS);
  await insertRefused(p1, 'P1 cannot write an unsaved exam paper directly', 'exam_unsaved_papers', {
    id: r1.examAttempt,
    pupil_id: P1,
    started_at: new Date().toISOString(),
    answers: [],
  });
}

async function main() {
  console.log(`RLS suite against atlas-dev, ${new Date().toISOString()}`);
  await anonChecks();
  section('Admin sign-in (used to confirm refused writes changed nothing)');
  const admin = await signIn(USERS.admin);
  await pupilChecks(admin);
  await teacherChecks(admin);
  await adminChecks(admin);

  section('Pupil sign-in functions (service role only, S10)');
  await signinFunctionChecks('anon', newClient());
  await signinFunctionChecks('P1', await signIn(USERS.p1));
  await signinFunctionChecks('Admin', admin);

  section('Daily AI cap functions and usage view (S26)');
  await aiCapChecks('anon', newClient(), false);
  await aiCapChecks('P1', await signIn(USERS.p1), false);
  await aiCapChecks('Teacher 7A', await signIn(USERS.teacher7A), false);
  await aiCapChecks('Admin', admin, true);

  section('Exam functions (S29)');
  await examFunctionChecks();

  section('Offline exam start (S38)');
  await offlineExamChecks();

  section('Photo of handwriting switch (S40)');
  await handwritingSwitchChecks(admin);

  section('Theory marking functions (S30)');
  await theoryMarkingChecks('anon', newClient(), 'anon');
  await theoryMarkingChecks('P1', await signIn(USERS.p1), 'pupil');
  await theoryMarkingChecks('Teacher 7A', await signIn(USERS.teacher7A), 'teacher');
  await theoryMarkingChecks('Admin', admin, 'admin');

  section('Results functions (S31)');
  await resultsChecks('anon', newClient(), 'anon');
  await resultsChecks('P1', await signIn(USERS.p1), 'pupil');
  await resultsChecks('Teacher 7A', await signIn(USERS.teacher7A), 'teacher');
  await resultsChecks('Admin', admin, 'admin');

  section('Safeguarding alerts and tap-only (S27)');
  await alertChecks('anon', newClient(), false);
  await alertChecks('P1', await signIn(USERS.p1), false);
  await alertChecks('Teacher 7A', await signIn(USERS.teacher7A), false);
  await alertChecks('Admin', admin, true);

  section('Admin audit and PIN functions (S34)');
  await adminShellChecks('anon', newClient(), false);
  await adminShellChecks('P1', await signIn(USERS.p1), false);
  await adminShellChecks('Teacher 7A', await signIn(USERS.teacher7A), false);
  await adminShellChecks('Admin', admin, true);

  section('Flags page functions (S35)');
  await adminFlagsChecks('anon', newClient(), false);
  await adminFlagsChecks('P1', await signIn(USERS.p1), false);
  await adminFlagsChecks('Teacher 7A', await signIn(USERS.teacher7A), false);
  await adminFlagsChecks('Admin', admin, true);

  section('Progress views (S36)');
  await progressViewChecks('anon', newClient(), []);
  await progressViewChecks('P1', await signIn(USERS.p1), []);
  await progressViewChecks('Teacher 7A', await signIn(USERS.teacher7A), CLASS_7A_PUPIL_IDS);
  await progressViewChecks('Teacher 7B', await signIn(USERS.teacher7B), [PUPILS.p4.id]);
  await progressViewChecks('Admin', admin, PUPIL_IDS);

  section('Dashboard privacy (S37)');
  await dashboardPrivacyChecks(admin);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err: unknown) => {
  console.error(`\nFAIL  suite stopped: ${err instanceof Error ? err.message : String(err)}`);
  console.log(`\n${passed} passed, ${failed + 1} failed`);
  process.exit(1);
});
