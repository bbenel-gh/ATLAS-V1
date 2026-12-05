import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { useLook } from './AppearanceProvider';
import type { Look } from './themes';

/**
 * Styles that follow the pupil's look (D-85). Write the styles as a function
 * of the look; they are built once per look and cached, so switching look in
 * Settings restyles every screen at once without rebuilding styles each render.
 *
 * Usage:
 *   const useStyles = makeStyles((look) => ({
 *     title: { color: look.c.text },
 *     box: { ...look.card },
 *   }));
 *   function Thing() { const styles = useStyles(); ... }
 */
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function makeStyles<T extends NamedStyles<T>>(build: (look: Look) => T): () => T {
  const cache = new Map<string, T>();
  return function useStyles(): T {
    const look = useLook();
    let styles = cache.get(look.key);
    if (!styles) {
      styles = StyleSheet.create(build(look));
      cache.set(look.key, styles);
    }
    return styles;
  };
}
