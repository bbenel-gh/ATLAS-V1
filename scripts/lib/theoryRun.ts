/**
 * Shared by scripts/markSample.ts and scripts/tryTheory.ts (runbook S30, D-68).
 * atlas-dev only, as fake pupil TEST-P2, through the Supabase CLI login (D-31):
 * no service role key on this computer. Papers are made handed in with SQL,
 * then submit-exam is called with TEST-P2's own session, exactly as a phone
 * would, and marks them in the background. Everything is deleted afterwards.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runCliSql } from './cliSql.ts';
import { assertAtlasDev, parseEnvFile, sqlText } from './devTarget.ts';
import { PUPILS } from './testFixtures.ts';

export const root = join(import.meta.dirname, '..', '..');
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const envTestPath = join(root, '.env.test');
if (!existsSync(envTestPath)) {
  console.error('No .env.test. Run npm run seed:dev first.');
  process.exit(1);
}
const envTest = parseEnvFile(readFileSync(envTestPath, 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
export const ref = assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});
export const supabaseUrl = (env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
export const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const read = (sql: string) => runCliSql(root, ref, sql, 'read');
export const write = (sql: string) => runCliSql(root, ref, sql, 'write');
export const P2 = PUPILS.p2.id;
export const P1 = PUPILS.p1.id;
const TOPIC = 'B7-MATERIALS';

export type Signed = { db: SupabaseClient; token: string };

export async function signIn(which: 'p1' | 'p2'): Promise<Signed> {
  const u = PUPILS[which].user;
  const password = envTest[u.passwordEnv];
  if (!password) throw new Error(`${u.passwordEnv} missing from .env.test. Run npm run seed:dev.`);
  const db = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.auth.signInWithPassword({ email: u.email, password });
  if (error || !data.session) throw new Error(`Cannot sign in as ${u.label}`);
  return { db, token: data.session.access_token };
}

export async function submitExam(s: Signed, pupilId: string, attemptId: string) {
  const res = await fetch(`${supabaseUrl}/functions/v1/submit-exam`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pupil_id: pupilId, attempt_id: attemptId, auto: false }),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown };
}

export type TheorySlot = { paperId: string; itemId: string; marks: number; question: string; schemePoints: unknown };

/** Paper A's theory question n (0-based), as it is in atlas-dev now. */
export function theorySlot(n: number): TheorySlot {
  const row = read(`select p.id as paper_id, i.id as item_id, i.marks, i.question, k.scheme_points
    from public.exam_papers p join public.topics t on t.id = p.topic_id
    join public.exam_items i on i.paper_id = p.id and i.kind = 'theory'
    join public.exam_item_keys k on k.item_id = i.id
    where t.code = '${TOPIC}' and p.label = 'A' order by i.sort_order offset ${n} limit 1;`)[0];
  if (!row) throw new Error('No Paper A theory question in atlas-dev. Run npm run content:import.');
  return { paperId: String(row.paper_id), itemId: String(row.item_id), marks: Number(row.marks), question: String(row.question), schemePoints: row.scheme_points };
}

/** Puts a question and scheme on a theory item (atlas-dev, for a run), or puts the original back. */
export function setTheoryItem(slot: TheorySlot, question: string, marks: number, schemePoints: unknown) {
  write(`update public.exam_items set question = ${sqlText(question)}, marks = ${marks} where id = '${slot.itemId}';
    update public.exam_item_keys set scheme_points = ${sqlText(JSON.stringify(schemePoints))}::jsonb where item_id = '${slot.itemId}';`);
}

/** One handed-in paper per answer for TEST-P2, each with only that theory answer. Returns the attempt and answer ids in order. */
export function makeHandedIn(slot: TheorySlot, answers: (string | null)[]): { attemptId: string; answerId: string }[] {
  const made: { attemptId: string; answerId: string }[] = [];
  for (const answer of answers) {
    const rows = write(`with a as (
        insert into public.exam_attempts (pupil_id, paper_id, started_at, submitted_at, status)
        values ('${P2}', '${slot.paperId}', now() - interval '5 minutes', now(), 'submitted') returning id)
      insert into public.exam_answers (attempt_id, item_id, pupil_id, answer)
      select a.id, '${slot.itemId}', '${P2}', ${answer === null ? 'null' : sqlText(answer)} from a
      returning attempt_id, id;`);
    const r = rows[0];
    if (!r) throw new Error('could not make a handed-in paper');
    made.push({ attemptId: String(r.attempt_id), answerId: String(r.id) });
  }
  return made;
}

export type MarkedRow = { id: string; marks_awarded: number | null; borderline: boolean; ai_notes: Record<string, unknown> | null; approved_at: string | null };

export function answerRows(ids: string[]): MarkedRow[] {
  if (ids.length === 0) return [];
  const rows = read(`select id, marks_awarded, borderline, ai_notes, approved_at from public.exam_answers where id in (${ids.map((i) => `'${i}'`).join(', ')});`);
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  return ids.map((id) => {
    const r = byId.get(id);
    const notes = r?.ai_notes;
    return {
      id,
      marks_awarded: r?.marks_awarded === null || r?.marks_awarded === undefined ? null : Number(r.marks_awarded),
      borderline: r?.borderline === true,
      ai_notes: typeof notes === 'string' ? (JSON.parse(notes) as Record<string, unknown>) : ((notes as Record<string, unknown> | null) ?? null),
      approved_at: (r?.approved_at as string | null) ?? null,
    };
  });
}

/** Waits until every answer has a mark (the background marking), up to waitMs. */
export async function waitForMarks(ids: string[], waitMs = 120_000): Promise<MarkedRow[]> {
  const until = Date.now() + waitMs;
  for (;;) {
    const rows = answerRows(ids);
    if (rows.every((r) => r.marks_awarded !== null) || Date.now() > until) return rows;
    await new Promise((r) => setTimeout(r, 5000));
  }
}

/** Deletes TEST-P2's exam rows and the flags they raised since `since`. */
export function cleanUp(since: string) {
  write(`delete from public.safeguarding_alerts where flag_id in (select id from public.flags where pupil_id = '${P2}' and kind in ('borderline', 'safeguarding') and created_at >= '${since}');
    delete from public.flags where pupil_id = '${P2}' and kind in ('borderline', 'safeguarding') and created_at >= '${since}';
    delete from public.exam_attempts where pupil_id = '${P2}';`);
}
