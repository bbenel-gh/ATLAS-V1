import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { borderWidth, radius, spacing, typography } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';

export type Column<T> = {
  key: string;
  title: string;
  flex?: number;
  render: (row: T) => ReactNode;
};

/**
 * A laptop table: 1px line borders, no shadows (runbook S34 item 2).
 * Plain text cells render in Inter; a cell may also hold buttons.
 */
export function Table<T>({
  columns,
  rows,
  rowKey,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.table} accessibilityRole="list">
      <View style={[styles.row, styles.head]}>
        {columns.map((c) => (
          <View key={c.key} style={[styles.cell, { flex: c.flex ?? 1 }]}>
            <Text style={[typography.label, styles.headText]}>{c.title}</Text>
          </View>
        ))}
      </View>
      {rows.length === 0 ? (
        <View style={styles.row}>
          <View style={styles.cell}>
            <Text style={[typography.body, styles.muted]}>{empty}</Text>
          </View>
        </View>
      ) : (
        rows.map((row) => (
          <View key={rowKey(row)} style={styles.row}>
            {columns.map((c) => {
              const value = c.render(row);
              return (
                <View key={c.key} style={[styles.cell, { flex: c.flex ?? 1 }]}>
                  {typeof value === 'string' || typeof value === 'number' ? (
                    <Text style={[typography.body, styles.ink]}>{value}</Text>
                  ) : (
                    value
                  )}
                </View>
              );
            })}
          </View>
        ))
      )}
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  table: {
    borderWidth,
    borderColor: look.c.line,
    borderRadius: radius.card,
    backgroundColor: look.c.surface,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    borderTopWidth: borderWidth,
    borderTopColor: look.c.line,
    alignItems: 'center',
  },
  head: { borderTopWidth: 0, backgroundColor: look.c.bg },
  cell: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  headText: { color: look.c.textSoft, textTransform: 'uppercase' },
  ink: { color: look.c.text },
  muted: { color: look.c.textSoft },
}));
