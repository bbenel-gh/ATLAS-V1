import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { CalmError } from '@/components/common/CalmError';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Body, Heading } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import { fetchAiUsage, saveGlobalCap, saveHandwritingEnabled } from '@/data/adminAiUsage';
import { callsToday, parseGlobalCap, todayLine, usageLines, type UsageLine } from '@/domain/aiUsage';

import { ADMIN_COPY } from './adminCopy';
import { Table, type Column } from './Table';
import { makeStyles } from '@/components/common/useThemedStyles';

const C = ADMIN_COPY.aiUsage;
export const AI_USAGE_REFRESH_MS = 60_000;

/**
 * AI usage, admin only (S37, D-75; runbook S26 item 4; CLAUDE.md rule 13).
 * Counts only, never pupil text. The admin sets the global daily cap here.
 */
export function AiUsagePage() {
  const q = useQuery({ queryKey: ['adminAiUsage'], queryFn: () => fetchAiUsage(), refetchInterval: AI_USAGE_REFRESH_MS });

  if (q.isPending) return <LoadingCalm />;
  if (q.isError) return <CalmError message={C.loadFailed} onRetry={() => void q.refetch()} />;

  const now = new Date();
  const lines = usageLines(q.data.rows, now);
  const columns: Column<UsageLine>[] = [
    { key: 'day', title: C.day, render: (l) => l.day },
    { key: 'job', title: C.job, flex: 2, render: (l) => l.jobLabel },
    { key: 'calls', title: C.calls, render: (l) => String(l.calls) },
    { key: 'failed', title: C.failed, render: (l) => l.failedLine },
    { key: 'latency', title: C.latency, render: (l) => l.latency },
    { key: 'cap', title: C.pupilsAtCap, render: (l) => String(l.pupilsAtCap) },
  ];

  return (
    <>
      <Heading>{C.title}</Heading>
      <Body muted>{C.intro}</Body>
      <CapBox calls={callsToday(q.data.rows, now)} cap={q.data.globalCap} />
      <HandwritingBox on={q.data.handwriting} />
      <Table columns={columns} rows={lines} rowKey={(l) => `${l.day}-${l.job}`} empty={C.none} />
    </>
  );
}

/** S40 (D-78): the photo of handwriting switch. Off until the B12 check passes. */
function HandwritingBox({ on }: { on: boolean }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const flip = useMutation({
    mutationFn: () => saveHandwritingEnabled(!on),
    onSuccess: async () => {
      setMessage(C.switchSaved);
      await queryClient.invalidateQueries({ queryKey: ['adminAiUsage'] });
    },
    onError: () => setMessage(C.saveFailed),
  });
  return (
    <View style={styles.box}>
      <Heading size="heading">{C.handwritingTitle}</Heading>
      <Body>{on ? C.handwritingOn : C.handwritingOff}</Body>
      <Body muted>{C.handwritingHint}</Body>
      {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
      <View style={styles.actions}>
        <PillButton variant="secondary" label={on ? C.turnOff : C.turnOn} onPress={() => flip.mutate()} disabled={flip.isPending} />
      </View>
    </View>
  );
}

function CapBox({ calls, cap }: { calls: number; cap: number }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const [text, setText] = useState(String(cap));
  const [message, setMessage] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () => {
      const parsed = parseGlobalCap(text);
      if (!parsed.ok) {
        setMessage(parsed.reason);
        return false;
      }
      await saveGlobalCap(parsed.value);
      return true;
    },
    onSuccess: async (saved) => {
      if (!saved) return;
      setMessage(C.saved);
      await queryClient.invalidateQueries({ queryKey: ['adminAiUsage'] });
    },
    onError: () => setMessage(C.saveFailed),
  });

  return (
    <View style={styles.box}>
      <Heading size="heading">{todayLine(calls, cap)}</Heading>
      <Body muted>{C.capHint}</Body>
      <TextField
        label={C.capLabel}
        accessibilityLabel={C.capLabel}
        value={text}
        onChangeText={(t) => {
          setText(t);
          setMessage(null);
        }}
        keyboardType="number-pad"
        maxLength={6}
      />
      {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
      <View style={styles.actions}>
        <PillButton label={C.save} onPress={() => save.mutate()} disabled={save.isPending} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  box: {
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: look.c.surface,
    borderWidth,
    borderColor: look.c.line,
    borderRadius: radius.card,
    maxWidth: 640,
  },
  actions: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
}));
