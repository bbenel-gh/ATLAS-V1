/**
 * The spaced re-check against atlas-dev (runbook S33; FR-35; CLAUDE.md rules
 * 2, 8 and 14; D-71). Usage: npm run try:recheck
 *
 * PASS or FAIL, as fake pupils TEST-P1 and TEST-P2 (achieved mastery rows are
 * made for them here): not due before the date, due after it (server clock);
 * pupils cannot read the re-check key, and get_recheck_items gives the items
 * with tap_correct and no accepted answers, only to a pupil with mastery;
 * ai-check in re-check mode with two taps (no AI call) keeps its result for
 * save-recheck; TEST-P1 passes 2 of 3 and mastery is confirmed; a resend
 * changes nothing; TEST-P2 misses and the topic goes back to revision with
 * the parts of the items not passed; nothing more after the outcome; another
 * pupil, a name field and a fake tap are refused; dev-recheck makes it due.
 * Needs the content imported with re-check reasons (npm run content:import).
 * Puts TEST-P1's and TEST-P2's mastery rows back by re-seeding: run
 * npm run seed:dev afterwards (test:rls counts the seeded rows).
 */
import { randomUUID } from 'node:crypto';

import { anonKey, P1, P2, read, signIn, supabaseUrl, write, type Signed } from './lib/theoryRun.ts';

const TOPIC = 'B7-MATERIALS';

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

type Item = { id: string; sort_order: number; segment_code: string; tap_options: string[]; tap_correct: boolean[]; reason_options: { text: string; code: string | null }[] };

