import { StyleSheet, View } from 'react-native';

import { Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';

import { SmallButton } from './SmallButton';

/** A row of filter choices. The chosen one is marked with a dot and in words, never colour alone. */
export function Chips<K extends string | null>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <View style={styles.chipRow}>
      <Label>{label}</Label>
      {options.map((o) => (
        <SmallButton
          key={o.key ?? 'all'}
          label={`${o.key === value ? '● ' : ''}${o.label}`}
          accessibilityLabel={`${label}: ${o.label}${o.key === value ? ', chosen' : ''}`}
          onPress={() => onChange(o.key)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
});
