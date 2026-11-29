/**
 * Marks six fixed theory answers for one question and prints the marks
 * (runbook S30 item 6, "You check": compare each with what Bright or the
 * content reviewer would give, and write the comparison in the shift log).
 * Usage: npm run mark:sample
 *
 * atlas-dev only, as TEST-P2. The sample question goes on Paper A theory
 * question 1 for the run and the original is put back. Until the Claude key is
 * set, the marks come from the OpenRouter stand-in (D-50); the model is printed.
 */
import { cleanUp, makeHandedIn, P2, read, setTheoryItem, signIn, submitExam, theorySlot, waitForMarks } from './lib/theoryRun.ts';
import { SAMPLE_ANSWERS, SAMPLE_MARKS, SAMPLE_QUESTION, SAMPLE_SCHEME } from './lib/theorySample.ts';

type Point = { id: string; awarded: number; evidence: string };

async function main() {
  const since = String(read('select now() as t;')[0]?.t);
  const slot = theorySlot(0);
  const p2 = await signIn('p2');
  try {
    setTheoryItem(slot, SAMPLE_QUESTION, SAMPLE_MARKS, SAMPLE_SCHEME);
    const made = makeHandedIn(
      slot,
      SAMPLE_ANSWERS.map((a) => a.answer),
    );
    for (const m of made) {
      const r = await submitExam(p2, P2, m.attemptId);
      if (r.status !== 200) throw new Error(`submit-exam gave ${r.status}: ${JSON.stringify(r.body)}`);
    }
    console.log(`Question: ${SAMPLE_QUESTION} (${SAMPLE_MARKS} marks)`);
    SAMPLE_SCHEME.forEach((p, i) => console.log(`  P${i + 1} (${p.marks}): ${p.text}`));
    console.log('\nWaiting for the marks (background marking)...');
    const rows = await waitForMarks(made.map((m) => m.answerId));
    const models = read(`select distinct model from public.ai_calls where pupil_id = '${P2}' and job = 'mark_theory' and created_at >= '${since}';`).map((r) => String(r.model));
    console.log(`Model: ${models.join(', ') || 'none (no AI call)'}\n`);
    rows.forEach((r, i) => {
      const s = SAMPLE_ANSWERS[i]!;
      const n = r.ai_notes ?? {};
      const points = ((n.points as Point[] | undefined) ?? []).map((p) => `${p.id}=${p.awarded}${p.evidence ? ` "${p.evidence}"` : ''}`);
      const reasons = (n.reasons as string[] | undefined) ?? [];
      console.log(`${i + 1}. ${s.label}: "${s.answer}"`);
      console.log(`   Mark ${r.marks_awarded ?? 'not marked'} of ${SAMPLE_MARKS}${r.borderline ? ', borderline (being checked by a teacher)' : ''}   expected: ${s.expect}`);
      console.log(`   Points: ${points.join(', ') || 'none'}`);
      console.log(`   Why borderline: ${reasons.join(', ') || 'not borderline'}   Source: ${String(n.source ?? '')}${n.fallback_reason ? ` (${String(n.fallback_reason)})` : ''}`);
      console.log(`   Credited: ${((n.credited as string[] | undefined) ?? []).join('; ') || 'none'}`);
      console.log(`   Missing: ${((n.missing as string[] | undefined) ?? []).join('; ') || 'none'}`);
      console.log('   Reviewer mark: ____\n');
    });
  } finally {
    setTheoryItem(slot, slot.question, slot.marks, slot.schemePoints);
    cleanUp(since);
    console.log("INFO  Sample papers deleted, Paper A theory question 1 put back. TEST-P2's ai_calls rows stay (re-seed before test:rls).");
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
