import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, Paths } from 'expo-file-system';
import { createVideoPlayer, type VideoPlayer, type VideoSource } from 'expo-video';

/**
 * Live lesson video (D-82, specs/video-board.md P3, P12). Videos, posters,
 * captions and worked-example photos stream from R2. Nothing is written to the
 * phone's storage: no download, no cache folder, no manifest.
 *
 * One player at most is warmed up ahead, in memory, for the next video that is
 * already decided (src/domain/streamPlan.ts). The board that plays that video
 * takes the warm player over, so the buffered start is not thrown away.
 */

/** The source for every lesson video: the stream only, never expo-video's disk cache. */
export function streamSource(url: string): VideoSource {
  return { uri: url, useCaching: false };
}

let warm: { url: string; player: VideoPlayer } | null = null;

/** Warms up the next decided video, replacing any other warm one. null releases it. */
export function warmVideo(url: string | null): void {
  if (warm?.url === url) return;
  releaseWarm();
  if (!url) return;
  try {
    const player = createVideoPlayer(streamSource(url));
    player.muted = true;
    player.loop = false;
    warm = { url, player };
  } catch (e) {
    // Warming up is only a head start; the board streams the video either way.
    console.warn('warmVideo failed', e);
  }
}

/** The warm player for this video, handed over once; null when none was warmed. */
export function takeWarmPlayer(url: string): VideoPlayer | null {
  if (warm?.url !== url) return null;
  const { player } = warm;
  warm = null;
  player.muted = false;
  return player;
}

/** Releases the warm player, if any. */
export function releaseWarm(): void {
  if (!warm) return;
  try {
    warm.player.release();
  } catch (e) {
    console.warn('releaseWarm failed', e);
  }
  warm = null;
}

const CAPTIONS_TIMEOUT_MS = 10_000;

/** A caption file's text, read over the network. Empty text when it fails, so the video still plays (P7). */
export async function fetchCaptions(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CAPTIONS_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res.ok ? await res.text() : '';
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/** Where builds before D-82 saved lesson media, and the prefix of their manifests. */
const OLD_MEDIA_FOLDER = 'media';
const OLD_MANIFEST_PREFIX = 'atlas.media.';

/**
 * At app start: deletes any lesson media saved by a build before D-82 (the
 * 2 Dec APK downloaded whole topics), so no lesson stays on the phone.
 */
export async function sweepSavedMedia(): Promise<void> {
  try {
    const dir = new Directory(Paths.document, OLD_MEDIA_FOLDER);
    if (dir.exists) dir.delete();
  } catch (e) {
    console.warn('sweepSavedMedia folder failed', e);
  }
  try {
    const keys = await AsyncStorage.getAllKeys();
    const old = keys.filter((k) => k.startsWith(OLD_MANIFEST_PREFIX));
    if (old.length > 0) await AsyncStorage.multiRemove(old);
  } catch (e) {
    console.warn('sweepSavedMedia manifests failed', e);
  }
}
