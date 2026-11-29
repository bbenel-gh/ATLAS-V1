/**
 * Forced verdicts through the real server, as fake pupil TEST-P1 on segment
 * 1B against atlas-dev (runbook S24, D-59). Needs the atlas-dev secret
 * ATLAS_DEV_FORCE=true and ai-check deployed with S24.
 *
 * Usage: npm run try:force
 *
 * Proves, PASS or FAIL, with no AI call: each forced kind gives its verdicts
 * and codes from this segment only; save-attempt decides the same verdicts
 * from the kept result; a tie-break tap decides an unsure side and the
 * borderline flag is accepted; a forced safeguarding gives no verdict, uses no
 * try and makes a safeguarding flag; three forced failures move the part on
 * with a stalled flag; a forced good answer in a new round completes it and
 * clears the flag; every forced call is logged as "dev-forced" with no name;
 * fallback and timeout are refused by the server (the phone handles them).
 * P1's 1B rows are cleared before and after, so the run repeats.
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ServerForceKind } from '../src/domain/forceKinds.ts';
import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import { PUPILS } from './lib/testFixtures.ts';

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
const read = (text: string) => runCliSql(root, ref, text, 'read');
const write = (text: string) => runCliSql(root, ref, text, 'write');
const P1 = PUPILS.p1.id;
const SEGMENT = '1B';

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

type Reply = { status: number; body: Record<string, unknown> | null };
const shape = (r: Reply) => `HTTP ${r.status} ${JSON.stringify(r.body)}`;
type Item = { id: string; try_number: number; reason_options: { text: string; code: string | null }[] };

async function main() {
  const seg = read(`select s.id, s.misconceptions from public.segments s join public.topics t on t.id = s.topic_id
    where t.code = 'B7-MATERIALS' and s.code = '${SEGMENT}';`)[0] as { id: string; misconceptions: { code: string }[] } | undefined;
  if (!seg) throw new Error(`No ${SEGMENT} segment on atlas-dev. Run npm run content:import.`);
  const segmentCodes = seg.misconceptions.map((m) => m.code);
  const items = read(`select id, try_number, reason_options from public.check_items where segment_id = '${seg.id}' order by try_number;`) as Item[];
  if (items.length < 3) throw new Error(`${SEGMENT} needs 3 check items.`);
  const item = (n: number) => items[n - 1] as Item;
  const sound = (i: Item) => i.reason_options.find((o) => o.code === null)?.text ?? '';
  const unsound = (i: Item) => i.reason_options.find((o) => o.code !== null)?.text ?? '';

  const clear = () =>
    write(`delete from public.check_results where pupil_id = '${P1}' and check_item_id in (select id from public.check_items where segment_id = '${seg.id}');
      delete from public.flags where pupil_id = '${P1}' and segment_id = '${seg.id}';
      delete from public.attempts where pupil_id = '${P1}' and segment_id = '${seg.id}';
      delete from public.segment_status where pupil_id = '${P1}' and segment_id = '${seg.id}';
      delete from public.ai_calls where pupil_id = '${P1}' and model = 'dev-forced';`);
  clear();

  const password = envTest[PUPILS.p1.user.passwordEnv];
  if (!password) throw new Error('P1 password missing from .env.test. Run npm run seed:dev.');
  const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = await client.auth.signInWithPassword({ email: PUPILS.p1.user.email, password });
  if (signIn.error || !signIn.data.session) throw new Error('Cannot sign in as P1');
  const token = signIn.data.session.access_token;

  const call = async (fn: string, body: Record<string, unknown>): Promise<Reply> => {
    const res = await fetch(`${supabaseUrl}/functions/v1/${fn}`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  };
  const status = () =>
    read(`select status, round, tries_used, round_done from public.segment_status where pupil_id = '${P1}' and segment_id = '${seg.id}';`)[0] as
      | { status: string; round: number; tries_used: number; round_done: boolean }
      | undefined;
  const openFlags = (kind: string) =>
    Number(read(`select count(*) as n from public.flags where pupil_id = '${P1}' and segment_id = '${seg.id}' and kind = '${kind}' and cleared_at is null;`)[0]?.n ?? 0);

  /** A typed try with a forced check, then save-attempt with any tie-break taps. */
  async function forcedTry(round: number, tryNumber: number, force: ServerForceKind, taps: { tap_answer?: string; tap_reason?: string } = {}) {
    const i = item(tryNumber);
    const attemptId = randomUUID();
    const base = { pupil_id: P1, segment_code: SEGMENT, try_number: tryNumber, question_id: i.id };
    const texts = { answer_text: 'Iron is strong', answer_mode: 'typing', reason_text: 'because it is heavy', reason_mode: 'typing' };
    const checked = await call('ai-check', { ...base, ...texts, attempt_id: attemptId, force });
    const saved = await call('save-attempt', {
      ...base, ...texts, attempt_id: attemptId, round, version_label: 'a', sure: true, time_taken_ms: 5000, changed_answer: false,
      read_back_confirmed: true, tap_answer: taps.tap_answer ?? null, tap_reason: taps.tap_reason ?? null,
      client_created_at: new Date().toISOString(),
    });
    return { attemptId, checked, saved, result: (checked.body?.result ?? {}) as Record<string, unknown> };
  }

  console.log('Refusals');
  const bad = await call('ai-check', {
    pupil_id: P1, segment_code: SEGMENT, try_number: 1, question_id: item(1).id, answer_text: 'x', answer_mode: 'typing',
    reason_text: 'y', reason_mode: 'typing', force: 'fallback',
  });
  check('Fallback is never forced on the server: 400', bad.status === 400, shape(bad));

  const r1 = await client.rpc('start_segment_round', { p_segment_id: seg.id, p_round: 1 });
  check('Round 1 starts', !r1.error && r1.data === 1, JSON.stringify(r1));

  console.log('\nTry 1: correct answer, wrong reason');
  const t1 = await forcedTry(1, 1, 'correctWrongReason');
  check('ai-check forced: yes, no, codes from 1B only', t1.checked.status === 200 && t1.result.answerCorrect === 'yes' && t1.result.reasoningSound === 'no'
    && Array.isArray(t1.result.misconceptionCodes) && (t1.result.misconceptionCodes as string[]).length > 0
    && (t1.result.misconceptionCodes as string[]).every((c) => segmentCodes.includes(c)), shape(t1.checked));
  check('save-attempt decides the same: yes, no; one try used', t1.saved.body?.answerVerdict === 'yes' && t1.saved.body?.reasoningVerdict === 'no' && status()?.tries_used === 1,
    shape(t1.saved));

  console.log('\nSafeguarding on try 2');
  const sg = await forcedTry(1, 2, 'safeguarding');
  check('ai-check forced: safeguarding true', sg.checked.status === 200 && sg.result.safeguarding === true, shape(sg.checked));
  check('save-attempt: no verdict, no try used', sg.saved.body?.judged === false && status()?.tries_used === 1, shape(sg.saved));
  check('A safeguarding flag exists', openFlags('safeguarding') === 1, `${openFlags('safeguarding')}`);

  console.log('\nTry 2: unsure reasoning, the tie-break tap decides');
  const t2 = await forcedTry(1, 2, 'unsureReasoning', { tap_reason: unsound(item(2)) });
  check('ai-check forced: reasoning unsure', t2.result.reasoningSound === 'unsure', shape(t2.checked));
  check('save-attempt takes the tapped reason: not sound, try used', t2.saved.body?.reasoningVerdict === 'no' && status()?.tries_used === 2, shape(t2.saved));
  const flag = await call('raise-flag', { pupil_id: P1, kind: 'borderline', segment_code: SEGMENT, attempt_id: t2.attemptId });
  check('raise-flag borderline is accepted for the forced unsure', flag.status === 200 && openFlags('borderline') === 1, shape(flag));

  console.log('\nTry 3: wrong and wrong, the part moves on');
  const t3 = await forcedTry(1, 3, 'wrongWrong');
  const s3 = status();
  check('Moved on after 3 tries, round done', t3.saved.body?.answerVerdict === 'no' && s3?.status === 'moved_on' && s3.round_done === true && s3.tries_used === 3,
    JSON.stringify(s3));
  check('A stalled flag is open', openFlags('stalled') === 1, `${openFlags('stalled')}`);

  console.log('\nRound 2: correct and sound completes it');
  const r2 = await client.rpc('start_segment_round', { p_segment_id: seg.id, p_round: 2 });
  check('Round 2 starts', !r2.error && r2.data === 2, JSON.stringify(r2));
  const t4 = await forcedTry(2, 1, 'correctSound');
  const s4 = status();
  check('Complete, and the stalled flag clears', t4.saved.body?.answerVerdict === 'yes' && t4.saved.body?.reasoningVerdict === 'yes' && s4?.status === 'complete'
    && openFlags('stalled') === 0, JSON.stringify(s4));

  console.log('\nThe other kinds, checked only (no save)');
  for (const [kind, a, r] of [['wrongSound', 'no', 'yes'], ['unsureAnswer', 'unsure', 'yes']] as const) {
    const res = await call('ai-check', {
      pupil_id: P1, segment_code: SEGMENT, try_number: 1, question_id: item(1).id, answer_text: 'Iron is strong', answer_mode: 'typing',
      reason_text: sound(item(1)), reason_mode: 'typing', force: kind,
    });
    const out = (res.body?.result ?? {}) as Record<string, unknown>;
    check(`${kind}: answer ${a}, reasoning ${r}`, res.status === 200 && out.answerCorrect === a && out.reasoningSound === r, shape(res));
  }

  console.log('\nLogging');
  const calls = read(`select model, input::text as input from public.ai_calls where pupil_id = '${P1}' and model = 'dev-forced';`) as { model: string; input: string }[];
  check('Every forced call is logged as dev-forced (7)', calls.length === 7, `${calls.length}`);
  const name = PUPILS.p1.user.label;
  check('No logged input names the pupil', calls.every((c) => !c.input.includes(name) && !/"(name|display_name|class)"/.test(c.input)));

  clear();
  const left = Number(read(`select count(*) as n from public.attempts where pupil_id = '${P1}' and segment_id = '${seg.id}';`)[0]?.n ?? -1);
  check(`P1's ${SEGMENT} rows cleared after the run`, left === 0, `${left}`);
  await client.auth.signOut();
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
