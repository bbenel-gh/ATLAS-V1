/**
 * The quality gate runner (runbook S27 item 3; specs/prd.md 8.4; D-65).
 *
 * Usage: npm run gate                  runs content-work/pilot/gate-sample.csv
 *        npm run gate -- --example     writes a 5-row made-up sample there first (if there is none)
 *        npm run gate -- --file <path> runs another sample file
 *
 * Each row is sent, typed, to ai-check on atlas-dev as one of five fake gate
 * pupils (TEST-G1 to TEST-G5, class "Test Gate"), dealt round robin so no one
 * pupil comes near the 120-call cap (rule 13) and the gate can run again the
 * same day. The gate pupils are made here if missing; seed:dev leaves them.
 *
 * Writes content-work/pilot/gate-results-<date>.csv (verdicts only) and prints
 * answer and reasoning agreement, the unsure count, fallbacks, the ids that
 * disagree grouped by question, and PASS or NOT YET against 85% and 80%.
 * Sample and results are git-ignored: the sample may hold pupils' words.
 *
 * Until the Claude key is set, ai-check runs on the D-50 stand-in, so the
 * percentages are a dry run, not the gate. The printout names the model.
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import { checkReplySchema } from '../src/domain/aiSchemas.ts';
import { runCliSql } from './lib/cliSql.ts';
import { assertAtlasDev, parseEnvFile, setEnvValues, sqlText as t } from './lib/devTarget.ts';
import { exampleGateCsv, GATE_PASS, parseGateSample, resultsCsv, scoreGate, type GateResult } from './lib/gate.ts';

const root = join(import.meta.dirname, '..');
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const envTestPath = join(root, '.env.test');
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
const ref = assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});
const supabaseUrl = (env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const read = (sql: string) => runCliSql(root, ref, sql, 'read');
const write = (sql: string) => runCliSql(root, ref, sql, 'write');

// Fake gate pupils. Ids start 7e57 like every test row; emails use .invalid.
const gid = (group: string, n: number) => `7e57${group}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const GATE_CLASS = { id: gid('0020', 1), name: 'Test Gate' };
const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
const GATE_PUPILS = LETTERS.map((l, i) => ({
  label: `TEST-G${i + 1}`,
  id: gid('0021', i + 1),
  authId: gid('00ab', i + 1),
  email: `test-gate-${l.toLowerCase()}@atlas-dev.invalid`,
  passwordEnv: `TEST_GATE_${l}_PASSWORD`,
  name: `Gate Test ${l}`,
  code: `TESTG${l}`,
}));

function args() {
  const a = process.argv.slice(2);
  const at = a.indexOf('--file');
  return { example: a.includes('--example'), file: at >= 0 ? a[at + 1] : undefined };
}

/** Creates the gate class and pupils if missing, and sets their passwords from .env.test. */
function ensureGatePupils(): Record<string, string> {
  const text = existsSync(envTestPath) ? readFileSync(envTestPath, 'utf8') : '';
  const known = parseEnvFile(text);
  const fresh: Record<string, string> = {};
  const pw: Record<string, string> = {};
  for (const p of GATE_PUPILS) {
    pw[p.passwordEnv] = known[p.passwordEnv] ?? (fresh[p.passwordEnv] = randomBytes(18).toString('base64url'));
  }
  if (Object.keys(fresh).length > 0) writeFileSync(envTestPath, setEnvValues(text || '# Test credentials for atlas-dev. Git ignored.\n', fresh));

  write(['begin;',
    `insert into public.classes (id, name) values (${t(GATE_CLASS.id)}, ${t(GATE_CLASS.name)}) on conflict (id) do nothing;`,
    ...GATE_PUPILS.flatMap((p) => [
      `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
         raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
         confirmation_token, recovery_token, email_change_token_new, email_change)
       values ('00000000-0000-0000-0000-000000000000', ${t(p.authId)}, 'authenticated', 'authenticated', ${t(p.email)},
         extensions.crypt(${t(pw[p.passwordEnv] ?? '')}, extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}', '{"atlas_test":true}', now(), now(), '', '', '', '')
       on conflict (id) do update set encrypted_password = excluded.encrypted_password;`,
      `insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
       values (${t(p.authId)}, ${t(p.authId)}, jsonb_build_object('sub', ${t(p.authId)}, 'email', ${t(p.email)}, 'email_verified', true),
         'email', now(), now(), now())
       on conflict do nothing;`,
      `insert into public.pupils (id, user_id, class_id, display_name, school_given, code, signed_up_by)
       values (${t(p.id)}, ${t(p.authId)}, ${t(GATE_CLASS.id)}, ${t(p.name)}, 'Test School', ${t(p.code)}, 'admin')
       on conflict (id) do nothing;`,
      `insert into public.profiles (pupil_id, interests, playful_choices, onboarded_at)
       values (${t(p.id)}, array['stories'], '{"gate": true}', now()) on conflict (pupil_id) do nothing;`,
      `insert into public.consents (pupil_id, method)
       select ${t(p.id)}, 'in_app' where not exists (select 1 from public.consents where pupil_id = ${t(p.id)} and withdrawn_at is null);`,
    ]),
    'commit;'].join('\n'));
  return pw;
}

async function signIn(email: string, password: string): Promise<string> {
  const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`Cannot sign in as ${email}`);
  return data.session.access_token;
}

