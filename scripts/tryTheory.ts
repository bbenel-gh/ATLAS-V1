/**
 * Theory marking against atlas-dev (runbook S30; FR-30; CLAUDE.md rules 2, 8,
 * 9, 14; D-68). Usage: npm run try:theory  (add --no-sweep to skip the
 * 3-minute pg_cron check).
 *
 * PASS or FAIL, as fake pupil TEST-P2 (TEST-P1 tries what it must not):
 * submit-exam replies at once and marks theory in the background; marks are
 * stored per scheme point; an empty answer is 0 with no AI call; a very short
 * answer is borderline and shows "checking" (Being checked by a teacher) and
 * the total is provisional; ai_calls has the job, no name; a second hand-in
 * never re-marks; pupils cannot claim, save or approve marks or read another
 * pupil's status; approving clears the flag and makes the total final; a mark
 * out of range or on an answer that is not borderline is refused; ai-mark-theory
 * refuses a caller with no key; the pg_cron sweep marks a paper nobody marked.
 * The sample question goes on Paper A theory question 1 and is put back.
 */
import { anonKey, cleanUp, makeHandedIn, P2, read, setTheoryItem, signIn, submitExam, supabaseUrl, theorySlot, waitForMarks, write } from './lib/theoryRun.ts';
import { SAMPLE_ANSWERS, SAMPLE_MARKS, SAMPLE_QUESTION, SAMPLE_SCHEME } from './lib/theorySample.ts';

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

const sample = (label: string) => SAMPLE_ANSWERS.find((a) => a.label === label)!.answer;
const sweep = !process.argv.includes('--no-sweep');
type Status = { state: string; theory: { number: number; status: string }[] } | null;

