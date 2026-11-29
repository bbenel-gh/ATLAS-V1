import { useEffect, useState } from 'react';

import { Card } from '@/components/common/Card';
import { Body } from '@/components/common/Text';
import { fetchMarkingStatus } from '@/data/exam';
import { ASK_EVERY_MS, markingLines, shouldAskAgain, type MarkingStatus } from '@/domain/markingStatus';

/**
 * After hand-in (runbook S30 item 3; FR-30; D-68): how marking is going, never
 * a mark. A borderline answer shows "Being checked by a teacher" until an admin
 * approves it. Asks again every 10 seconds while marking. Offline it shows nothing.
 */
export function MarkingStatusCard({ attemptId }: { attemptId: string }) {
  const [status, setStatus] = useState<MarkingStatus | null>(null);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const ask = async () => {
      const s = await fetchMarkingStatus(attemptId);
      if (!live) return;
      if (s) setStatus(s);
      if (shouldAskAgain(s?.state ?? null, Date.now() - started)) timer = setTimeout(() => void ask(), ASK_EVERY_MS);
    };
    void ask();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [attemptId]);

  if (!status) return null;
  const lines = markingLines(status);
  return (
    <Card>
      <Body accessibilityLiveRegion="polite">{lines.summary}</Body>
      {lines.questions.map((q) => (
        <Body key={q}>{q}</Body>
      ))}
    </Card>
  );
}
