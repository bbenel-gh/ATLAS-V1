/**
 * Reads what the segment screen reads, as fake pupil TEST-P1, against
 * atlas-dev (runbook S21). Read only: it writes nothing.
 *
 * Usage: npm run try:segment
 *
 * Proves, PASS or FAIL: the lesson content query works with a pupil's
 * session; every lesson segment has one question per try, all different,
 * each with 3 tap options; no accepted answers reach the phone; versions
 * carry their tags; the pupil's interests are readable; the first version
 * for P1 comes from routing.ts.
 * S23 adds: every question has its reference reasoning and every part a
 * worked example under 120 words; on 1A, three failed tries give another
 * version, then the worked example, then "come back"; a return opens a fresh
 * round and a good answer ends with "Well reasoned"; after 1E comes the exam.
 */
import { createClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LESSON_CONTENT_SELECT, toTopicContent } from '../src/data/segmentContentShape.ts';
import { nextPart, outcomeOf } from '../src/domain/outcome.ts';
import { planTry } from '../src/domain/segmentScreen.ts';
import { initialSegmentState, reduceSegment, type SegmentEvent, type SegmentState } from '../src/domain/tries.ts';
import { assertAtlasDev, parseEnvFile } from './lib/devTarget.ts';
import { PUPILS } from './lib/testFixtures.ts';

const root = join(import.meta.dirname, '..');
const env = parseEnvFile(readFileSync(join(root, '.env'), 'utf8'));
const envTestPath = join(root, '.env.test');
if (!existsSync(envTestPath)) {
  console.error('No .env.test. Run npm run seed:dev first.');
  process.exit(1);
}
const envTest = parseEnvFile(readFileSync(envTestPath, 'utf8'));
const linkedRefPath = join(root, 'supabase', '.temp', 'project-ref');
assertAtlasDev({
  supabaseUrl: env.EXPO_PUBLIC_SUPABASE_URL,
  linkedRef: existsSync(linkedRefPath) ? readFileSync(linkedRefPath, 'utf8') : undefined,
});

let failures = 0;
function check(name: string, ok: boolean, detail?: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
}

const p1 = PUPILS.p1.user;
const password = envTest[p1.passwordEnv];
if (!password) throw new Error(`${p1.passwordEnv} missing from .env.test. Run npm run seed:dev.`);
const client = createClient(env.EXPO_PUBLIC_SUPABASE_URL ?? '', env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', {
  auth: { persistSession: false, autoRefreshToken: false },
});
const signIn = await client.auth.signInWithPassword({ email: p1.email, password });
if (signIn.error) throw new Error(`Cannot sign in as ${p1.label}`);

const res = await client.from('topics').select(LESSON_CONTENT_SELECT).eq('code', 'B7-MATERIALS').maybeSingle();
check('lesson content query works with the pupil session', !res.error && res.data !== null, res.error?.message);
check('no accepted answers in what the phone reads', !JSON.stringify(res.data).includes('accepted_answers'));

const topic = toTopicContent(res.data);
const parts = topic.segmentCodes.filter((c) => c !== 'OV');
check('lesson segments in order', parts.length >= 1, topic.segmentCodes.join(','));
for (const code of parts) {
  const s = topic.segments[code];
  const items = s?.checkItems ?? [];
  const questions = new Set(items.map((i) => i.question));
  check(
    `${code}: one question for each of tries 1 to 3, all different`,
    items.map((i) => i.tryNumber).join(',') === '1,2,3' && questions.size === 3,
    `${items.length} items`,
  );
  check(`${code}: 3 tap options for every try`, items.every((i) => i.tapOptions.length === 3));
  check(
    `${code}: one correct-tap flag per option, exactly one correct (D-56)`,
    items.every((i) => i.tapCorrect.length === 3 && i.tapCorrect.filter(Boolean).length === 1),
    items.map((i) => JSON.stringify(i.tapCorrect)).join(' '),
  );
  check(`${code}: every try has its reference reasoning (S23)`, items.every((i) => i.referenceReasoning.trim().length > 0));
  const words = (s?.workedExample?.text ?? '').trim().split(/\s+/).filter(Boolean).length;
  check(`${code}: a worked example under 120 words (S23)`, words > 0 && words < 120, `${words} words`);
  check(`${code}: at least 2 versions with tag lists`, (s?.versions.length ?? 0) >= 2 && s!.versions.every((v) => Array.isArray(v.interestTags)));
}

const pupil = await client.from('pupils').select('id').eq('user_id', signIn.data.user.id).maybeSingle();
const profile = await client.from('profiles').select('interests').eq('pupil_id', pupil.data?.id ?? '').maybeSingle();
check('P1 can read their own interests', !profile.error, profile.error?.message);
const interests = profile.data?.interests ?? [];
const first = topic.segments['1A'];
if (first) {
  const plan = planTry(initialSegmentState, first.versions, interests);
  console.log(`      1A for P1 (interests: ${interests.join(', ') || 'none'}): ${JSON.stringify(plan)}`);
  check('1A try 1 shows a video version', plan.kind === 'video');

  // S23: the outcome path on the real 1A content, through the same rules the screen uses.
  let st: SegmentState = initialSegmentState;
  const apply = (e: SegmentEvent) => {
    const r = reduceSegment(st, e);
    if (!r.ok) throw new Error(r.reason);
    st = r.state;
    return r.effects;
  };
  apply({ type: 'started' });
  const shown: string[] = [];
  let effects: { type: string }[] = [];
  for (let t = 1; t <= 3; t++) {
    const p = planTry(st, first.versions, interests);
    shown.push(p.kind === 'video' ? p.label : p.kind);
    if (t > 1) check(`1A try ${t}: "Let's look at it another way."`, outcomeOf(st, p).kind === 'anotherWay');
    effects = apply({ type: 'attemptJudged', versionLabel: p.kind === 'video' ? p.label : null, answerCorrect: false, reasoningSound: false, codes: [] });
  }
  console.log(`      1A, three failed tries show: ${shown.join(' then ')}`);
  check('1A: try 2 is a different version', shown[1] !== shown[0] && shown[1] !== 'workedExample');
  check('1A: with 2 versions, try 3 is the worked example', first.versions.length !== 2 || shown[2] === 'workedExample');
  const end = planTry(st, first.versions, interests);
  check(`1A: after 3 failed tries, "We'll come back to this one" and a stalled flag`, outcomeOf(st, end).kind === 'comeBack' && st.status === 'moved_on' && effects.some((e) => e.type === 'raiseStalledFlag'));
  apply({ type: 'movedOn' });
  apply({ type: 'returnedLater' });
  const back = planTry(st, first.versions, interests, { a: 1, b: 2 });
  check('1A: a return opens a fresh 3 tries with a video', st.triesUsed === 0 && st.round === 2 && back.kind === 'video' && outcomeOf(st, back).kind === 'none');
  effects = apply({ type: 'attemptJudged', versionLabel: back.kind === 'video' ? back.label : null, answerCorrect: true, reasoningSound: true, codes: [] });
  const done = outcomeOf(st, planTry(st, first.versions, interests));
  check('1A: then a good answer is "Well reasoned" and clears the flag', done.kind === 'complete' && effects.some((e) => e.type === 'clearStalledFlag'));
  const last = parts[parts.length - 1] ?? '';
  check(`After the last part (${last}) "Next part" goes to the exam`, nextPart(topic.segmentCodes, last).kind === 'exam');
}

await client.auth.signOut();
console.log(failures === 0 ? '\nAll PASS' : `\n${failures} FAIL`);
process.exit(failures === 0 ? 0 : 1);
