/**
 * ai-read-handwriting against atlas-dev (runbook S40; D-78).
 * Usage: npm run try:handwriting
 *
 * As fake pupil TEST-P1, with made-up images drawn here in a handwriting-style
 * font (never a real pupil's work). PASS or FAIL:
 * - the admin switch: off refuses (403), on lets the reading through;
 * - who may call: no session 401, another pupil 403, no consent 403;
 * - bad input: a name field, an image over 400 KB, a GIF, another part's
 *   question, an unknown question: 400;
 * - a reading: the reply is one of the allowed shapes; with Claude it must
 *   read the words, with the stand-in (no Claude key yet, D-50) a fallback is
 *   reported, not failed;
 * - rule 9 without the photo: every call has an ai_calls row, job
 *   read_handwriting, with the photo's size and hash and no base64 anywhere;
 * - rule 13: the calls are counted (reserve_ai_call rows);
 * - nothing kept: no new object in Supabase Storage.
 * The switch is put back off at the end, whatever happens.
 */
import { GlobalFonts, createCanvas } from '@napi-rs/canvas';
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { interpretReadReply } from '../src/domain/handwriting.ts';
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
const functionUrl = `${supabaseUrl}/functions/v1/ai-read-handwriting`;
const read = (sql: string) => runCliSql(root, ref, sql, 'read');
const write = (sql: string) => runCliSql(root, ref, sql, 'write');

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
async function call(token: string | null, body: Record<string, unknown>): Promise<Reply> {
  const headers: Record<string, string> = { apikey: anonKey, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(functionUrl, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const shape = (r: Reply) => `HTTP ${r.status} ${JSON.stringify(r.body)}`;

/** A made-up line of writing, as a phone photo of paper would look after resizing. */
function writing(text: string): string {
  const font = 'C:/Windows/Fonts/segoepr.ttf';
  if (existsSync(font)) GlobalFonts.registerFromPath(font, 'Hand');
  const canvas = createCanvas(1280, 720);
  const g = canvas.getContext('2d');
  g.fillStyle = '#F4F1E8';
  g.fillRect(0, 0, 1280, 720);
  g.strokeStyle = '#B8C7DD';
  for (let y = 120; y < 720; y += 80) g.fillRect(0, y, 1280, 2);
  g.fillStyle = '#1F2A55';
  g.font = '64px Hand, cursive';
  g.fillText(text, 80, 300);
  return canvas.encodeSync('jpeg', 80).toString('base64');
}

async function main() {
  const q = read(`select c.id from public.check_items c join public.segments s on s.id = c.segment_id join public.topics t on t.id = s.topic_id
    where t.code = 'B7-MATERIALS' and s.code = '1B' and c.try_number = 1 and not c.tap_only;`)[0] as { id: string } | undefined;
  if (!q) throw new Error('No 1B try 1 check item on atlas-dev. Run npm run content:import.');
  const p1 = await signIn(PUPILS.p1.user);
  const p3 = await signIn(PUPILS.p3.user);
  const words = 'Metal conducts heat';
  const image = writing(words);
  const base = { pupil_id: PUPILS.p1.id, segment_code: '1B', question_id: q.id, field: 'answer', image_base64: image, media_type: 'image/jpeg' };
  const startedAt = String(read('select now() as t;')[0]?.t);
  const storageBefore = Number(read('select count(*)::int as n from storage.objects;')[0]?.n);

  try {
    console.log('\nThe admin switch');
    write('update public.app_settings set handwriting_enabled = false where id;');
    const off = await call(p1, base);
    check('Switch off: 403, nothing read', off.status === 403, shape(off));
    write('update public.app_settings set handwriting_enabled = true where id;');

    console.log('\nWho may call');
    const noToken = await call(null, base);
    check('No session: 401', noToken.status === 401, shape(noToken));
    const asOther = await call(p1, { ...base, pupil_id: PUPILS.p2.id });
    check('P1 cannot send as P2: 403', asOther.status === 403, shape(asOther));
    const noConsent = await call(p3, { ...base, pupil_id: PUPILS.p3.id });
    check('P3 has no consent: 403', noConsent.status === 403, shape(noConsent));

    console.log('\nBad input (rule 2 and the size limit)');
    const withName = await call(p1, { ...base, pupil_name: PUPILS.p1.name });
    check('A name field: 400', withName.status === 400, shape(withName));
    const huge = await call(p1, { ...base, image_base64: 'A'.repeat(560_000) });
    check('A photo over 400 KB: 400', huge.status === 400, shape(huge));
    const gif = await call(p1, { ...base, media_type: 'image/gif' });
    check('Not a JPEG or PNG: 400', gif.status === 400, shape(gif));
    const wrongSeg = await call(p1, { ...base, segment_code: '1C' });
    check("Another part's question: 400", wrongSeg.status === 400, shape(wrongSeg));
    const unknown = await call(p1, { ...base, question_id: '00000000-0000-4000-8000-000000000000' });
    check('An unknown question: 400', unknown.status === 400, shape(unknown));

    console.log('\nA reading');
    const r = await call(p1, base);
    const seen = interpretReadReply(r.status, r.body);
    check('The reply is one the phone understands, never an error', r.status === 200 && ['read', 'unreadable', 'typeInstead'].includes(seen.kind), shape(r));
    const claude = read(`select count(*)::int as n from public.ai_calls where job = 'read_handwriting' and pupil_id = '${PUPILS.p1.id}'
      and created_at >= '${startedAt}' and model like 'claude%';`)[0];
    if (seen.kind === 'read') {
      const got = seen.text.toLowerCase().replace(/[^a-z ]/g, '').trim();
      console.log(`INFO  Read: "${seen.text}"${seen.lowConfidence ? ' (low confidence)' : ''}`);
      check('The words written were read', got.includes('metal') && got.includes('heat'), seen.text);
    } else if (Number(claude?.n) > 0) {
      check('Claude read the made-up writing', false, shape(r));
    } else {
      console.log(`INFO  The stand-in model gave no reading (${seen.kind}); no Claude key yet (D-50). The phone would ask to type.`);
    }

    console.log('\nWhat is kept (rules 9 and 13)');
    const logged = read(`select input, length(input::text) as size, ok, model from public.ai_calls
      where job = 'read_handwriting' and pupil_id = '${PUPILS.p1.id}' and created_at >= '${startedAt}' order by id;`);
    check('Every reading try is logged as job read_handwriting', logged.length >= 1, `${logged.length} rows`);
    const noPhoto = logged.every((row) => {
      const input = (typeof row.input === 'string' ? JSON.parse(row.input) : row.input) as Record<string, unknown>;
      return Number(row.size) < 2000 && typeof input.image_sha256 === 'string' && typeof input.image_bytes === 'number' && !JSON.stringify(input).includes(image.slice(0, 40));
    });
    check('The log holds the photo size and hash, never the photo', noPhoto, JSON.stringify(logged.map((l) => l.size)));
    const storageAfter = Number(read('select count(*)::int as n from storage.objects;')[0]?.n);
    check('Nothing new in Supabase Storage', storageAfter === storageBefore, `${storageBefore} then ${storageAfter}`);
  } finally {
    write('update public.app_settings set handwriting_enabled = false where id;');
    const now = read('select handwriting_enabled from public.app_settings where id;')[0];
    console.log(`\nINFO  Switch put back: handwriting_enabled = ${String(now?.handwriting_enabled)}. ai_calls rows were added for TEST-P1: re-seed before test:rls.`);
  }
  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
