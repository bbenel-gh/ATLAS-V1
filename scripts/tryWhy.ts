/**
 * Runs the S22 steps for fake pupil TEST-P1 on segment 1B against atlas-dev,
 * the way the phone does (runbook S22 "You check", D-56).
 *
 * Usage: npm run try:why
 *
 * Proves, PASS or FAIL:
 *   - the phone's content (pupil session) has the correct-tap flags and no accepted answers;
 *   - try 1, typed: "Iron is strong" because "it is heavy" goes to ai-check and
 *     comes back as a check result (or a fallback, which the phone handles too);
 *   - "Not quite" then one edit: a re-check with the same attempt id; the saved
 *     attempt uses the second result and records read_back_confirmed false;
 *   - try 2 as a fallback: a fresh attempt id with tap picks, saved with ai_fallback true;
 *   - each time the verdict saved by the server equals finalVerdict on the phone.
 *
 * The 1B content is still DRAFT, so the AI verdicts themselves are not judged
 * here, only that phone and server agree. Fake test pupils only (rule 15).
 * P1's 1B rows are cleared before and after, so the run repeats.
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LESSON_CONTENT_SELECT, toTopicContent, type SegmentCheckItem } from '../src/data/segmentContentShape.ts';
import { checkReplySchema, type CheckResult } from '../src/domain/aiSchemas.ts';
import { finalVerdict, sidesToAsk } from '../src/domain/tieBreak.ts';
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
const SEG = '1B';

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

type Reply = { status: number; body: unknown };
async function call(fn: string, token: string, body: Record<string, unknown>): Promise<Reply> {
  const res = await fetch(`${supabaseUrl}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown };
}

function clear(segmentId: string) {
  write(`delete from public.check_results where pupil_id = '${P1}' and check_item_id in (select id from public.check_items where segment_id = '${segmentId}');
    delete from public.flags where pupil_id = '${P1}' and segment_id = '${segmentId}';
    delete from public.attempts where pupil_id = '${P1}' and segment_id = '${segmentId}';
    delete from public.segment_status where pupil_id = '${P1}' and segment_id = '${segmentId}';`);
}

type Saved = { answer_verdict: string | null; reasoning_verdict: string | null; read_back_confirmed: boolean | null; ai_fallback: boolean; sure: boolean };
const savedRow = (attemptId: string) =>
  read(`select answer_verdict, reasoning_verdict, read_back_confirmed, ai_fallback, sure from public.attempts where id = '${attemptId}';`)[0] as
    | Saved
    | undefined;

const yesNo = (b: boolean) => (b ? 'yes' : 'no');

async function main() {
  const password = envTest[PUPILS.p1.user.passwordEnv];
  if (!password) throw new Error('P1 password missing from .env.test. Run npm run seed:dev.');
  const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = await client.auth.signInWithPassword({ email: PUPILS.p1.user.email, password });
  if (signIn.error || !signIn.data.session) throw new Error('Cannot sign in as P1');
  const token = signIn.data.session.access_token;

  const res = await client.from('topics').select(LESSON_CONTENT_SELECT).eq('code', 'B7-MATERIALS').maybeSingle();
  check('phone content read with the pupil session', !res.error && res.data !== null, res.error?.message);
  check('phone content has no accepted answers', !JSON.stringify(res.data).includes('accepted_answers'));
  const seg = toTopicContent(res.data).segments[SEG];
  const items = seg?.checkItems ?? [];
  check(`${SEG} has 3 questions with correct-tap flags`, items.length === 3 && items.every((i) => i.tapCorrect.length === 3));
  const segmentId = (read(`select s.id from public.segments s join public.topics t on t.id = s.topic_id where t.code = 'B7-MATERIALS' and s.code = '${SEG}';`)[0] as { id: string }).id;
  const [item1, item2] = items as [SegmentCheckItem, SegmentCheckItem];

  clear(segmentId);
  const round = await client.rpc('start_segment_round', { p_segment_id: segmentId, p_round: 1 });
  check('round 1 opens', !round.error, round.error?.message);

  const base = (item: SegmentCheckItem) => ({ pupil_id: P1, segment_code: SEG, try_number: item.tryNumber, question_id: item.id });
  const asCheck = (r: Reply): CheckResult | null => {
    const p = checkReplySchema.safeParse(r.body);
    return p.success && 'result' in p.data ? p.data.result : null;
  };

  // Try 1: typed answer and reason, "Not quite", one edit, re-check with the same id.
  console.log('\nTry 1: typed, read-back, one edit');
  const id1 = randomUUID();
  const answer = 'Iron is strong';
  const first = await call('ai-check', token, {
    ...base(item1), attempt_id: id1, answer_text: answer, answer_mode: 'typing', reason_text: 'because it is heavy', reason_mode: 'typing',
  });
  const r1 = checkReplySchema.safeParse(first.body);
  check('ai-check reply has the agreed shape (result or fallback)', r1.success, JSON.stringify(first.body));
  const c1 = asCheck(first);
  console.log(`      first: ${c1 ? `${c1.answerCorrect}/${c1.reasoningSound} "${c1.readBack}"` : 'fallback'}`);
  if (c1) check('the read-back starts "You said" or "You think"', /^You (said|think)\b/.test(c1.readBack));

  const edited = 'because it does not bend or break easily';
  const second = await call('ai-check', token, {
    ...base(item1), attempt_id: id1, answer_text: answer, answer_mode: 'typing', reason_text: edited, reason_mode: 'typing',
  });
  const c2 = asCheck(second);
  console.log(`      after the edit: ${c2 ? `${c2.answerCorrect}/${c2.reasoningSound} "${c2.readBack}"` : 'fallback'}`);
  const kept = Number(read(`select count(*) as n from public.check_results where attempt_id = '${id1}';`)[0]?.n ?? 0);
  check('both checks kept under the one attempt id', kept === (c1 ? 1 : 0) + (c2 ? 1 : 0), `${kept} kept`);

  // The phone: tie-break picks if a side is unsure (a wrong answer and the sound reason, so a try is used).
  const ask = sidesToAsk(c2, 'typing', 'typing');
  console.log(`      tie-break asks: ${JSON.stringify(ask)}`);
  const tapAnswer = ask.answer ? item1.tapOptions[item1.tapCorrect.indexOf(false)] ?? null : null;
  const tapReason = ask.reason ? item1.reasonOptions.find((o) => o.code === null)?.text ?? null : null;
  const phone1 = finalVerdict({
    item: item1, answerText: answer, answerMode: 'typing', reasonText: edited, reasonMode: 'typing', check: c2, tapAnswer, tapReason,
  });
  const save1 = await call('save-attempt', token, {
    ...base(item1), attempt_id: id1, round: 1, version_label: 'a', answer_text: answer, answer_mode: 'typing', reason_text: edited,
    reason_mode: 'typing', sure: true, time_taken_ms: 12000, changed_answer: false, read_back_confirmed: c2 ? false : null,
    tap_answer: tapAnswer, tap_reason: tapReason, client_created_at: new Date().toISOString(),
  });
  check('try 1 saved', save1.status === 200, JSON.stringify(save1.body));
  const row1 = savedRow(id1);
  check(
    'server verdict equals the phone verdict',
    phone1.kind === 'judged' && row1?.answer_verdict === yesNo(phone1.answerCorrect) && row1.reasoning_verdict === yesNo(phone1.reasoningSound),
    `${JSON.stringify(phone1)} vs ${JSON.stringify(row1)}`,
  );
  if (c2) check('read_back_confirmed saved as false after "Not quite"', row1?.read_back_confirmed === false);
  if (phone1.kind === 'judged' && phone1.borderline) {
    const flag = await call('raise-flag', token, { pupil_id: P1, kind: 'borderline', segment_code: SEG, attempt_id: id1 });
    const note = read(`select note from public.flags where attempt_id = '${id1}' and kind = 'borderline';`)[0] as { note: string } | undefined;
    check('borderline flag raised with the AI output attached (FR-22)', flag.status === 200 && (note?.note ?? '').includes('unsure'), JSON.stringify(flag.body));
  }

  if (phone1.kind === 'judged' && phone1.answerCorrect && phone1.reasoningSound) {
    console.log('      try 1 completed the segment, so the fallback try is skipped. Run again or check the stand-in model.');
  } else {
    // Try 2: the AI did not answer in 20 s (simulated): fresh id, no check, the pupil picks taps.
    console.log('\nTry 2: fallback after the 20 s limit');
    const lateId = randomUUID();
    await call('ai-check', token, {
      ...base(item2), attempt_id: lateId, answer_text: 'iron', answer_mode: 'typing', reason_text: 'it is hard', reason_mode: 'typing',
    });
    const id2 = randomUUID();
    const wrongTap = item2.tapOptions[item2.tapCorrect.indexOf(false)] ?? '';
    const soundTap = item2.reasonOptions.find((o) => o.code === null)?.text ?? '';
    const phone2 = finalVerdict({
      item: item2, answerText: 'iron', answerMode: 'typing', reasonText: 'it is hard', reasonMode: 'typing', check: null,
      tapAnswer: wrongTap, tapReason: soundTap,
    });
    const save2 = await call('save-attempt', token, {
      ...base(item2), attempt_id: id2, round: 1, version_label: 'b', answer_text: 'iron', answer_mode: 'typing', reason_text: 'it is hard',
      reason_mode: 'typing', sure: false, time_taken_ms: 9000, changed_answer: true, read_back_confirmed: null,
      tap_answer: wrongTap, tap_reason: soundTap, client_created_at: new Date().toISOString(),
    });
    check('try 2 saved', save2.status === 200, JSON.stringify(save2.body));
    const row2 = savedRow(id2);
    check('the late AI result (other id) did not decide it: ai_fallback true', row2?.ai_fallback === true, JSON.stringify(row2));
    check(
      'fallback taps: server verdict equals the phone verdict (answer no, reason yes)',
      phone2.kind === 'judged' && !phone2.answerCorrect && phone2.reasoningSound && row2?.answer_verdict === 'no' && row2.reasoning_verdict === 'yes',
      `${JSON.stringify(phone2)} vs ${JSON.stringify(row2)}`,
    );
  }

  clear(segmentId);
  const left = Number(read(`select count(*) as n from public.attempts where pupil_id = '${P1}' and segment_id = '${segmentId}';`)[0]?.n ?? 0);
  check('P1 1B rows cleared afterwards', left === 0);
  await client.auth.signOut();
}

main()
  .then(() => {
    console.log(failures === 0 ? '\nAll PASS' : `\n${failures} FAIL`);
    process.exit(failures === 0 ? 0 : 1);
  })
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
