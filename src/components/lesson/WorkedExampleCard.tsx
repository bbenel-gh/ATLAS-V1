import { useEffect, useState } from 'react';
import { Image, StyleSheet } from 'react-native';

import { Card } from '@/components/common/Card';
import { COPY } from '@/components/common/copy';
import { Body } from '@/components/common/Text';
import { colors, radius } from '@/components/common/theme';
import type { WorkedExample } from '@/data/segmentContent';
import { localPhotoFor } from '@/data/videoCache';

/**
 * The worked-example card (runbook S23 item 3, FR-20): shown instead of a
 * video when no unseen version is left, then the next try's question. Text
 * plus photo in a Card. A photo that does not load (no data, or none yet) is
 * left out quietly: the text alone is enough, and the pupil is never stuck.
 *
 * S38: the photo downloaded with the topic is used first, so it shows offline.
 */
export function WorkedExampleCard({
  example,
  topicCode,
  segmentCode,
}: {
  example: WorkedExample | null;
  topicCode?: string;
  segmentCode?: string;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [local, setLocal] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (topicCode && segmentCode) {
      void localPhotoFor(topicCode, segmentCode)
        .then((uri) => live && setLocal(uri))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [topicCode, segmentCode]);
  const remote = example?.photoUrl ?? null;
  const photo = photoFailed ? null : (local ?? remote);
  return (
    <Card>
      <Body muted>{COPY.segment.workedExample}</Body>
      {photo ? (
        <Image
          source={{ uri: photo }}
          accessibilityLabel={COPY.segment.workedExamplePhoto}
          style={styles.photo}
          resizeMode="contain"
          onError={() => {
            // The phone copy failed: try the link once; that failing too leaves the text alone.
            if (local && photo === local) setLocal(null);
            else setPhotoFailed(true);
          }}
        />
      ) : null}
      <Body>{example?.text ?? ''}</Body>
    </Card>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card, backgroundColor: colors.paper },
});
