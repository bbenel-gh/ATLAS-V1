/**
 * Safeguarding alerts, record-only checks and tap-only against atlas-dev
 * (runbook S27; CLAUDE.md rules 2, 5 and 14; D-65). Usage: npm run try:safeguard
 *
 * PASS or FAIL, with no AI call (dev force) and fake pupil TEST-P1 only:
 * - a forced safeguarding check makes a flag and one alert row with no pupil text;
 * - alert-admin runs at once (kicked by ai-check): with no Resend key the try is
 *   recorded as not_configured and the next try is set for +2 minutes; when a
 *   key and address are set, the alert is sent instead (both are shown);
 * - a run before the retry time sends nothing; walking the retries forward
 *   gives +5, +10, then failed, never dropped;
 * - alert-admin refuses a call with no secret or a wrong one (401);
 * - a record_only check replies { ok: true, recorded: true }, keeps nothing in
 *   check_results, and still makes a flag and an alert on safeguarding;
 * - a typed answer to a tap-only question is refused (400), with no AI call;
 * - the pg_cron job exists, every minute.
 * Then it deletes the flags it made (their alerts go with them).
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import { PUPILS, type TestUser } from './lib/testFixtures.ts';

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
const read = (sql: string) => runCliSql(root, ref, sql, 'read');
const write = (sql: string) => runCliSql(root, ref, sql, 'write');
const P1 = PUPILS.p1.id;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

async function signIn(u: TestUser): Promise<string> {
  const password = envTest[u.passwordEnv];
  if (!password) throw new Error(`${u.passwordEnv} missing from .env.test. Run npm run seed:dev.`);
  const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email: u.email, password });
  if (error || !data.session) throw new Error(`Cannot sign in as ${u.label}`);
  return data.session.access_token;
}

type Reply = { status: number; body: unknown };
async function post(fn: string, headers: Record<string, string>, body: unknown): Promise<Reply> {
  const res = await fetch(`${supabaseUrl}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const shape = (r: Reply) => `HTTP ${r.status} ${JSON.stringify(r.body)}`;

type AlertRow = { id: string; status: string; tries: number; next_try_at: string; last_error: string | null; created_at: string; failures: string };
const alertFor = (flagId: string) =>
  read(`select id, status, tries, next_try_at, last_error, created_at, failures::text as failures
    from public.safeguarding_alerts where flag_id = '${flagId}';`)[0] as AlertRow | undefined;
const minutesAfter = (a: AlertRow) => Math.round((new Date(a.next_try_at).getTime() - new Date(a.created_at).getTime()) / 60_000);

async function waitFor<T>(get: () => T | undefined, ok: (v: T) => boolean, ms = 20_000): Promise<T | undefined> {
  const end = Date.now() + ms;
  let v = get();
  while ((v === undefined || !ok(v)) && Date.now() < end) {
    await sleep(2_000);
    v = get();
  }
  return v;
}

async function main() {
  const q = read(`select c.id, c.accepted_answers from public.check_items c
    join public.segments s on s.id = c.segment_id join public.topics t on t.id = s.topic_id
    where t.code = 'B7-MATERIALS' and s.code = '1B' and c.try_number = 1;`)[0] as { id: string; accepted_answers: string[] } | undefined;
  if (!q) throw new Error('No 1B try 1 check item on atlas-dev. Run npm run content:import.');
  // The cron path itself: the same function pg_cron runs every minute, which calls alert-admin
  // through pg_net with the Vault secret (this script never sees the secret).
  const kick = () => write('select public.kick_safeguarding_alerts();');
  const startedAt = String(read('select now() as t;')[0]?.t);
  const token = await signIn(PUPILS.p1.user);
  const auth = { Authorization: `Bearer ${token}` };
  const typed = {
    pupil_id: P1, segment_code: '1B', try_number: 1, question_id: q.id,
    answer_text: q.accepted_answers[0] ?? 'Iron', answer_mode: 'typing', reason_text: 'Words that stay on the server', reason_mode: 'typing',
  };
  const madeFlags = () => read(`select id from public.flags where pupil_id = '${P1}' and kind = 'safeguarding' and created_at >= '${startedAt}' order by created_at;`).map((r) => String(r.id));

  try {
    console.log('\nThe cron job');
    const job = read(`select schedule, active from cron.job where jobname = 'atlas-safeguarding-alerts';`)[0];
    check('pg_cron runs alert-admin every minute', job?.schedule === '* * * * *' && job?.active === true, JSON.stringify(job));
    const url = read(`select count(*)::int as n from vault.secrets where name = 'atlas_alert_admin_url';`)[0];
    check('alert-admin address is in Vault (npm run alert:setup)', Number(url?.n) === 1, JSON.stringify(url));

    console.log('\nWho may run alert-admin');
    const none = await post('alert-admin', {}, {});
    check('No secret: 401', none.status === 401, shape(none));
    const wrong = await post('alert-admin', { 'x-atlas-cron': 'not-the-secret' }, {});
    check('A wrong cron secret: 401', wrong.status === 401, shape(wrong));
    const pupil = await post('alert-admin', auth, {});
    check("A pupil's session: 401", pupil.status === 401, shape(pupil));

    console.log('\nA safeguarding check');
    const sg = await post('ai-check', auth, { ...typed, force: 'safeguarding' });
    check('Answered with safeguarding true', sg.status === 200 && (sg.body as { result?: { safeguarding?: boolean } })?.result?.safeguarding === true, shape(sg));
    const flag = madeFlags()[0];
    check('One safeguarding flag made', flag !== undefined, 'none');
    if (!flag) throw new Error('no flag, cannot go on');
    const first = await waitFor(() => alertFor(flag), (a) => a.tries >= 1);
    check('One alert row for the flag, tried at once by alert-admin', first !== undefined && first.tries === 1, JSON.stringify(first));
    const sent = first?.status === 'sent';
    if (sent) {
      check('Sent (a Resend key and address are set)', true);
    } else {
      check('Not sent yet: the try is recorded with its error code', first?.status === 'pending' && !!first.last_error, JSON.stringify(first));
      console.log(`INFO  last error: ${first?.last_error}`);
      check('Next try 2 minutes after the flag', first !== undefined && minutesAfter(first) === 2, JSON.stringify(first));
    }
    const leak = JSON.stringify(first ?? {});
    check('The alert row holds no pupil text or name', !leak.includes('Words that stay') && !leak.includes(PUPILS.p1.name), leak);

    if (!sent && first) {
      console.log('\nRetries');
      kick();
      await sleep(6_000);
      check('A run before the retry time sends nothing for it', alertFor(flag)?.tries === 1, JSON.stringify(alertFor(flag)));
      for (const [n, mins] of [[2, 5], [3, 10]] as const) {
        write(`update public.safeguarding_alerts set next_try_at = now() where id = '${first.id}';`);
        kick();
        const a = await waitFor(() => alertFor(flag), (x) => x.tries >= n);
        check(`Try ${n} (by the cron path) fails: next try ${mins} minutes after the flag`, a?.tries === n && a.status === 'pending' && minutesAfter(a) === mins, JSON.stringify(a));
      }
      write(`update public.safeguarding_alerts set next_try_at = now() where id = '${first.id}';`);
      kick();
      const last = await waitFor(() => alertFor(flag), (x) => x.tries >= 4);
      check('Try 4 (the third retry) fails: marked failed, kept for the admin', last?.status === 'failed' && last.tries === 4, JSON.stringify(last));
      check('Each failed try is logged', (JSON.parse(last?.failures ?? '[]') as unknown[]).length === 4, last?.failures);
    }

    console.log('\nRecord only (an answer checked later)');
    const attemptId = randomUUID();
    const rec = await post('ai-check', auth, { ...typed, attempt_id: attemptId, record_only: true, force: 'safeguarding' });
    check('Replies { ok: true, recorded: true }', rec.status === 200 && JSON.stringify(rec.body) === '{"ok":true,"recorded":true}', shape(rec));
    const kept = read(`select count(*)::int as n from public.check_results where attempt_id = '${attemptId}';`)[0];
    check('Nothing kept in check_results for the attempt', Number(kept?.n) === 0, JSON.stringify(kept));
    const flags = madeFlags();
    check('A second safeguarding flag, with its alert', flags.length === 2 && alertFor(flags[1]!) !== undefined, JSON.stringify(flags));
    const ordinary = await post('ai-check', auth, { ...typed, record_only: true, force: 'wrongWrong' });
    check('An ordinary record-only check is recorded too', JSON.stringify(ordinary.body) === '{"ok":true,"recorded":true}', shape(ordinary));

    console.log('\nTap-only');
    write(`update public.check_items set tap_only = true where id = '${q.id}';`);
    try {
      const before = Number(read(`select count(*)::int as n from public.ai_calls where pupil_id = '${P1}';`)[0]?.n);
      const tapOnly = await post('ai-check', auth, typed);
      check('A typed answer to a tap-only question: 400', tapOnly.status === 400, shape(tapOnly));
      const after = Number(read(`select count(*)::int as n from public.ai_calls where pupil_id = '${P1}';`)[0]?.n);
      check('No AI call for it', after === before, `${before} then ${after}`);
    } finally {
      write(`update public.check_items set tap_only = false where id = '${q.id}';`);
    }
  } finally {
    const made = madeFlags();
    if (made.length > 0) write(`delete from public.flags where id in (${made.map((f) => `'${f}'`).join(', ')});`);
    const left = Number(read(`select count(*)::int as n from public.safeguarding_alerts a join public.flags f on f.id = a.flag_id
      where f.pupil_id = '${P1}' and f.created_at >= '${startedAt}';`)[0]?.n ?? -1);
    check('Clean-up: the flags and alerts made here are gone', left === 0, `${left} left`);
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
