import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { PillButton } from '@/components/common/PillButton';
import { COPY } from '@/components/common/copy';
import { spacing } from '@/components/common/theme';
import { useVideoQuality } from '@/data/videoQuality';
import { pickVideo, type VideoVersionMedia } from '@/domain/videoPlan';

import { BoardHeader } from './BoardHeader';
import { BoardVideo, type BoardVideoHandle } from './BoardVideo';

/**
 * One video version on its board: header (P10), the board with captions, and
 * after the end (P8) the "Watch again" control (P9) and whatever the parent
 * passes as `after` (S17: the overview questions; S21: the check question).
 *
 * D-82: the version streams live from R2 and nothing is saved. `rewatch` is
 * false once the pupil has sent their answer and reason: then there is no
 * "Watch again" and no back seek, and help comes from a different version.
 */
export function VersionBoard({
  version,
  breadcrumb,
  title,
  journey,
  visible,
  onBoardLayout,
  scrollToBoard,
  onEnded,
  rewatch = true,
  after,
}: {
  version: VideoVersionMedia;
  breadcrumb: string;
  title: string;
  journey: string;
  visible: number;
  onBoardLayout: (e: LayoutChangeEvent) => void;
  scrollToBoard: () => void;
  onEnded?: () => void;
  rewatch?: boolean;
  after?: ReactNode;
}) {
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const boardRef = useRef<BoardVideoHandle>(null);
  const quality = useVideoQuality((s) => s.quality);
  const videoUrl = pickVideo(version, quality).url;

  return (
    <>
      <BoardHeader breadcrumb={breadcrumb} title={title} journey={journey} />
      <View onLayout={onBoardLayout} style={styles.bleed}>
        <BoardVideo
          ref={boardRef}
          videoUrl={videoUrl}
          posterUrl={version.posterUrl}
          captionsUrl={version.captionsUrl}
          boardColour={version.boardColour}
          visible={visible}
          allowBack={rewatch}
          onEnded={() => {
            setEnded(true);
            onEnded?.();
          }}
          onFailed={() => setFailed(true)}
        />
      </View>
      {failed && !ended ? <View style={styles.after}>{after}</View> : null}
      {ended ? (
        <View style={styles.after}>
          {rewatch ? (
            <PillButton
              variant="secondary"
              label={COPY.board.watchAgain}
              onPress={() => {
                setEnded(false);
                boardRef.current?.replay();
                scrollToBoard();
              }}
            />
          ) : null}
          {after}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // The board runs edge to edge, past the Screen's 16 padding, so it reads as part of the page.
  bleed: { marginHorizontal: -spacing.lg },
  after: { gap: spacing.lg, alignItems: 'flex-start' },
});
