/**
 * What happens to a paper once it is closed (S29, S30; BL-17, D-80).
 *
 * Shared by submit-exam (the phone hands in) and close-abandoned-exams (the
 * server hands in a paper whose phone never came back), so both mark exactly
 * the same way:
 * 1. objective answers still unmarked are marked with src/domain/scoring.ts
 *    against the key, which never leaves the server (D-28);
 * 2. the total so far (recompute_exam_total, which also decides mastery, S32);
 * 3. theory answers are marked by _shared/markTheory.ts. The promise is
 *    returned, so submit-exam can reply first and the sweep can wait.
 * A second run marks only what is still unmarked.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { markTheoryAnswers } from './markTheory.ts';
import { scoreObjective } from '../../../src/domain/scoring.ts';

export async function markHandedIn(
  admin: SupabaseClient,
  attemptId: string,
  paperId: string,
  url: string,
  serviceKey: string,
): Promise<{ theory: Promise<void> }> {
  const items = await admin.from('exam_items').select('id, kind, marks').eq('paper_id', paperId).eq('kind', 'objective');
  if (items.error) throw new Error('item lookup failed');
  const ids = items.data.map((i) => i.id as string);
  if (ids.length > 0) {
    const [keys, answers] = await Promise.all([
      admin.from('exam_item_keys').select('item_id, correct_option').in('item_id', ids),
      admin.from('exam_answers').select('id, item_id, answer_option, marks_awarded').eq('attempt_id', attemptId).in('item_id', ids),
    ]);
    if (keys.error || answers.error) throw new Error('key or answer lookup failed');
    const correct = new Map(keys.data.map((k) => [k.item_id as string, k.correct_option as number | null]));
    const marked = scoreObjective(
      items.data.map((i) => {
        const c = correct.get(i.id as string);
        if (c === undefined || c === null) throw new Error('an objective item has no key');
        return { id: i.id as string, correctOption: c, marks: i.marks as number };
      }),
      Object.fromEntries(answers.data.map((a) => [a.item_id as string, a.answer_option as number | null])),
    );
    for (const a of answers.data) {
      if (a.marks_awarded !== null) continue;
      const up = await admin.from('exam_answers').update({ marks_awarded: marked.perItem[a.item_id as string] ?? 0 }).eq('id', a.id);
      if (up.error) throw new Error('could not mark an answer');
    }
  }
  const total = await admin.rpc('recompute_exam_total', { p_attempt_id: attemptId });
  if (total.error) throw new Error('could not work out the total');
  const theory = markTheoryAnswers(admin, attemptId, url, serviceKey).then(
    () => undefined,
    (e: unknown) => console.error(JSON.stringify({ outcome: 'theory_marking_failed', reason: e instanceof Error ? e.message : 'unknown' })),
  );
  return { theory };
}
