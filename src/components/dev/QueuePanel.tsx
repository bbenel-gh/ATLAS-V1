import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/common/PillButton';
import { Body, Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { devQueueCounts, runQueues, useQueueState } from '@/data/offlineQueue';
import { signedInUserId } from '@/data/pupilAuth';
import { oldestAgeMs, QUEUE_ORDER, type QueueName } from '@/domain/queueRules';

/**
 * Dev builds only (runbook S39 item 1): the offline queues at a glance. Items
 * waiting per queue for the signed-in pupil, how long the oldest has waited,
 * and the last error. Loaded from /dev/components only in dev builds.
 */
export const DEV_QUEUE_MARKER = 'atlas-dev-queue-view';

const age = (ms: number | null) => (ms === null ? 'none waiting' : ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`);

export function QueuePanel() {
  const runs = useQueueState((s) => s.runs);
  const [counts, setCounts] = useState<Awaited<ReturnType<typeof devQueueCounts>> | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    const t = setInterval(refresh, 5_000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    let live = true;
    void (async () => {
      const userId = await signedInUserId();
      const next = userId ? await devQueueCounts(userId) : null;
      if (!live) return;
      setCounts(next);
      setNow(Date.now());
    })();
    return () => {
      live = false;
    };
  }, [tick]);

  const oldest = oldestAgeMs(QUEUE_ORDER.map((q) => runs[q].pendingSince), now);
  return (
    <View style={styles.stack}>
      <Label>{DEV_QUEUE_MARKER}</Label>
      {counts ? null : <Body muted>No pupil signed in.</Body>}
      {QUEUE_ORDER.map((q: QueueName) => (
        <Body key={q} muted>
          {q}: {counts?.[q] ?? 0} waiting, {runs[q].failures} failed tries
          {runs[q].lastError ? `, last error ${runs[q].lastError}` : ''}
        </Body>
      ))}
      <Body muted>Unsaved exam papers waiting: {counts?.unsavedPapers ?? 0}</Body>
      <Body>Oldest item: {age(oldest)}</Body>
      <PillButton variant="secondary" label="Send now" onPress={() => void runQueues('appOpen').then(refresh)} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
});