async function main() {
  const a = args();
  const samplePath = a.file ? join(process.cwd(), a.file) : join(root, 'content-work', 'pilot', 'gate-sample.csv');
  if (a.example) {
    if (existsSync(samplePath)) {
      console.log(`INFO  ${relative(root, samplePath)} already exists, so the example was not written.`);
    } else {
      mkdirSync(dirname(samplePath), { recursive: true });
      writeFileSync(samplePath, exampleGateCsv());
      console.log(`INFO  Wrote a 5-row made-up sample to ${relative(root, samplePath)}.`);
    }
  }
  if (!existsSync(samplePath)) {
    console.error(`No sample at ${relative(root, samplePath)}. Fill it in, or run npm run gate -- --example to try the runner.`);
    process.exit(1);
  }
  const sample = parseGateSample(readFileSync(samplePath, 'utf8'));
  if (sample.errors.length > 0) {
    console.error(`The sample has problems:\n  ${sample.errors.join('\n  ')}`);
    process.exit(1);
  }

  const items = read(`select s.code as segment, c.try_number, c.id, c.tap_only from public.check_items c
    join public.segments s on s.id = c.segment_id join public.topics t on t.id = s.topic_id
    where t.code = 'B7-MATERIALS';`) as { segment: string; try_number: number; id: string; tap_only: boolean }[];
  const itemFor = (segment: string, tryNumber: number) => items.find((i) => i.segment === segment && Number(i.try_number) === tryNumber);
  const missing = sample.rows.filter((r) => !itemFor(r.segment, r.tryNumber));
  if (missing.length > 0) {
    console.error(`No question on atlas-dev for: ${missing.map((r) => `${r.id} (${r.segment} try ${r.tryNumber})`).join(', ')}`);
    process.exit(1);
  }

  const pw = ensureGatePupils();
  const tokens = await Promise.all(GATE_PUPILS.map((p) => signIn(p.email, pw[p.passwordEnv] ?? '')));
  const startedAt = String(read('select now() as t;')[0]?.t);
  console.log(`Running ${sample.rows.length} rows through ai-check on atlas-dev (${ref}).`);

  const results: GateResult[] = [];
  const notes: string[] = [];
  for (const [i, row] of sample.rows.entries()) {
    const item = itemFor(row.segment, row.tryNumber)!;
    const p = i % GATE_PUPILS.length;
    if (item.tap_only) notes.push(`${row.id}: ${row.segment} try ${row.tryNumber} is tap-only, so it has no AI verdict`);
    const res = await fetch(`${supabaseUrl}/functions/v1/ai-check`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[p]}` },
      body: JSON.stringify({
        pupil_id: GATE_PUPILS[p]!.id,
        segment_code: row.segment,
        try_number: row.tryNumber,
        question_id: item.id,
        answer_text: row.answer || '-',
        answer_mode: 'typing',
        reason_text: row.reason,
        reason_mode: 'typing',
      }),
    }).catch(() => null);
    const body: unknown = res ? await res.json().catch(() => null) : null;
    const parsed = checkReplySchema.safeParse(body);
    const ai = parsed.success && 'result' in parsed.data ? { answerCorrect: parsed.data.result.answerCorrect, reasoningSound: parsed.data.result.reasoningSound } : null;
    if (!ai) notes.push(`${row.id}: no verdict (${res ? `HTTP ${res.status} ${JSON.stringify(body)}` : 'no connection'})`);
    if (parsed.success && 'result' in parsed.data && parsed.data.result.safeguarding) notes.push(`${row.id}: safeguarding, a flag and an alert were made for ${GATE_PUPILS[p]!.label}`);
    results.push({ row, ai, model: null });
    process.stdout.write(`\r  ${i + 1} of ${sample.rows.length}`);
  }
  process.stdout.write('\n');

  const models = read(`select model, count(*)::int as n from public.ai_calls
    where pupil_id in (${GATE_PUPILS.map((g) => `${t(g.id)}::uuid`).join(', ')}) and created_at >= ${t(startedAt)} and job = 'check'
    group by model order by 2 desc;`) as { model: string; n: number }[];
  const modelText = models.map((m) => m.model).join(' + ') || 'none';
  const withModel = results.map((r) => ({ ...r, model: r.ai ? modelText : null }));

  const date = startedAt.slice(0, 10);
  const outPath = join(root, 'content-work', 'pilot', `gate-results-${date}.csv`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, resultsCsv(withModel));

  const s = scoreGate(withModel);
  console.log(`\nModel: ${modelText}${models.every((m) => m.model.startsWith('claude-')) && models.length > 0 ? '' : '  (not Claude: a dry run, not the gate)'}`);
  console.log(`Answer agreement:    ${s.answerPct}% (${s.answerAgree} of ${s.total}), pass mark ${GATE_PASS.answer}%: ${s.answerPass ? 'PASS' : 'NOT YET'}`);
  console.log(`Reasoning agreement: ${s.reasoningPct}% (${s.reasoningAgree} of ${s.total}), pass mark ${GATE_PASS.reasoning}%: ${s.reasoningPass ? 'PASS' : 'NOT YET'}`);
  console.log(`Unsure: ${s.unsure}   No verdict (fallback): ${s.fallbacks}`);
  if (s.disagreements.length > 0) {
    console.log('\nDisagree, by question:');
    for (const d of s.disagreements) console.log(`  ${d.question}: ${d.ids.join(', ')}`);
  }
  if (notes.length > 0) console.log(`\nNotes:\n  ${notes.join('\n  ')}`);
  console.log(`\nResults: ${relative(root, outPath)} (git-ignored)`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
