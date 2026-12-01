import { StyleSheet, View } from 'react-native';

import { PillButton } from '@/components/common/PillButton';
import { Body, Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { resetDataMeter, useDataMeter, type MeterTotals, type SpeedKind } from '@/data/dataMeter';
import { formatMb } from '@/domain/dataSize';

/**
 * Dev builds only (runbook S38 items 4 and 6): the numbers for
 * docs/data-use.md. Bytes this app run and per topic (kept across restarts),
 * and the last speed samples. Opened from /dev/components, which a release
 * build redirects away.
 */
export const DEV_DATA_METER_MARKER = 'atlas-dev-data-meter';

const line = (t: MeterTotals) =>
  `videos and photos ${formatMb(t.video)} MB, content ${formatMb(t.content)} MB, AI ${formatMb(t.ai)} MB, other ${formatMb(t.api)} MB, total ${formatMb(t.video + t.content + t.ai + t.api)} MB`;

const SPEED_LABEL: Record<SpeedKind, string> = {
  coldStart: 'Cold start (JS start to first screen)',
  screenChange: 'Screen change (route to first frame)',
  videoStart: 'Video start (board shown to first frame)',
};

export function DataMeterPanel() {
  const { session, byTopic, speed } = useDataMeter();
  const slowest = (kind: SpeedKind) => {
    const list = speed.filter((s) => s.kind === kind).map((s) => s.ms);
    return list.length === 0 ? 'none yet' : `${list.length} samples, slowest ${Math.max(...list)} ms, last ${list[list.length - 1]} ms`;
  };
  return (
    <View style={styles.stack}>
      <Label>{DEV_DATA_METER_MARKER}</Label>
      <Body>This app run: {line(session)}</Body>
      {Object.entries(byTopic).map(([topic, t]) => (
        <Body key={topic} muted>
          {topic}: {line(t)}
        </Body>
      ))}
      {(Object.keys(SPEED_LABEL) as SpeedKind[]).map((k) => (
        <Body key={k} muted>
          {SPEED_LABEL[k]}: {slowest(k)}
        </Body>
      ))}
      <PillButton variant="secondary" label="Reset the counters" onPress={resetDataMeter} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
});
