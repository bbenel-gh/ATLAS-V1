import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useAppearance } from '@/components/common/AppearanceProvider';
import { COPY } from '@/components/common/copy';
import { IconButton } from '@/components/common/IconButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';
import { LookTile } from '@/components/settings/LookTile';
import { PALETTE_IDS, STYLE_IDS, usesBlur } from '@/domain/appearance';

/**
 * Settings: the pupil's own look (D-85). Two choices, Colours and Style, mixed
 * freely. A tap changes the whole app at once, this screen included, and the
 * choice is kept on this phone. Opened from the Home header.
 */
export default function Settings() {
  const router = useRouter();
  const styles = useStyles();
  const { appearance, setAppearance, blurCapable } = useAppearance();
  const t = COPY.settings;

  const choose = (next: typeof appearance) => setAppearance?.(next);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <Screen>
      <View style={styles.header}>
        <IconButton icon="arrow-left" accessibilityLabel={t.back} onPress={back} />
        <Heading size="title" style={styles.title}>
          {t.title}
        </Heading>
      </View>
      <Body muted>{t.intro}</Body>

      <View style={styles.section}>
        <Heading size="heading">{t.colours}</Heading>
        <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t.colours}>
          {PALETTE_IDS.map((palette) => (
            <LookTile
              key={palette}
              look={{ palette, style: appearance.style }}
              name={t.palette[palette].name}
              hint={t.palette[palette].hint}
              selected={appearance.palette === palette}
              onPress={() => choose({ ...appearance, palette })}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Heading size="heading">{t.style}</Heading>
        <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t.style}>
          {STYLE_IDS.map((style) => (
            <LookTile
              key={style}
              look={{ palette: appearance.palette, style }}
              name={t.styles[style].name}
              hint={t.styles[style].hint}
              selected={appearance.style === style}
              onPress={() => choose({ ...appearance, style })}
            />
          ))}
          {/* An odd number of styles: an empty cell keeps the last tile the same width. */}
          {STYLE_IDS.length % 2 === 1 ? <View style={styles.spacer} /> : null}
        </View>
        {!blurCapable && usesBlur(appearance.style) ? <Body muted>{t.noBlur}</Body> : null}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm },
  title: { flex: 1 },
  section: { gap: spacing.md, paddingTop: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  spacer: { flex: 1, minWidth: 140 },
}));
