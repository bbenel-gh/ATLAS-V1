/**
 * The daily AI cap against atlas-dev (runbook S26 item 5; CLAUDE.md rule 13; D-64).
 *
 * Usage: npm run test:cap             the full test, then cleans up
 *        npm run test:cap -- --hold   leaves TEST-P2 at the cap for the Phone B check
 *        npm run test:cap -- --clear  takes TEST-P2 off the cap again
 *
 * Sets TEST-P2's count for today to 119 with fake ai_calls rows, then, PASS or FAIL:
 * call 120 is answered; call 121 gets { fallback: true, reason: "daily_cap" } and
 * a cap_reached row with no pupil text; back at 119, two calls sent at once give
 * exactly one answer; the admin's ai_usage_daily shows a pupil at the cap and no
 * text columns; TEST-P2 reads nothing from it; the global cap refuses (inside a
 * transaction that is rolled back); a finished row cannot be rewritten. Then it
 * deletes every row it made. Any FAIL exits with code 1.
 *
 * The calls use the dev force (S24), so they count like real calls and spend no
 * AI. Fake test pupils only (rule 15). No service role key: SQL goes through the
 * CLI login (D-31).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { checkReplySchema } from '../src/domain/aiSchemas.ts';
import { PUPIL_DAILY_AI_CAP } from '../src/domain/overview.ts';
import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import { PUPILS, USERS, type TestUser } from './lib/testFixtures.ts';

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
const functionUrl = `${supabaseUrl}/functions/v1/ai-check`;
const read = (text: string) => runCliSql(root, ref, text, 'read');
const write = (text: string) => runCliSql(root, ref, text, 'write');

const P2 = PUPILS.p2.id;
const TODAY = `created_at >= date_trunc('day', now(), 'UTC')`;
/** The fake rows carry this tag, so only they are ever deleted by --clear. */
const TAG = `'{"cap_test": true}'::jsonb`;

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

