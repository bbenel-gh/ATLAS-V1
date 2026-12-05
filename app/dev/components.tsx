import * as Sentry from '@sentry/react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { View } from 'react-native';

import { useAppearance } from '@/components/common/AppearanceProvider';
import { CalmError } from '@/components/common/CalmError';
import { Card } from '@/components/common/Card';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading, Label } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { board, fonts, spacing } from '@/components/common/theme';
import { useReducedMotion } from '@/components/common/useReducedMotion';
import { TopicCard } from '@/components/home/HomeCards';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { LookTile } from '@/components/settings/LookTile';
import { FAKE_PREREQ, useDevFlags } from '@/data/devFlags';
import { PALETTE_IDS, STYLE_IDS, parseAppearance } from '@/domain/appearance';
import { devMakeRecheckDue } from '@/data/recheck';
import { checkSupabaseHealth, type HealthResult } from '@/data/health';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * Dev-only gallery of every shared component. In a release build __DEV__ is
 * false and this route sends the person back to the start.
 */
// S38: the data and speed meter, loaded only in dev builds so release bundles leave it out (check:stripped).
const DataMeterPanel: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/components/dev/DataMeterPanel') as typeof import('@/components/dev/DataMeterPanel')).DataMeterPanel
  : null;
// S39: the offline queue view, dev builds only.
const QueuePanel: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/components/dev/QueuePanel') as typeof import('@/components/dev/QueuePanel')).QueuePanel
  : null;

export default function DevComponentsRoute() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }
  return <DevComponents />;
}

function DevComponents() {
  const styles = useStyles();
  const [text, setText] = useState('');
  const [presses, setPresses] = useState(0);
  const reduceMotion = useReducedMotion();

  return (
    <Screen>
      <Label>Dev only</Label>
      <Heading size="display">Components</Heading>
      <Body muted>Reduced motion is {reduceMotion ? 'on' : 'off'}.</Body>

      <Section title="Look (D-85)">
        <LookSwitcher />
        <TopicCard title="Materials" parts={5} done={2} label="From your class" onPress={() => undefined} />
        <View style={styles.pills}>
          <ChoicePill kind="radio" label="Science" selected onPress={() => undefined} />
          <ChoicePill kind="radio" label="Maths" selected={false} onPress={() => undefined} />
        </View>
      </Section>

      <Section title="atlas-dev and Sentry">
        <HealthCheck />
        <TestError />
      </Section>

      <Section title="Home (S15)">
        <FakePrerequisiteSwitch />
      </Section>

      <Section title="Re-check (S33)">
        <RecheckDue />
      </Section>

      <Section title="Data use and speed (S38)">
        {DataMeterPanel ? <DataMeterPanel /> : null}
      </Section>

      <Section title="Offline queues (S39)">
        {QueuePanel ? <QueuePanel /> : null}
      </Section>
      <Section title="Board video test (S16)">
        <BoardVideoTest />
      </Section>

      <Section title="Text">
        <Heading size="title">Heading title, Fraunces 28</Heading>
        <Heading size="heading">Heading heading, Fraunces 20</Heading>
        <Body>Body text, Inter 16. Calm, short sentences in the second person.</Body>
        <Body muted>Body muted, textSoft.</Body>
        <Label>Label, IBM Plex Mono</Label>
      </Section>

      <Section title="PillButton">
        <PillButton label={`Primary, pressed ${presses}`} onPress={() => setPresses((n) => n + 1)} />
        <PillButton
          variant="secondary"
          label="Secondary"
          onPress={() => setPresses((n) => n + 1)}
        />
        <PillButton label="Disabled" disabled onPress={() => undefined} />
      </Section>

      <Section title="Card">
        <Card>
          <Heading size="heading">Segment 1A</Heading>
          <Body>A card in the chosen style.</Body>
        </Card>
      </Section>

      <Section title="TextField">
        <TextField
          label="Your answer"
          accessibilityLabel="Your answer"
          placeholder="Type here"
          value={text}
          onChangeText={setText}
        />
      </Section>

      <Section title="CalmError">
        <CalmError message="We could not load this video." onRetry={() => undefined} />
      </Section>

      <Section title="LoadingCalm">
        <LoadingCalm />
      </Section>

      <Section title="Board fonts">
        <View style={styles.board}>
          <Body style={styles.hand}>Your turn</Body>
        </View>
      </Section>
    </Screen>
  );
}

/**
 * D-85: every palette and style, the frosted-fill switch, and a `?look=night.glass`
 * link so a screenshot can open the gallery in any look.
 */
