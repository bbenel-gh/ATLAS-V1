import { useRouter } from 'expo-router';

import { COPY } from '@/components/common/copy';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body } from '@/components/common/Text';

/** An address with no page (runbook S39 item 2: unknown route). Calm words and a way back, never an error. */
export default function NotFound() {
  const router = useRouter();
  return (
    <Screen>
      <Body>{COPY.notFound}</Body>
      <PillButton label={COPY.notFoundButton} onPress={() => router.replace('/')} />
    </Screen>
  );
}
