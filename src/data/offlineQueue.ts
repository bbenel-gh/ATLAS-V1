import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';

import {
  afterRun,
  initialRunState,
  onTrigger,
  QUEUE_ORDER,
  shouldProbe,
  shouldRun,
  type QueueName,
  type RunOutcome,
  type RunState,
  type Trigger,
} from '@/domain/queueRules';

import { syncChecks } from './checkQueue';
import { syncExam } from './examQueue';
import { checkSupabaseHealth } from './health';
import { syncLessons } from './lessonQueue';
import { syncOnboarding } from './onboarding';
import { syncOverview } from './overviewQueue';

/**
 * When the phone's offline queues send (runbook S39 item 1; rules in
 * src/domain/queueRules.ts; D-77). The five queues keep their own items on
 * the phone, per auth user, and their own send rules; this decides when they
 * run:
 *
 * - when the app opens and whenever it comes back to the front;
 * - when the network comes back: while items wait after a failed run, a tiny
 *   health check every 15 seconds says when the server answers again (no
 *   native network module needed, so no new build);
 * - after a failure: 10 s, 30 s, 2 min, 5 min, then every 10 min;
 * - otherwise every 3 minutes while the app is open.
 *
 * Every queue sends only with the session of the pupil whose items they are,
 * so on a shared phone items wait for their own pupil's next sign-in.
 */

const RUNNERS: Record<QueueName, () => Promise<RunOutcome>> = {
  onboarding: syncOnboarding,
  overview: syncOverview,
  lessons: syncLessons,
  checks: syncChecks,
  exam: syncExam,
};

const STATE_KEY = 'atlas.queueState';
const LOOP_MS = 5_000;

type QueueStore = { runs: Record<QueueName, RunState>; lastProbeAt: number | null };

const fresh = (): Record<QueueName, RunState> =>
  Object.fromEntries(QUEUE_ORDER.map((q) => [q, initialRunState()])) as Record<QueueName, RunState>;

/** Readable by the dev queue view. */
export const useQueueState = create<QueueStore>(() => ({ runs: fresh(), lastProbeAt: null }));

function save(): void {
  // Only times and error words: never an item. Kept so "oldest item" survives a restart.
  void AsyncStorage.setItem(STATE_KEY, JSON.stringify(useQueueState.getState().runs)).catch(() => undefined);
}

async function load(): Promise<void> {
  try {
    const text = await AsyncStorage.getItem(STATE_KEY);
    if (!text) return;
    const saved = JSON.parse(text) as Partial<Record<QueueName, RunState>>;
    // A new app run starts its backoff again; only "pending since" and the last error carry over.
    useQueueState.setState({
      runs: Object.fromEntries(
        QUEUE_ORDER.map((q) => [q, { ...initialRunState(), pendingSince: saved[q]?.pendingSince ?? null, lastError: saved[q]?.lastError ?? null }]),
      ) as Record<QueueName, RunState>,
    });
  } catch {
    // Fresh state is fine.
  }
}

let running: Promise<void> | null = null;

/** One pass over the queues, in order. A pass already running is not doubled. */
export function runQueues(trigger: Trigger): Promise<void> {
  running ??= pass(trigger).finally(() => {
    running = null;
  });
  return running;
}

async function pass(trigger: Trigger): Promise<void> {
  for (const name of QUEUE_ORDER) {
    const state = onTrigger(useQueueState.getState().runs[name], trigger);
    if (!shouldRun(state, trigger, Date.now())) continue;
    let run: RunOutcome;
    try {
      run = await RUNNERS[name]();
    } catch {
      run = { outcome: 'blocked', error: 'offline' };
    }
    const next = afterRun(state, run, Date.now());
    useQueueState.setState((s) => ({ runs: { ...s.runs, [name]: next } }));
  }
  save();
}

async function probe(): Promise<void> {
  const { runs, lastProbeAt } = useQueueState.getState();
  const now = Date.now();
  const waiting = QUEUE_ORDER.map((q) => runs[q]);
  const pending = waiting.some((r) => r.pendingSince !== null);
  const lastFailed = waiting.some((r) => r.failures > 0);
  if (!shouldProbe({ pending, lastFailed, lastProbeAt, now })) return;
  useQueueState.setState({ lastProbeAt: now });
  const health = await checkSupabaseHealth();
  if (health.ok) await runQueues('networkBack');
}

let started = false;

/** Once per app run, from app/_layout.tsx. */
export function startOfflineQueues(): void {
  if (started) return;
  started = true;
  void load().then(() => runQueues('appOpen'));
  setInterval(() => {
    void runQueues('tick');
    void probe();
  }, LOOP_MS);
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void runQueues('appOpen');
  });
}

/** Dev builds only (the dev queue view): items waiting per queue for the signed-in pupil. */
export async function devQueueCounts(userId: string): Promise<Record<QueueName, number> & { unsavedPapers: number }> {
  const counts = { onboarding: 0, overview: 0, lessons: 0, checks: 0, exam: 0, unsavedPapers: 0 };
  if (!__DEV__) return counts;
  console.info('atlas-dev-queue-view');
  const length = async (key: string) => {
    try {
      const list = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]') as unknown;
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  };
  const onboarding = await AsyncStorage.getItem(`atlas.onboarding.${userId}`).catch(() => null);
  counts.onboarding = onboarding && (JSON.parse(onboarding) as { pending?: boolean }).pending ? 1 : 0;
  counts.overview = await length(`atlas.overviewQueue.${userId}`);
  counts.lessons = await length(`atlas.lessonQueue.${userId}`);
  counts.checks = await length(`atlas.checkQueue.${userId}`);
  counts.exam = await length(`atlas.examQueue.${userId}`);
  counts.unsavedPapers = await length(`atlas.examUnsaved.${userId}`);
  return counts;
}
