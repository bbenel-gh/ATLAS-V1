/**
 * Mastery against atlas-dev (runbook S32 item 2 and "You check"; FR-33,
 * FR-34; CLAUDE.md rule 8; D-70). Usage: npm run try:mastery
 *
 * PASS or FAIL. Handed-in Paper B rows are made for fake pupils TEST-P1 and
 * TEST-P2 with set marks, then put through the same recompute_exam_total that
 * submit-exam, the marking sweep and approve_exam_mark call, so the totals are
 * exact (Paper B's theory question 1 is given more marks for a run, to make
 * 79% and 80% possible, and put back). Every server decision is compared with
 * isMastered in src/domain/mastery.ts, and the re-check date with recheckDueAt.
 *
 *   TEST-P1: 79% no mastery; 80% mastery once, with achieved_at and the
 *            re-check date; a later 50% paper does not take it away.
 *   TEST-P2: 86% with 1E still moved on, no mastery; 1E completed later
 *            (a Relearn round), mastery.
 *   TEST-P2: a provisional mark keeps a paper below 80%; approve_exam_mark
 *            pushes it over, and mastery appears after approval.
 *   Pupils read only their own mastery row and cannot run the decision.
 *
 * Deletes TEST-P1's and TEST-P2's exam rows and puts their part statuses and
 * mastery rows back at the end; re-seed before test:rls (it counts exam rows).
 */
import { isMastered, MASTERY_THRESHOLD, recheckDueAt } from '../src/domain/mastery.ts';
import type { SegmentState } from '../src/domain/home.ts';
import { P1, P2, read, signIn, write } from './lib/theoryRun.ts';

const TOPIC = 'B7-MATERIALS';
const LESSONS = `select s.id from public.segments s join public.topics t on t.id = s.topic_id where t.code = '${TOPIC}' and s.code <> 'OV'`;

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

type Item = { id: string; kind: string; marks: number };
type MasteryRow = { status: string; exam_attempt_id: string | null; exam_score: number | null; achieved_at: string | null; recheck_due_at: string | null };

const json = (v: unknown) => (typeof v === 'string' ? (JSON.parse(v) as unknown) : v);

function paperB(): { paperId: string; items: Item[] } {
  const rows = read(`select p.id as paper_id, i.id, i.kind, i.marks from public.exam_papers p
    join public.topics t on t.id = p.topic_id join public.exam_items i on i.paper_id = p.id
    where t.code = '${TOPIC}' and p.label = 'B' order by i.kind, i.sort_order;`);
  if (rows.length === 0) throw new Error('No Paper B in atlas-dev. Run npm run content:import.');
  return { paperId: String(rows[0]!.paper_id), items: rows.map((r) => ({ id: String(r.id), kind: String(r.kind), marks: Number(r.marks) })) };
}

/**
 * A handed-in Paper B for a pupil with `total` marks spread over the items in
 * order. `borderline` makes the first theory answer a marked borderline one
 * with that many marks (counted in the total). Returns the attempt id, the
 * borderline answer id and recompute_exam_total's reply.
 */
function handIn(pupil: string, total: number, borderline?: number) {
  const { paperId, items } = paperB();
  const attempt = String(write(`insert into public.exam_attempts (pupil_id, paper_id, started_at, submitted_at, status)
    values ('${pupil}', '${paperId}', now() - interval '20 minutes', now(), 'submitted') returning id;`)[0]?.id);
  let left = total;
  const firstTheory = items.find((i) => i.kind === 'theory')!;
  if (borderline !== undefined) left -= borderline;
  const values = items.map((i) => {
    let m: number;
    if (borderline !== undefined && i.id === firstTheory.id) m = borderline;
    else {
      m = Math.min(i.marks, Math.max(0, left));
      left -= m;
    }
    const b = borderline !== undefined && i.id === firstTheory.id;
    return `('${attempt}', '${i.id}', '${pupil}', ${i.kind === 'theory' ? "'An answer.'" : 'null'}, ${i.kind === 'objective' ? 0 : 'null'}, ${m}, ${b})`;
  });
  if (left !== 0) throw new Error(`cannot spread ${total} marks over Paper B`);
  const ids = write(`insert into public.exam_answers (attempt_id, item_id, pupil_id, answer, answer_option, marks_awarded, borderline)
    values ${values.join(', ')} returning id, item_id;`);
  const borderlineId = String(ids.find((r) => String(r.item_id) === firstTheory.id)?.id);
  const reply = json(write(`select public.recompute_exam_total('${attempt}') as t;`)[0]?.t) as { state: string; total: number; max: number; mastery: { mastered?: boolean; moved_on?: string[] } | null };
  return { attempt, borderlineId, reply };
}

function mastery(pupil: string): MasteryRow | null {
  const r = read(`select m.status, m.exam_attempt_id, m.exam_score::float as exam_score, m.achieved_at, m.recheck_due_at
    from public.mastery m join public.topics t on t.id = m.topic_id where m.pupil_id = '${pupil}' and t.code = '${TOPIC}';`)[0];
  return r ? (r as unknown as MasteryRow) : null;
}

