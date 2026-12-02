/**
 * Results, revision and retakes against atlas-dev (runbook S31; FR-31,
 * FR-32; CLAUDE.md rules 8 and 14; D-69). Usage: npm run try:results
 *
 * PASS or FAIL, as fake pupil TEST-P2 (TEST-P1 and anon try what they must
 * not): no results before hand-in, nor for another pupil; the results hold
 * every question with its part, the key and the marks, matching the stored
 * marks; the total matches; lost marks give weak parts, which Home lists until
 * the pupil makes a lesson attempt on the part; an answer being checked has no
 * mark or notes; an answer held for safeguarding has no answer, mark or notes;
 * sittings go A, B, then A and B again as repeat papers in a new order with
 * objective still first; a later paper carries the earlier percentage, its
 * weak parts and the parts worked on in between. Needs the content imported
 * with segment codes (npm run content:import). TEST-P2's exam rows, the lesson
 * attempt it adds and its part statuses are put back at the end.
 */
import { P2, read, signIn, submitExam, write, type Signed } from './lib/theoryRun.ts';

const TOPIC = 'B7-MATERIALS';
const LESSONS = `select s.id from public.segments s join public.topics t on t.id = s.topic_id where t.code = '${TOPIC}' and s.code <> 'OV'`;

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

type Item = { number: number; kind: string; status: string; awarded: number | null; marks: number; segment_code: string | null; chosen: number | null; correct: number | null; answer: string | null; credited: string[] };
type Results = { paper: string; repeat: boolean; state: string; total: number; max: number; percent: number; items: Item[]; previous: { percent: number; weak_segments: string[] } | null; revised_since: string[] } | null;
type Started = { attempt_id: string; paper: string; repeat: boolean };

async function results(s: Signed, attemptId: string): Promise<Results> {
  const r = await s.db.rpc('get_exam_results', { p_attempt_id: attemptId });
  return (r.data as Results) ?? null;
}

/** Waits for background marking to end (theory answers), up to 2 minutes. */
async function settled(s: Signed, attemptId: string): Promise<Results> {
  const until = Date.now() + 120_000;
  for (;;) {
    const r = await results(s, attemptId);
    if ((r && r.state !== 'marking') || Date.now() > until) return r;
    await new Promise((ok) => setTimeout(ok, 5000));
  }
}

async function sit(s: Signed, answer: (attemptId: string, items: { id: string; kind: string }[], correct: Map<string, number>) => Promise<void>): Promise<Started> {
  const st = await s.db.rpc('start_exam', { p_topic_code: TOPIC });
  if (st.error || !st.data) throw new Error(`start_exam: ${JSON.stringify(st.error)}`);
  const started = st.data as Started;
  const items = ((await s.db.rpc('get_exam_items', { p_attempt_id: started.attempt_id })).data ?? []) as { id: string; kind: string }[];
  const keys = read(`select item_id, correct_option from public.exam_item_keys where item_id in (${items.map((i) => `'${i.id}'`).join(', ')});`);
  await answer(started.attempt_id, items, new Map(keys.filter((k) => k.correct_option !== null).map((k) => [String(k.item_id), Number(k.correct_option)])));
  return started;
}

