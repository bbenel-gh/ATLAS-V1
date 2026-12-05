import { useState } from 'react';
import { Image } from 'react-native';

import { Card } from '@/components/common/Card';
import { COPY } from '@/components/common/copy';
import { Body } from '@/components/common/Text';
import { radius } from '@/components/common/theme';
import type { WorkedExample } from '@/data/segmentContent';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * The worked-example card (runbook S23 item 3, FR-20): shown instead of a
 * video when no unseen version is left, then the next try's question. Text
 * plus photo in a Card. A photo that does not load (no data, or none yet) is
 * left out quietly: the text alone is enough, and the pupil is never stuck.
 *
 * D-82: the photo loads live from its link; nothing is saved to the phone.
 */
export function WorkedExampleCard({ example }: { example: WorkedExample | null }) {
  const styles = useStyles();
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = photoFailed ? null : (example?.photoUrl ?? null);
  return (
    <Card>
      <Body muted>{COPY.segment.workedExample}</Body>
      {photo ? (
        <Image
          source={{ uri: photo }}
          accessibilityLabel={COPY.segment.workedExamplePhoto}
          style={styles.photo}
          resizeMode="contain"
          onError={() => setPhotoFailed(true)}
        />
      ) : null}
      <Body>{example?.text ?? ''}</Body>
    </Card>
  );
}

const useStyles = makeStyles((look) => ({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card, backgroundColor: look.c.bg },
}));