async function call(fn: string, s: Signed, body: unknown) {
  const res = await fetch(`${supabaseUrl}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

const right = (i: Item) => i.tap_options[i.tap_correct.indexOf(true)]!;
const wrong = (i: Item) => i.tap_options[i.tap_correct.indexOf(false)]!;
const sound = (i: Item) => i.reason_options.find((o) => o.code === null)!.text;
const unsound = (i: Item) => i.reason_options.find((o) => o.code !== null)!.text;

/** One re-check answer by taps, as the phone sends it. */
function answer(pupilId: string, item: Item, good: boolean, id = randomUUID()) {
  return {
    answer_id: id,
    pupil_id: pupilId,
    topic_code: TOPIC,
    item_id: item.id,
    answer_text: good ? right(item) : wrong(item),
    answer_mode: 'tap',
    reason_text: good ? sound(item) : unsound(item),
    reason_mode: 'tap',
    sure: true,
    time_taken_ms: 3000,
    read_back_confirmed: null,
    tap_answer: null,
    tap_reason: null,
    client_created_at: new Date().toISOString(),
  };
}

function makeAchieved(pupilId: string, dueSql: string) {
  write(`delete from public.mastery m using public.topics t where t.id = m.topic_id and t.code = '${TOPIC}' and m.pupil_id = '${pupilId}';
    insert into public.mastery (pupil_id, topic_id, status, exam_score, achieved_at, recheck_due_at)
    select '${pupilId}', t.id, 'achieved', 85, now() - interval '3 days', ${dueSql} from public.topics t where t.code = '${TOPIC}';`);
}

function masteryRow(pupilId: string) {
  return read(`select m.status, m.recheck_result, m.recheck_done_at, coalesce((select array_agg(s.code order by s.sort_order) from public.segments s where s.id = any (m.missed_segment_ids)), '{}') as missed
    from public.mastery m join public.topics t on t.id = m.topic_id where t.code = '${TOPIC}' and m.pupil_id = '${pupilId}';`)[0];
}

async function main() {
  const since = String(read('select now() as t;')[0]?.t);
  const p1 = await signIn('p1');
  const p2 = await signIn('p2');
  try {
    write(`delete from public.mastery m using public.topics t where t.id = m.topic_id and t.code = '${TOPIC}' and m.pupil_id = '${P2}';`);
    const shaped = read(`select count(*)::int as n from public.recheck_items r join public.topics t on t.id = r.topic_id where t.code = '${TOPIC}' and jsonb_array_length(r.reason_options) = 3 and r.reference_reasoning <> '';`)[0];
    check('The 3 re-check items carry their reasons (content imported)', Number(shaped?.n) === 3, JSON.stringify(shaped));

    console.log('\nWho reads the re-check (rule 8, D-71)');
    const table = await p1.db.from('recheck_items').select('id, accepted_answers');
    check('A pupil cannot read recheck_items (the key)', !table.error && (table.data ?? []).length === 0, JSON.stringify(table.data ?? table.error));
    const none = await p2.db.rpc('get_recheck_items', { p_topic_code: TOPIC });
    check('No items for a pupil with no mastery', !none.error && (none.data ?? []).length === 0, JSON.stringify(none.data ?? none.error));

    console.log('\nDue by the server clock');
    makeAchieved(P1, "now() + interval '1 day'");
    const notYet = await p1.db.rpc('recheck_due');
    check('Not due the day before', !notYet.error && (notYet.data ?? []).length === 0, JSON.stringify(notYet.data ?? notYet.error));
    write(`update public.mastery m set recheck_due_at = now() - interval '1 minute' from public.topics t where t.id = m.topic_id and t.code = '${TOPIC}' and m.pupil_id = '${P1}';`);
    const due = await p1.db.rpc('recheck_due');
    check('Due once the date has passed', !due.error && (due.data ?? [])[0]?.topic_code === TOPIC, JSON.stringify(due.data ?? due.error));
    const otherDue = await p2.db.rpc('recheck_due');
    check("Another pupil does not see TEST-P1's re-check", !otherDue.error && (otherDue.data ?? []).length === 0);

    const got = await p1.db.rpc('get_recheck_items', { p_topic_code: TOPIC });
    const items = ((got.data ?? []) as Item[]).sort((a, b) => a.sort_order - b.sort_order);
    check('3 items for a pupil with mastery, in order', items.length === 3 && items.map((i) => i.sort_order).join() === '1,2,3', JSON.stringify(got.error ?? items.length));
    check('No accepted answers, one tap_correct per option, exactly one true', items.every((i) => !('accepted_answers' in i) && i.tap_correct.length === 3 && i.tap_correct.filter(Boolean).length === 1));
    check('Each has one sound reason', items.every((i) => i.reason_options.filter((o) => o.code === null).length === 1));
    if (items.length !== 3) throw new Error('no items, cannot go on');

    console.log('\nai-check in re-check mode (two taps, no AI call)');
    const a1 = answer(P1, items[0]!, true);
    const calls = Number(read(`select count(*)::int as n from public.ai_calls where pupil_id = '${P1}';`)[0]?.n);
    const checked = await call('ai-check', p1, {
      pupil_id: P1, segment_code: items[0]!.segment_code, try_number: 1, question_id: items[0]!.id,
      answer_text: a1.answer_text, answer_mode: 'tap', reason_text: a1.reason_text, reason_mode: 'tap', attempt_id: a1.answer_id, recheck: true,
    });
    const result = checked.body?.result as { answerCorrect?: string; reasoningSound?: string } | undefined;
    check('ai-check judges the two taps: correct and sound', checked.status === 200 && result?.answerCorrect === 'yes' && result.reasoningSound === 'yes', JSON.stringify(checked));
    check('...with no AI call', Number(read(`select count(*)::int as n from public.ai_calls where pupil_id = '${P1}';`)[0]?.n) === calls);
    const kept = read(`select count(*)::int as n from public.check_results where attempt_id = '${a1.answer_id}' and recheck_item_id = '${items[0]!.id}' and check_item_id is null;`)[0];
    check('The result is kept against the re-check item', Number(kept?.n) === 1, JSON.stringify(kept));
    const tryTwo = await call('ai-check', p1, { pupil_id: P1, segment_code: items[0]!.segment_code, try_number: 2, question_id: items[0]!.id, answer_text: 'x', answer_mode: 'typing', reason_text: 'y', reason_mode: 'typing', recheck: true });
    check('A re-check item is only ever try 1', tryTwo.status === 400, JSON.stringify(tryTwo));

    console.log('\nsave-recheck: TEST-P1 passes 2 of 3');
    const r1 = await call('save-recheck', p1, a1);
    check('Item 1 saved and judged, not complete', r1.status === 200 && r1.body?.judged === true && r1.body?.complete === false, JSON.stringify(r1));
    const again = await call('save-recheck', p1, a1);
    check('A resend is a duplicate, nothing changes', again.status === 200 && again.body?.duplicate === true, JSON.stringify(again));
    const stolen = await call('save-recheck', p2, { ...answer(P1, items[1]!, true) });
    check("Another pupil cannot save as TEST-P1", stolen.status === 403, JSON.stringify(stolen));
    const named = await call('save-recheck', p1, { ...answer(P1, items[1]!, true), name: 'Ama' });
    check('A name field is refused (rule 2)', named.status === 400, JSON.stringify(named));
    const fake = await call('save-recheck', p1, { ...answer(P1, items[1]!, true), answer_text: 'not an option' });
    check('A tap that is not an option is refused', fake.status === 400, JSON.stringify(fake));
    const r2 = await call('save-recheck', p1, answer(P1, items[1]!, true));
    check('Item 2 saved, not complete', r2.status === 200 && r2.body?.complete === false, JSON.stringify(r2));
    const r3 = await call('save-recheck', p1, answer(P1, items[2]!, false));
    check('Item 3 (missed) completes it: passed, and no score in the reply', r3.status === 200 && r3.body?.complete === true && r3.body?.passed === true && !('score' in (r3.body ?? {})), JSON.stringify(r3));
    const m1 = masteryRow(P1);
    check('Mastery confirmed, result pass, done time set', m1?.status === 'confirmed' && m1.recheck_result === 'pass' && !!m1.recheck_done_at, JSON.stringify(m1));
    const rows1 = read(`select count(*)::int as n from public.recheck_answers where pupil_id = '${P1}';`)[0];
    check('3 answers saved, the resend made no row', Number(rows1?.n) === 3, JSON.stringify(rows1));
    const late = await call('save-recheck', p1, answer(P1, items[0]!, true));
    check('After the outcome, nothing more is taken', late.status === 409, JSON.stringify(late));
    const ownRows = await p1.db.from('recheck_answers').select('id');
    const otherRows = await p2.db.from('recheck_answers').select('id').eq('pupil_id', P1);
    check('TEST-P1 reads its own answers; TEST-P2 cannot', (ownRows.data ?? []).length === 3 && (otherRows.data ?? []).length === 0, JSON.stringify({ own: ownRows.data?.length, other: otherRows.data?.length }));
    const insertOwn = await p1.db.from('recheck_answers').insert({ id: randomUUID() } as never);
    check('A pupil cannot write an answer row directly', !!insertOwn.error);

    console.log('\nsave-recheck: TEST-P2 misses');
    makeAchieved(P2, "now() - interval '1 minute'");
    const items2 = ((await p2.db.rpc('get_recheck_items', { p_topic_code: TOPIC })).data ?? []) as Item[];
    items2.sort((a, b) => a.sort_order - b.sort_order);
    await call('save-recheck', p2, answer(P2, items2[0]!, true));
    // Item 2: right answer, unsound reason, which does not count.
    await call('save-recheck', p2, { ...answer(P2, items2[1]!, true), reason_text: unsound(items2[1]!) });
    const m3 = await call('save-recheck', p2, answer(P2, items2[2]!, false));
    check('Complete and not passed, no score in the reply', m3.status === 200 && m3.body?.complete === true && m3.body?.passed === false && !('score' in (m3.body ?? {})), JSON.stringify(m3));
    const m2 = masteryRow(P2);
    const expected = [items2[1]!.segment_code, items2[2]!.segment_code].sort().join();
    check('Back to revision, result miss', m2?.status === 'revision' && m2.recheck_result === 'miss', JSON.stringify(m2));
    check(`The parts of the items not passed (${expected}) wait under Recommended, and no other`, String(m2?.missed ?? '').replace(/[{}]/g, '').split(',').sort().join() === expected, JSON.stringify(m2?.missed));
    const p2Due = await p2.db.rpc('recheck_due');
    check('No longer due after the miss', !p2Due.error && (p2Due.data ?? []).length === 0);

    console.log('\ndev-recheck (atlas-dev only)');
    makeAchieved(P1, "now() + interval '3 days'");
    const dev = await call('dev-recheck', p1, {});
    check('Makes TEST-P1 due now', dev.status === 200 && Number(dev.body?.changed) === 1, JSON.stringify(dev));
    const nowDue = await p1.db.rpc('recheck_due');
    check('...and recheck_due now lists it', (nowDue.data ?? []).length === 1, JSON.stringify(nowDue.data ?? nowDue.error));
  } finally {
    write(`delete from public.recheck_answers where pupil_id in ('${P1}', '${P2}');
      delete from public.check_results where pupil_id in ('${P1}', '${P2}') and recheck_item_id is not null and created_at >= '${since}';
      delete from public.mastery m using public.topics t where t.id = m.topic_id and t.code = '${TOPIC}' and m.pupil_id in ('${P1}', '${P2}');`);
    console.log("\nINFO  TEST-P1's and TEST-P2's re-check rows and Materials mastery deleted. Run npm run seed:dev before test:rls.");
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