async function main() {
  const since = String(read('select now() as t;')[0]?.t);
  const slot = theorySlot(0);
  const p2 = await signIn('p2');
  const p1 = await signIn('p1');
  try {
    setTheoryItem(slot, SAMPLE_QUESTION, SAMPLE_MARKS, SAMPLE_SCHEME);
    const [partial, empty, short] = makeHandedIn(slot, [sample('partial'), sample('empty'), sample('very short')]);
    if (!partial || !empty || !short) throw new Error('could not make the papers');

    console.log('\nHand-in and background marking');
    const t0 = Date.now();
    const h = await submitExam(p2, P2, partial.attemptId);
    check('submit-exam replies 200 without waiting for the AI (under 15 s)', h.status === 200 && Date.now() - t0 < 15_000, `${h.status} in ${Date.now() - t0} ms`);
    for (const m of [empty, short]) await submitExam(p2, P2, m.attemptId);
    const [rp, re, rs] = await waitForMarks([partial.answerId, empty.answerId, short.answerId]);
    check('Every answer gets a mark', [rp, re, rs].every((r) => r?.marks_awarded !== null), JSON.stringify([rp, re, rs].map((r) => r?.marks_awarded)));

    const points = (rp?.ai_notes?.points ?? []) as { id: string; awarded: number }[];
    check('Marks stored per scheme point (P1 to P4)', points.map((p) => p.id).join() === 'P1,P2,P3,P4', JSON.stringify(points));
    check('The mark is the sum of the points, within the max', rp?.marks_awarded === Math.min(SAMPLE_MARKS, points.reduce((n, p) => n + p.awarded, 0)), JSON.stringify(rp));

    check('Empty answer: 0, not borderline, source empty', re?.marks_awarded === 0 && !re.borderline && re.ai_notes?.source === 'empty', JSON.stringify(re));
    const emptyCalls = read(`select count(*)::int as n from public.ai_calls where job = 'mark_theory' and input->>'answer_id' = '${empty.answerId}';`)[0];
    check('Empty answer: no AI call', Number(emptyCalls?.n) === 0, JSON.stringify(emptyCalls));

    const shortReasons = (rs?.ai_notes?.reasons ?? []) as string[];
    check('Very short answer: borderline', rs?.borderline === true && (shortReasons.includes('short_answer') || shortReasons.includes('fallback')), JSON.stringify(rs));
    const st = await p2.db.rpc('exam_marking_status', { p_attempt_id: short.attemptId });
    const status = st.data as Status;
    check('Very short answer: "checking" (Being checked by a teacher), paper provisional', status?.state === 'provisional' && status.theory.some((q) => q.number === 1 && q.status === 'checking'), JSON.stringify(st.data ?? st.error));
    const att = read(`select status, score, max_score from public.exam_attempts where id = '${short.attemptId}';`)[0];
    check('Provisional total kept: status submitted, score set', att?.status === 'submitted' && att.score !== null && Number(att.max_score) > 0, JSON.stringify(att));
    const flag = read(`select count(*)::int as n from public.flags where exam_answer_id = '${short.answerId}' and kind = 'borderline' and cleared_at is null;`)[0];
    check('A borderline flag for the admin', Number(flag?.n) === 1, JSON.stringify(flag));

    console.log('\nThe AI log (rules 2 and 9)');
    const calls = read(`select job, model, input, ok from public.ai_calls where pupil_id = '${P2}' and job = 'mark_theory' and created_at >= '${since}';`);
    check('Each AI try logged as mark_theory', calls.length >= 2, String(calls.length));
    const logged = JSON.stringify(calls.map((c) => c.input));
    check('No name or class in the logged input', !/Kofi|Test Basic|class/i.test(logged) && logged.includes('pupil_answer'), logged.slice(0, 200));

    console.log('\nSame answer, same mark: never re-marked');
    const before = read(`select count(*)::int as n from public.ai_calls where job = 'mark_theory' and input->>'answer_id' = '${partial.answerId}';`)[0];
    await submitExam(p2, P2, partial.attemptId);
    await new Promise((r) => setTimeout(r, 8000));
    const after = read(`select count(*)::int as n from public.ai_calls where job = 'mark_theory' and input->>'answer_id' = '${partial.answerId}';`)[0];
    const [rp2] = await waitForMarks([partial.answerId], 0);
    check('A second hand-in makes no new AI call and keeps the mark', Number(after?.n) === Number(before?.n) && rp2?.marks_awarded === rp?.marks_awarded, `${String(before?.n)} then ${String(after?.n)}`);

    console.log('\nWhat a pupil may not do (rule 8)');
    const claim = await p2.db.rpc('claim_theory_answers', { p_attempt_id: partial.attemptId });
    const save = await p2.db.rpc('save_theory_mark', { p_answer_id: short.answerId, p_marks: 4, p_borderline: false, p_safeguarding: false, p_notes: {} });
    check('A pupil cannot claim or save a mark (42501)', claim.error?.code === '42501' && save.error?.code === '42501', `${JSON.stringify(claim.error)} ${JSON.stringify(save.error)}`);
    const approveSelf = await p2.db.rpc('approve_exam_mark', { p_answer_id: short.answerId, p_marks: 4 });
    check('A pupil cannot approve a mark (42501)', approveSelf.error?.code === '42501', JSON.stringify(approveSelf.error ?? approveSelf.data));
    const otherStatus = await p1.db.rpc('exam_marking_status', { p_attempt_id: short.attemptId });
    check("Another pupil cannot read P2's marking status", otherStatus.data === null, JSON.stringify(otherStatus.data));
    const noKey = await fetch(`${supabaseUrl}/functions/v1/ai-mark-theory`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${p2.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ attempt_id: partial.attemptId }),
    });
    check('ai-mark-theory refuses a pupil (401)', noKey.status === 401, String(noKey.status));

    console.log('\nApproval (scripts/approveMark.ts runs the same function)');
    const tooMany = () => write(`select public.approve_exam_mark('${short.answerId}', ${SAMPLE_MARKS + 1});`);
    check('A mark above the max is refused', throws(tooMany));
    const notBorderline = () => write(`select public.approve_exam_mark('${empty.answerId}', 1);`);
    check('An answer that is not borderline is refused', throws(notBorderline));
    write(`select public.approve_exam_mark('${short.answerId}', 1);`);
    const done = read(`select a.status, a.score, x.marks_awarded, x.approved_at from public.exam_attempts a join public.exam_answers x on x.attempt_id = a.id where x.id = '${short.answerId}';`)[0];
    check('Approved: the mark is kept, the total final (marked)', done?.status === 'marked' && Number(done.score) === 1 && Number(done.marks_awarded) === 1 && !!done.approved_at, JSON.stringify(done));
    const cleared = read(`select count(*)::int as n from public.flags where exam_answer_id = '${short.answerId}' and kind = 'borderline' and cleared_at is null;`)[0];
    check('Approved: the borderline flag is cleared', Number(cleared?.n) === 0, JSON.stringify(cleared));
    const st2 = await p2.db.rpc('exam_marking_status', { p_attempt_id: short.attemptId });
    check('Approved: the pupil sees the paper marked', (st2.data as Status)?.state === 'final', JSON.stringify(st2.data));

    if (sweep) {
      console.log('\nThe pg_cron sweep (a paper nobody marked; up to 3 minutes)');
      const [lost] = makeHandedIn(slot, [sample('full marks')]);
      write(`update public.exam_attempts set submitted_at = now() - interval '2 minutes' where id = '${lost!.attemptId}';`);
      const [rl] = await waitForMarks([lost!.answerId], 180_000);
      check('The sweep marks it without a hand-in call', rl?.marks_awarded !== null, JSON.stringify(rl));
    } else {
      console.log('\nINFO  Sweep check skipped (--no-sweep).');
    }
  } finally {
    setTheoryItem(slot, slot.question, slot.marks, slot.schemePoints);
    cleanUp(since);
    console.log("\nINFO  TEST-P2's exam rows and the flags they raised deleted, Paper A theory question 1 put back (re-seed before test:rls).");
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

function throws(f: () => unknown): boolean {
  try {
    f();
    return false;
  } catch {
    return true;
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