async function main() {
  const since = String(read('select now() as t;')[0]?.t);
  const before = read(`select segment_id, status from public.segment_status where pupil_id = '${P2}' and segment_id in (${LESSONS});`);
  const p2 = await signIn('p2');
  const p1 = await signIn('p1');
  try {
    write(`delete from public.exam_attempts where pupil_id = '${P2}';
      delete from public.segment_status where pupil_id = '${P2}' and segment_id in (${LESSONS});
      insert into public.segment_status (pupil_id, segment_id, status) select '${P2}', id, 'complete'::public.segment_state from (${LESSONS}) l;`);
    const unparted = read(`select count(*)::int as n from public.exam_items i join public.exam_papers p on p.id = i.paper_id join public.topics t on t.id = p.topic_id where t.code = '${TOPIC}' and i.segment_id is null;`)[0];
    check('Every exam question has its part (content imported with segment codes)', Number(unparted?.n) === 0, JSON.stringify(unparted));

    console.log('\nPaper 1 (A): two objective answers, one right, and a theory answer');
    let wrongItem = '';
    const a = await sit(p2, async (startedId, items, correct) => {
      const obj = items.filter((i) => i.kind === 'objective');
      const right = correct.get(obj[0]!.id)!;
      wrongItem = obj[1]!.id;
      await p2.db.rpc('save_exam_answer', { p_attempt_id: startedId, p_item_id: obj[0]!.id, p_answer: null, p_option: right });
      await p2.db.rpc('save_exam_answer', { p_attempt_id: startedId, p_item_id: obj[1]!.id, p_answer: null, p_option: (correct.get(obj[1]!.id)! + 1) % 4 });
      const th = items.find((i) => i.kind === 'theory')!;
      await p2.db.rpc('save_exam_answer', { p_attempt_id: startedId, p_item_id: th.id, p_answer: 'Metals conduct heat so pots are made of metal.', p_option: null });
    });
    check('Sitting 1 is Paper A, not a repeat', a.paper === 'A' && a.repeat === false, JSON.stringify(a));
    check('No results before hand-in', (await results(p2, a.attempt_id)) === null);
    const h = await submitExam(p2, P2, a.attempt_id);
    check('Handed in', h.status === 200, JSON.stringify(h));
    const r1 = await settled(p2, a.attempt_id);
    check('Results once handed in, marking settled', !!r1 && r1.state !== 'marking', JSON.stringify(r1?.state));
    if (!r1) throw new Error('no results, cannot go on');
    check('Every question is listed (10 objective, 3 theory), numbered within its section', r1.items.filter((i) => i.kind === 'objective').map((i) => i.number).join() === '1,2,3,4,5,6,7,8,9,10' && r1.items.filter((i) => i.kind === 'theory').length === 3, JSON.stringify(r1.items.map((i) => `${i.kind[0]}${i.number}`)));
    check('Every question carries its part', r1.items.every((i) => !!i.segment_code));
    const stored = read(`select coalesce(sum(marks_awarded), 0)::float as s from public.exam_answers where attempt_id = '${a.attempt_id}';`)[0];
    check('The total is the sum of the stored marks', Number(r1.total) === Number(stored?.s), `${r1.total} vs ${String(stored?.s)}`);
    const objs = r1.items.filter((i) => i.kind === 'objective');
    check('Objective questions carry the key after hand-in', objs.every((i) => i.correct !== null));
    check('The wrong answer lost its mark, the right one kept it', Number(objs[1]?.awarded) === 0 && Number(objs[0]?.awarded) === 1, JSON.stringify(objs.slice(0, 2)));
    check('Unanswered questions show no answer and 0 marks', objs.slice(2).every((i) => i.chosen === null && Number(i.awarded) === 0));

    console.log('\nWho may read results (rule 8)');
    check("Another pupil cannot read P2's results", (await results(p1, a.attempt_id)) === null);
    const latest = await p2.db.rpc('latest_exam_attempt', { p_topic_code: TOPIC });
    check('The topic screen finds the latest handed-in paper', latest.data === a.attempt_id, JSON.stringify(latest.data ?? latest.error));
    const otherLatest = await p1.db.rpc('latest_exam_attempt', { p_topic_code: TOPIC });
    check("Another pupil's latest paper is not P2's", otherLatest.data !== a.attempt_id);

    console.log('\nBeing checked by a teacher, and safeguarding (rule 14)');
    const th = read(`select x.id from public.exam_answers x join public.exam_items i on i.id = x.item_id where x.attempt_id = '${a.attempt_id}' and i.kind = 'theory' limit 1;`)[0];
    const thId = String(th?.id);
    write(`update public.exam_answers set borderline = true, approved_at = null, ai_notes = jsonb_set(coalesce(ai_notes, '{}'), '{credited}', '["x"]') where id = '${thId}';
      select public.recompute_exam_total('${a.attempt_id}');`); // BUG-2: work the paper status out again, as the server does after any mark change
    const rc = await results(p2, a.attempt_id);
    const checkingItem = rc?.items.find((i) => i.status === 'checking');
    check('A borderline answer: status checking, no mark, no notes, the answer kept', !!checkingItem && checkingItem.awarded === null && checkingItem.credited.length === 0 && !!checkingItem.answer, JSON.stringify(checkingItem));
    check('The paper is provisional while it waits', rc?.state === 'provisional', String(rc?.state));
    write(`update public.exam_answers set ai_notes = coalesce(ai_notes, '{}') || '{"safeguarding": true}' where id = '${thId}';`);
    const rh = await results(p2, a.attempt_id);
    const held = rh?.items.find((i) => i.status === 'held');
    check('A safeguarding answer: no answer, no mark, no notes', !!held && held.answer === null && held.awarded === null && held.credited.length === 0, JSON.stringify(held));
    write(`update public.exam_answers set borderline = false, ai_notes = coalesce(ai_notes, '{}') - 'safeguarding' where id = '${thId}';
      select public.recompute_exam_total('${a.attempt_id}');`);

    console.log('\nWeak parts and Recommended (runbook S31 item 5)');
    const wrongSeg = String(read(`select s.code from public.exam_items i join public.segments s on s.id = i.segment_id where i.id = '${wrongItem}';`)[0]?.code);
    const weak = await p2.db.rpc('exam_revision_segments');
    const weakCodes = ((weak.data ?? []) as { segment_code: string }[]).map((w) => w.segment_code);
    check(`The wrong answer's part (${wrongSeg}) waits under Recommended`, weakCodes.includes(wrongSeg), JSON.stringify(weak.data ?? weak.error));
    write(`insert into public.attempts (pupil_id, segment_id, try_number, input_mode, answer)
      select '${P2}', s.id, 1, 'typed', 'revision' from public.segments s join public.topics t on t.id = s.topic_id where t.code = '${TOPIC}' and s.code = '${wrongSeg}';`);
    const weak2 = await p2.db.rpc('exam_revision_segments');
    check('After a lesson attempt on that part it leaves Recommended', !((weak2.data ?? []) as { segment_code: string }[]).some((w) => w.segment_code === wrongSeg), JSON.stringify(weak2.data));

    console.log('\nRetakes (FR-32, runbook S31 item 3)');
    const b = await sit(p2, async () => undefined);
    check('Sitting 2 is Paper B, not a repeat', b.paper === 'B' && b.repeat === false, JSON.stringify(b));
    await submitExam(p2, P2, b.attempt_id);
    const r2 = await settled(p2, b.attempt_id);
    check('Paper 2 carries paper 1: its percentage and weak parts', r2?.previous?.percent === r1.percent && (r2.previous.weak_segments ?? []).includes(wrongSeg), JSON.stringify(r2?.previous));
    check('...and the parts worked on in between', (r2?.revised_since ?? []).includes(wrongSeg), JSON.stringify(r2?.revised_since));
    const c = await sit(p2, async () => undefined);
    check('Sitting 3 is Paper A again, as a repeat paper', c.paper === 'A' && c.repeat === true, JSON.stringify(c));
    const ordered = ((await p2.db.rpc('get_exam_items', { p_attempt_id: c.attempt_id })).data ?? []) as { id: string; kind: string; sort_order: number }[];
    const paperOrder = read(`select i.id from public.exam_items i join public.exam_attempts a on a.paper_id = i.paper_id where a.id = '${c.attempt_id}' order by i.sort_order;`).map((r) => String(r.id));
    check('Repeat paper: places 1 to 13, objective first', ordered.map((i) => i.sort_order).join() === '1,2,3,4,5,6,7,8,9,10,11,12,13' && ordered.slice(0, 10).every((i) => i.kind === 'objective'), JSON.stringify(ordered.map((i) => `${i.kind[0]}${i.sort_order}`)));
    check('Repeat paper: the same questions in a new order', ordered.map((i) => i.id).sort().join() === [...paperOrder].sort().join() && ordered.map((i) => i.id).join() !== paperOrder.join());
    await submitExam(p2, P2, c.attempt_id);
    const d = await sit(p2, async () => undefined);
    check('Sitting 4 is Paper B, as a repeat paper', d.paper === 'B' && d.repeat === true, JSON.stringify(d));
    await submitExam(p2, P2, d.attempt_id);
  } finally {
    write(`delete from public.safeguarding_alerts where flag_id in (select id from public.flags where pupil_id = '${P2}' and created_at >= '${since}');
      delete from public.flags where pupil_id = '${P2}' and created_at >= '${since}';
      delete from public.exam_attempts where pupil_id = '${P2}';
      delete from public.attempts where pupil_id = '${P2}' and created_at >= '${since}';
      delete from public.segment_status where pupil_id = '${P2}' and segment_id in (${LESSONS});
      ${before.map((r) => `insert into public.segment_status (pupil_id, segment_id, status) values ('${P2}', '${String(r.segment_id)}', '${String(r.status)}');`).join('\n')}`);
    console.log("\nINFO  TEST-P2's exam rows, the lesson attempt and part statuses put back (re-seed before test:rls).");
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