function client(): SupabaseClient {
  return createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function signIn(u: TestUser): Promise<{ token: string; db: SupabaseClient }> {
  const password = envTest[u.passwordEnv];
  if (!password) throw new Error(`${u.passwordEnv} missing from .env.test. Run npm run seed:dev.`);
  const db = client();
  const { data, error } = await db.auth.signInWithPassword({ email: u.email, password });
  if (error || !data.session) throw new Error(`Cannot sign in as ${u.label}`);
  return { token: data.session.access_token, db };
}

type Reply = { status: number; body: unknown };
async function call(token: string, body: Record<string, unknown>): Promise<Reply> {
  const res = await fetch(functionUrl, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const shape = (r: Reply) => `HTTP ${r.status} ${JSON.stringify(r.body)}`;
const answered = (r: Reply) => r.status === 200 && (r.body as { ok?: unknown } | null)?.ok === true;
const capped = (r: Reply) => r.status === 200 && JSON.stringify(r.body) === JSON.stringify({ fallback: true, reason: 'daily_cap' });

/** TEST-P2's calls today (cap_reached rows are refusals, not calls). */
const p2Calls = () =>
  Number(read(`select count(*) as n from public.ai_calls where pupil_id = '${P2}' and ${TODAY} and job <> 'cap_reached';`)[0]?.n ?? -1);

/** Adds tagged fake rows until TEST-P2 has `target` calls today. */
function fillTo(target: number): number {
  const have = p2Calls();
  if (have > target) throw new Error(`TEST-P2 already has ${have} calls today, more than ${target}. Run npm run test:cap -- --clear, or wait for tomorrow (UTC).`);
  const add = target - have;
  if (add > 0) {
    write(`insert into public.ai_calls (job, model, pupil_id, input, output, ok, latency_ms)
      select 'check', 'cap-test', '${P2}', ${TAG}, ${TAG}, true, 0 from generate_series(1, ${add});`);
  }
  return add;
}

/**
 * Runs `body` (which sets r) in a DO block that always ends by raising r, so
 * Postgres rolls every change back. The result is read from the error text.
 */
function rolledBack(body: string): string {
  try {
    write(`do $$ declare r text; begin\n${body}\nraise exception 'ATLAS_RESULT %', r; end $$;`);
    return 'no error raised';
  } catch (e) {
    const text = e instanceof Error ? e.message : String(e);
    // The raised value, not the statement text the CLI may echo ("ATLAS_RESULT %").
    const at = text.search(/ATLAS_RESULT (?!%)/);
    return at >= 0 ? text.slice(at, at + 200) : text.slice(0, 300);
  }
}

function clearTagged() {
  write(`delete from public.ai_calls where pupil_id = '${P2}' and ${TODAY}
    and (input = ${TAG} or job = 'cap_reached');`);
}

async function main() {
  const mode = process.argv.includes('--hold') ? 'hold' : process.argv.includes('--clear') ? 'clear' : 'test';
  if (mode === 'clear') {
    clearTagged();
    console.log(`TEST-P2 is off the cap: ${p2Calls()} calls today.`);
    return;
  }
  if (mode === 'hold') {
    fillTo(PUPIL_DAILY_AI_CAP);
    console.log(`TEST-P2 now has ${p2Calls()} calls today, at the cap. Sign in as TEST-P2 on Phone B and type an answer and a reason.`);
    console.log('Afterwards: npm run test:cap -- --clear');
    return;
  }

  const q = read(`select c.id, c.accepted_answers from public.check_items c
    join public.segments s on s.id = c.segment_id join public.topics t on t.id = s.topic_id
    where t.code = 'B7-MATERIALS' and s.code = '1B' and c.try_number = 1;`)[0] as { id: string; accepted_answers: string[] } | undefined;
  if (!q) throw new Error('No 1B try 1 check item on atlas-dev. Run npm run content:import.');

  const p2 = await signIn(PUPILS.p2.user);
  const admin = await signIn(USERS.admin);
  // Typed, so the server reserves a call; forced, so no AI is spent. No attempt id: nothing is kept.
  const body = {
    pupil_id: P2, segment_code: '1B', try_number: 1, question_id: q.id,
    answer_mode: 'typing', reason_mode: 'typing', answer_text: q.accepted_answers[0] ?? 'Iron', reason_text: 'Cap test',
    force: 'correctSound',
  };
  const startedAt = read(`select now() as t;`)[0]?.t as string;

  try {
    console.log(`\nAt ${PUPIL_DAILY_AI_CAP - 1}`);
    const added = fillTo(PUPIL_DAILY_AI_CAP - 1);
    console.log(`INFO  ${added} fake rows added`);
    check(`TEST-P2 has ${PUPIL_DAILY_AI_CAP - 1} calls today`, p2Calls() === PUPIL_DAILY_AI_CAP - 1, `${p2Calls()}`);

    const c120 = await call(p2.token, body);
    check(`Call ${PUPIL_DAILY_AI_CAP} is answered`, answered(c120), shape(c120));
    const c121 = await call(p2.token, body);
    check(`Call ${PUPIL_DAILY_AI_CAP + 1} is refused: { fallback: true, reason: "daily_cap" }`, capped(c121), shape(c121));
    check('Both replies match checkReplySchema', [c120, c121].every((r) => checkReplySchema.safeParse(r.body).success));
    check(`Still ${PUPIL_DAILY_AI_CAP} calls: the refusal is not a call`, p2Calls() === PUPIL_DAILY_AI_CAP, `${p2Calls()}`);
    const refusals = read(`select model, ok, input::text as input, output::text as output from public.ai_calls
      where pupil_id = '${P2}' and job = 'cap_reached' and created_at >= '${startedAt}';`);
    check('One cap_reached row, ok false', refusals.length === 1 && refusals[0]?.ok === false, JSON.stringify(refusals));
    const leak = refusals.some((r) => String(r.input).includes('Cap test') || String(r.input).includes(PUPILS.p2.name));
    check('The cap_reached row holds no pupil text or name', !leak, JSON.stringify(refusals));

    console.log('\nTwo calls at once, at 119');
    write(`delete from public.ai_calls where pupil_id = '${P2}' and created_at >= '${startedAt}' and model = 'dev-forced';`);
    check(`Back at ${PUPIL_DAILY_AI_CAP - 1}`, p2Calls() === PUPIL_DAILY_AI_CAP - 1, `${p2Calls()}`);
    const pair = await Promise.all([call(p2.token, body), call(p2.token, body)]);
    const ok = pair.filter(answered).length;
    const no = pair.filter(capped).length;
    check('Exactly one is answered and one refused', ok === 1 && no === 1, pair.map(shape).join(' | '));
    check(`Exactly ${PUPIL_DAILY_AI_CAP} calls after the pair`, p2Calls() === PUPIL_DAILY_AI_CAP, `${p2Calls()}`);

    console.log('\nThe admin view');
    const view = await admin.db.from('ai_usage_daily').select('*').eq('day', String(startedAt).slice(0, 10));
    check('Admin reads ai_usage_daily', !view.error && (view.data ?? []).length > 0, view.error?.message);
    const cols = Object.keys(view.data?.[0] ?? {}).sort().join(',');
    check('Only day, job, calls, failures, avg_latency_ms, pupils_at_cap', cols === 'avg_latency_ms,calls,day,failures,job,pupils_at_cap', cols);
    const capRow = (view.data ?? []).find((r: { job?: string }) => r.job === 'cap_reached') as { pupils_at_cap?: number; calls?: number } | undefined;
    check('Today shows at least one pupil at the cap', (capRow?.pupils_at_cap ?? 0) >= 1, JSON.stringify(capRow));
    const mine = await p2.db.from('ai_usage_daily').select('*');
    check('TEST-P2 reads nothing from ai_usage_daily', (mine.data ?? []).length === 0, mine.error ? undefined : `${(mine.data ?? []).length} rows`);

    console.log('\nIn the database (rolled back)');
    const global = rolledBack(`update public.app_settings set global_daily_ai_cap = 1 where id;
      r := public.reserve_ai_call('${PUPILS.p1.id}', 'check', 'cap-test', ${TAG}, ${PUPIL_DAILY_AI_CAP})::text;`);
    check('The global cap refuses with global_cap', global.includes('global_cap'), global);
    const rewrite = rolledBack(`r := public.finish_ai_call((select max(id) from public.ai_calls
      where pupil_id = '${P2}' and model = 'dev-forced'), 'x', '{}'::jsonb, false, 1)::text;`);
    check('A finished row cannot be written again', rewrite.startsWith('ATLAS_RESULT false'), rewrite);
  } finally {
    write(`delete from public.ai_calls where pupil_id = '${P2}' and created_at >= '${startedAt}';`);
    clearTagged();
    const left = Number(read(`select count(*) as n from public.ai_calls where pupil_id = '${P2}' and (input = ${TAG} or created_at >= '${startedAt}');`)[0]?.n ?? -1);
    check('Every row this test made is deleted', left === 0, `${left} left`);
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