function LookSwitcher() {
  const styles = useStyles();
  const { appearance, setAppearance, blurCapable } = useAppearance();
  const forceFrosted = useDevFlags((s) => s.forceFrosted);
  const setForceFrosted = useDevFlags((s) => s.setForceFrosted);
  const { look } = useLocalSearchParams<{ look?: string }>();
  useEffect(() => {
    if (!look) return;
    const [palette, style] = look.split('.');
    setAppearance?.(parseAppearance(JSON.stringify({ palette, style })));
  }, [look, setAppearance]);

  return (
    <View style={styles.pills}>
      {PALETTE_IDS.map((palette) => (
        <LookTile
          key={palette}
          look={{ palette, style: appearance.style }}
          name={palette}
          hint="palette"
          selected={appearance.palette === palette}
          onPress={() => setAppearance?.({ ...appearance, palette })}
        />
      ))}
      {STYLE_IDS.map((style) => (
        <LookTile
          key={style}
          look={{ palette: appearance.palette, style }}
          name={style}
          hint="style"
          selected={appearance.style === style}
          onPress={() => setAppearance?.({ ...appearance, style })}
        />
      ))}
      <PillButton
        variant="secondary"
        label={`Frosted fill forced: ${forceFrosted ? 'on' : 'off'} (blur capable: ${blurCapable ? 'yes' : 'no'})`}
        onPress={() => setForceFrosted(!forceFrosted)}
      />
    </View>
  );
}

/**
 * Runbook S33 item 6: the signed-in test pupil's mastered topics get their
 * re-check due now (atlas-dev only, through dev-recheck). Reopen the app.
 */
function RecheckDue() {
  const styles = useStyles();
  const [state, setState] = useState<'idle' | 'working' | 'done' | 'refused'>('idle');
  const run = async () => {
    setState('working');
    setState((await devMakeRecheckDue()) ? 'done' : 'refused');
  };
  return (
    <View style={styles.stack}>
      <PillButton variant="secondary" label="Make re-check due now" onPress={() => void run()} />
      {state === 'working' ? <LoadingCalm /> : null}
      {state === 'done' ? <Body>Done. Close and reopen the app, or go to Home.</Body> : null}
      {state === 'refused' ? <Body>Not changed. Sign in as a test pupil with mastery, on atlas-dev.</Body> : null}
    </View>
  );
}

/** Calls the atlas-dev auth health endpoint. Shows the project ref to compare with the dashboard. */
function HealthCheck() {
  const styles = useStyles();
  const [state, setState] = useState<'idle' | 'checking' | HealthResult>('idle');

  const run = async () => {
    setState('checking');
    setState(await checkSupabaseHealth());
  };

  return (
    <View style={styles.stack}>
      <PillButton variant="secondary" label="Check connection" onPress={run} />
      {state === 'checking' ? <LoadingCalm /> : null}
      {typeof state === 'object' && state.ok ? (
        <Body>Connected to atlas-dev. Project ref {state.projectRef}.</Body>
      ) : null}
      {typeof state === 'object' && !state.ok ? (
        <CalmError message="We could not reach atlas-dev." onRetry={run} />
      ) : null}
    </View>
  );
}

/**
 * Throws a test error and sends it to Sentry with fake pupil fields attached.
 * In Sentry, the event should show `segment` but not `name` or `answer`.
 */
function TestError() {
  const styles = useStyles();
  const [sent, setSent] = useState<string | null>(null);

  const send = () => {
    try {
      throw new Error('ATLAS test error from the dev screen');
    } catch (error) {
      const id = Sentry.captureException(error, {
        extra: { name: 'Test Pupil', answer: 'test answer', segment: '1A' },
      });
      setSent(id);
    }
  };

  return (
    <View style={styles.stack}>
      <PillButton variant="secondary" label="Send test error" onPress={send} />
      {sent ? <Body muted>Test error sent. Event id {sent}.</Body> : null}
    </View>
  );
}

/**
 * Runbook S15 item 6: gives the Materials topic a fake prerequisite, so the
 * "I'd suggest this first" nudge shows on a phone. Kept on the phone across
 * restarts until switched off. Has no effect in a release build.
 */
function FakePrerequisiteSwitch() {
  const on = useDevFlags((s) => s.fakePrerequisite);
  const setOn = useDevFlags((s) => s.setFakePrerequisite);
  return (
    <>
      <Body>
        Fake prerequisite on {FAKE_PREREQ.topicCode}: {on ? 'on' : 'off'}. When on, opening the topic from Home shows the nudge.
      </Body>
      <PillButton
        variant={on ? 'primary' : 'secondary'}
        label={on ? 'Turn the fake prerequisite off' : 'Turn the fake prerequisite on'}
        onPress={() => setOn(!on)}
      />
    </>
  );
}

/**
 * Runbook S16 item 5: opens the Materials topic, which streams the overview on
 * the board (D-82: nothing is downloaded). Needs a signed-in test pupil.
 */
function BoardVideoTest() {
  const router = useRouter();
  return (
    <>
      <Body>Opens {FAKE_PREREQ.topicCode}: the overview streams on the board. Sign in as a test pupil first.</Body>
      <PillButton label="Board video test" onPress={() => router.push({ pathname: '/topic/[id]', params: { id: FAKE_PREREQ.topicCode } })} />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Label>{title}</Label>
      {children}
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  section: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: look.c.line,
  },
  stack: { gap: spacing.sm },
  board: {
    backgroundColor: board.board,
    padding: spacing.lg,
  },
  hand: {
    fontFamily: fonts.hand,
    fontSize: 28,
    lineHeight: 36,
    color: board.boardInk,
  },
}));
