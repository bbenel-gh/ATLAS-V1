import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/common/Card';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PHOTO_COPY } from '@/components/common/photoCopy';
import { PillButton } from '@/components/common/PillButton';
import { Body } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { spacing } from '@/components/common/theme';
import { WHY_COPY } from '@/components/common/whyCopy';
import { fetchHandwritingEnabled, forgetPhotos, readHandwriting, takeHandwritingPhoto } from '@/data/handwriting';
import { CHECK_TEXT_MAX } from '@/domain/check';
import { photoOptionShown, readBackLine } from '@/domain/handwriting';

export type PhotoTarget = { segmentCode: string; questionId: string };

type Step =
  | { kind: 'idle' }
  | { kind: 'busy'; label: string | undefined }
  | { kind: 'confirm'; text: string; low: boolean }
  | { kind: 'message'; text: string };

/**
 * "Take a photo of my writing" (runbook S40 items 1 and 3; D-78). Under the
 * answer or reason box on a segment question only, online, with the admin
 * switch on, never on tap-only parts. The pupil always sees what was read
 * ("I read: <text>. Is that right?"), can change it, and nothing is checked
 * until "Use this". The photo's files are deleted on "Use this", on a new
 * photo, and when this leaves the screen.
 */
export function PhotoAnswer({
  target,
  field,
  tapOnly,
  onConfirm,
}: {
  target: PhotoTarget;
  field: 'answer' | 'reason';
  tapOnly: boolean;
  onConfirm: (text: string) => void;
}) {
  const enabled = useQuery({ queryKey: ['handwritingEnabled'], queryFn: fetchHandwritingEnabled, staleTime: 60_000, retry: false });
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const files = useRef<string[]>([]);

  // Leaving the answer (next try, another screen, the app closing this view): the photo goes.
  useEffect(() => () => forgetPhotos(files.current), []);

  const forget = () => {
    forgetPhotos(files.current);
    files.current = [];
  };

  const take = async () => {
    forget();
    setStep({ kind: 'busy', label: undefined });
    const shot = await takeHandwritingPhoto();
    if (shot.kind === 'cancelled') return setStep({ kind: 'idle' });
    if (shot.kind === 'noCamera') return setStep({ kind: 'message', text: PHOTO_COPY.noCamera });
    if (shot.kind === 'tooBig') return setStep({ kind: 'message', text: PHOTO_COPY.tooBig });
    files.current = shot.photo.files;
    setStep({ kind: 'busy', label: PHOTO_COPY.reading });
    const read = await readHandwriting({ photo: shot.photo, segmentCode: target.segmentCode, questionId: target.questionId, field });
    // The text is all that is needed now; the photo goes at once whatever the answer.
    forget();
    if (read.kind === 'read') return setStep({ kind: 'confirm', text: read.text, low: read.lowConfidence });
    if (read.kind === 'safeguarding') return setStep({ kind: 'message', text: WHY_COPY.safeguarding });
    setStep({ kind: 'message', text: read.kind === 'unreadable' ? PHOTO_COPY.unreadable : PHOTO_COPY.typeInstead });
  };

  const shown = photoOptionShown({ online: enabled.isSuccess, switchOn: enabled.data === true, tapOnly, where: 'segment' });
  if (!shown) return null;

  if (step.kind === 'busy') return <LoadingCalm label={step.label} />;

  if (step.kind === 'confirm') {
    return (
      <Card style={styles.stack}>
        <Body accessibilityLiveRegion="polite">{readBackLine(step.text)}</Body>
        {step.low ? <Body muted>{PHOTO_COPY.lowConfidence}</Body> : null}
        <TextField
          accessibilityLabel={PHOTO_COPY.editLabel}
          value={step.text}
          onChangeText={(text) => setStep({ ...step, text })}
          multiline
          maxLength={CHECK_TEXT_MAX}
        />
        <View style={styles.row}>
          <PillButton
            label={PHOTO_COPY.useThis}
            disabled={step.text.trim() === ''}
            onPress={() => {
              onConfirm(step.text.trim());
              setStep({ kind: 'idle' });
            }}
          />
          <PillButton variant="secondary" label={PHOTO_COPY.another} onPress={() => void take()} />
        </View>
      </Card>
    );
  }

  return (
    <View style={styles.stack}>
      {step.kind === 'message' ? <Body accessibilityLiveRegion="polite">{step.text}</Body> : null}
      <Pressable accessibilityRole="button" onPress={() => void take()} style={styles.quiet} hitSlop={8}>
        <Body muted>{step.kind === 'message' ? PHOTO_COPY.another : PHOTO_COPY.take}</Body>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quiet: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
});