const mastered = (row: MasteryRow | null) => row?.status === 'achieved' || row?.status === 'confirmed';

function segments(pupil: string): { code: string; status: SegmentState }[] {
  return read(`select s.code, coalesce(st.status::text, 'not_started') as status from public.segments s join public.topics t on t.id = s.topic_id
    left join public.segment_status st on st.segment_id = s.id and st.pupil_id = '${pupil}' where t.code = '${TOPIC}' order by s.sort_order;`)
    .map((r) => ({ code: String(r.code), status: String(r.status) as SegmentState }));
}

function resetPupil(pupil: string) {
  write(`delete from public.exam_attempts where pupil_id = '${pupil}';
    delete from public.mastery m using public.topics t where t.id = m.topic_id and t.code = '${TOPIC}' and m.pupil_id = '${pupil}';
    delete from public.segment_status where pupil_id = '${pupil}' and segment_id in (${LESSONS});
    insert into public.segment_status (pupil_id, segment_id, status) select '${pupil}', id, 'complete'::public.segment_state from (${LESSONS}) l;`);
}

async function main() {
  const pupils = [P1, P2];
  const inList = pupils.map((p) => `'${p}'`).join(', ');
  const beforeStatus = read(`select pupil_id, segment_id, status, tries_used from public.segment_status where pupil_id in (${inList}) and segment_id in (${LESSONS});`);
  const beforeMastery = read(`select pupil_id, topic_id, status, exam_score from public.mastery where pupil_id in (${inList});`);
  const { items } = paperB();
  const t1 = items.find((i) => i.kind === 'theory')!;
  const paperMax = items.reduce((s, i) => s + i.marks, 0);
  const setMax = (max: number) => write(`update public.exam_items set marks = ${t1.marks + (max - paperMax)} where id = '${t1.id}';`);
  const p1 = await signIn('p1');
  const p2 = await signIn('p2');
  try {
    console.log('The rule is the same on the server');
    check(`mastery_threshold() is MASTERY_THRESHOLD (${MASTERY_THRESHOLD})`, Number(read('select public.mastery_threshold() as n;')[0]?.n) === MASTERY_THRESHOLD);
    for (const at of ['2026-12-09T10:15:00Z', '2026-12-09T23:59:59Z', '2026-12-10T00:00:00Z', '2026-12-30T08:00:00Z']) {
      const sql = String(read(`select to_char(public.recheck_due_at('${at}'::timestamptz) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as d;`)[0]?.d);
      check(`recheck_due_at(${at}) is recheckDueAt (${sql})`, new Date(sql).getTime() === recheckDueAt(new Date(at)).getTime());
    }

    console.log('\nTEST-P1: 79% then 80% (Paper B given 24, then 25 marks for the run)');
    resetPupil(P1);
    setMax(24);
    const a79 = handIn(P1, 19);
    check('19 of 24 is final at 79%', a79.reply.state === 'final', JSON.stringify(a79.reply));
    check('79%: no mastery, as isMastered says', !mastered(mastery(P1)) && !isMastered({ examPercent: 79, anyProvisional: false, segments: segments(P1) }), JSON.stringify(mastery(P1)));
    setMax(25);
    const a80 = handIn(P1, 20);
    const m80 = mastery(P1);
    check('80%: mastery achieved, as isMastered says', m80?.status === 'achieved' && isMastered({ examPercent: 80, anyProvisional: false, segments: segments(P1) }), JSON.stringify(m80));
    check('The row names the paper and its score', m80?.exam_attempt_id === a80.attempt && Number(m80?.exam_score) === 80, JSON.stringify(m80));
    const achieved = new Date(String(m80?.achieved_at));
    check('achieved_at is now', Math.abs(Date.now() - achieved.getTime()) < 5 * 60_000, String(m80?.achieved_at));
    check('recheck_due_at is recheckDueAt(achieved_at): start of the day 3 days later, Accra', new Date(String(m80?.recheck_due_at)).getTime() === recheckDueAt(achieved).getTime(), `${String(m80?.recheck_due_at)} vs ${recheckDueAt(achieved).toISOString()}`);
    write(`select public.recompute_exam_total('${a80.attempt}');`);
    check('Working the total out again does not move achieved_at (shown once)', mastery(P1)?.achieved_at === m80?.achieved_at, JSON.stringify(mastery(P1)));
    setMax(paperMax);
    handIn(P1, 11);
    const after = mastery(P1);
    check('A later 50% paper does not take mastery away (D-70)', after?.status === 'achieved' && after.exam_attempt_id === a80.attempt, JSON.stringify(after));

    console.log('\nWho may read and decide (rule 8)');
    const own = await p1.db.from('mastery').select('status, recheck_due_at');
    check('TEST-P1 reads its own mastery row', !own.error && (own.data ?? []).some((r) => r.status === 'achieved'), JSON.stringify(own.data ?? own.error));
    const others = await p2.db.from('mastery').select('pupil_id').eq('pupil_id', P1);
    check("TEST-P2 cannot read TEST-P1's mastery row", !others.error && (others.data ?? []).length === 0, JSON.stringify(others.data ?? others.error));
    const decide = await p1.db.rpc('decide_mastery', { p_attempt_id: a79.attempt });
    check('A pupil cannot run decide_mastery', !!decide.error, JSON.stringify(decide.data));
    const recompute = await p1.db.rpc('recompute_exam_total' as 'decide_mastery', { p_attempt_id: a79.attempt });
    check('A pupil cannot run recompute_exam_total', !!recompute.error, JSON.stringify(recompute.data));
    const forged = await p2.db.from('mastery').insert({ pupil_id: P2, topic_id: String(read(`select id from public.topics where code = '${TOPIC}';`)[0]?.id), status: 'achieved' });
    check('A pupil cannot write a mastery row', !!forged.error);

    console.log('\nTEST-P2: 86% with 1E still moved on, then 1E completed');
    resetPupil(P2);
    write(`update public.segment_status st set status = 'moved_on', tries_used = 3 from public.segments s
      where s.id = st.segment_id and st.pupil_id = '${P2}' and s.code = '1E' and st.segment_id in (${LESSONS});`);
    const a86 = handIn(P2, 19);
    const segs = segments(P2);
    check('19 of 22 is final at 86%', a86.reply.state === 'final' && Math.floor((19 * 100) / paperMax) === 86, JSON.stringify(a86.reply));
    check('86% with 1E moved on: no mastery, as isMastered says', !mastered(mastery(P2)) && !isMastered({ examPercent: 86, anyProvisional: false, segments: segs }), JSON.stringify(mastery(P2)));
    check('The server names 1E as still moved on', JSON.stringify(a86.reply.mastery?.moved_on) === '["1E"]', JSON.stringify(a86.reply.mastery));
    write(`update public.segment_status st set status = 'complete', round_done = true from public.segments s
      where s.id = st.segment_id and st.pupil_id = '${P2}' and s.code = '1E' and st.segment_id in (${LESSONS});`);
    const m86 = mastery(P2);
    check('1E completed later: mastery from the latest paper, as isMastered says', m86?.status === 'achieved' && m86.exam_attempt_id === a86.attempt && isMastered({ examPercent: 86, anyProvisional: false, segments: segments(P2) }), JSON.stringify(m86));

    console.log('\nTEST-P2: a provisional mark, then approval pushes it over 80%');
    resetPupil(P2);
    const prov = handIn(P2, 14, 0);
    check('14 of 22 with one answer being checked: provisional', prov.reply.state === 'provisional', JSON.stringify(prov.reply));
    check('No mastery while a mark is provisional', !mastered(mastery(P2)) && !isMastered({ examPercent: 63, anyProvisional: true, segments: segments(P2) }), JSON.stringify(mastery(P2)));
    const approved = json(write(`select public.approve_exam_mark('${prov.borderlineId}', ${t1.marks}) as t;`)[0]?.t) as { state: string; total: number; mastery: { mastered?: boolean } | null };
    const pct = Math.floor((approved.total * 100) / paperMax);
    check(`Approved ${t1.marks} marks: final at ${pct}%`, approved.state === 'final' && pct >= MASTERY_THRESHOLD, JSON.stringify(approved));
    const mApproved = mastery(P2);
    check('Mastery appears after approval, as isMastered says', mApproved?.status === 'achieved' && approved.mastery?.mastered === true && isMastered({ examPercent: pct, anyProvisional: false, segments: segments(P2) }), JSON.stringify(mApproved));
  } finally {
    setMax(paperMax);
    write(`delete from public.flags where pupil_id in (${inList}) and exam_answer_id is not null;
      delete from public.exam_attempts where pupil_id in (${inList});
      delete from public.mastery where pupil_id in (${inList});
      delete from public.segment_status where pupil_id in (${inList}) and segment_id in (${LESSONS});
      ${beforeStatus.map((r) => `insert into public.segment_status (pupil_id, segment_id, status, tries_used) values ('${String(r.pupil_id)}', '${String(r.segment_id)}', '${String(r.status)}', ${Number(r.tries_used)});`).join('\n')}
      ${beforeMastery.map((r) => `insert into public.mastery (pupil_id, topic_id, status, exam_score) values ('${String(r.pupil_id)}', '${String(r.topic_id)}', '${String(r.status)}', ${r.exam_score === null ? 'null' : Number(r.exam_score)});`).join('\n')}`);
    console.log("\nINFO  TEST-P1's and TEST-P2's exam rows deleted, part statuses, mastery rows and Paper B put back (re-seed before test:rls).");
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
