import { useEffect } from 'react';

import { releaseWarm, warmVideo } from '@/data/videoStream';
import { useVideoQuality } from '@/data/videoQuality';
import type { PreloadTarget } from '@/domain/streamPlan';
import { pickVideo, type TopicMedia } from '@/domain/videoPlan';

/**
 * Warms up the one next video that is already decided (D-82,
 * src/domain/streamPlan.ts), in memory only. `currentSegment` names the part
 * on screen, for a next-try target. Released when the screen closes.
 */
export function usePreload(media: TopicMedia | null, currentSegment: string, target: PreloadTarget | null): void {
  const quality = useVideoQuality((q) => q.quality);
  const segmentCode = target ? (target.kind === 'nextPart' ? target.segmentCode : currentSegment) : null;
  const version = media && target ? media.versions.find((v) => v.segmentCode === segmentCode && v.label === target.label) : undefined;
  const url = version ? pickVideo(version, quality).url : null;
  useEffect(() => {
    warmVideo(url);
  }, [url]);
  useEffect(() => releaseWarm, []);
}
