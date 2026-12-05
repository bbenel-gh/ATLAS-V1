import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { DevSignOut } from '@/components/auth/DevSignOut';
import { CalmError } from '@/components/common/CalmError';
import { IconButton } from '@/components/common/IconButton';
import { COPY } from '@/components/common/copy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading, Label } from '@/components/common/Text';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import { NoteCard, TopicCard } from '@/components/home/HomeCards';
import { NudgeSheet, type Nudge } from '@/components/home/NudgeSheet';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { FAKE_PREREQ, useDevFlags } from '@/data/devFlags';
import { useHome } from '@/data/home';
import { fetchRecheckItems, recheckFinished, snoozedUntil } from '@/data/recheck';
import { buildHome, decideOpen, withFakePrerequisite, type HomeInput, type RecommendedItem } from '@/domain/home';
import { shouldPromptRecheck } from '@/domain/mastery';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * Home (runbook S15, specs/framework.md stage 2, FR-8, FR-9).
 * "Recommended for you" and "Choose a topic". Tapping a topic from either
 * section goes through the same prerequisite rule; the nudge never blocks.
 */
export default function Home() {
  const state = useHome();
  if (state.kind === 'loading') {
    return (
      <Screen>
        <LoadingCalm />
      </Screen>
    );
  }
  if (state.kind === 'offline') {
    return (
      <Screen>
        <CalmError message={COPY.offline} onRetry={state.retry} />
        <DevSignOut />
      </Screen>
    );
  }
  return <HomeView input={state.input} />;
}

function HomeView({ input: serverInput }: { input: HomeInput }) {
  const styles = useStyles();
  const router = useRouter();
  const fakePrerequisite = useDevFlags((s) => s.fakePrerequisite);
  // S33: a re-check finished on this phone is not asked again while its answers wait to be sent.
  const [finished, setFinished] = useState<string | null>(null);
  const due = serverInput.recheckDue;
  useEffect(() => {
    if (!due?.dueAt) return;
    let live = true;
    void recheckFinished(due.topicCode, due.dueAt).then((done) => {
      if (live && done) setFinished(`${due.topicCode}@${due.dueAt}`);
    });
    return () => {
      live = false;
    };
  }, [due]);
  const input = useMemo(() => {
    const withDue = due && finished === `${due.topicCode}@${due.dueAt}` ? { ...serverInput, recheckDue: null } : serverInput;
    return __DEV__ && fakePrerequisite
      ? { ...withDue, topics: withFakePrerequisite(withDue.topics, FAKE_PREREQ.topicCode, FAKE_PREREQ.code) }
      : withDue;
  }, [serverInput, fakePrerequisite, due, finished]);
  const view = useMemo(() => buildHome(input), [input]);
  const [subject, setSubject] = useState<string | null>(null);
  const [nudge, setNudge] = useState<Nudge | null>(null);

  const available = view.subjects.filter((s) => s.available);
  const chosen = available.find((s) => s.name === subject) ?? available[0];

  const goToTopic = (topicCode: string) => {
    setNudge(null);
    router.push({ pathname: '/topic/[id]', params: { id: topicCode } });
  };
  // S33 (D-71): a due re-check comes before Home, unless put off with "Later today" (4 hours).
  const dueTopic = input.recheckDue?.topicCode ?? null;
  const dueAt = input.recheckDue?.dueAt ?? '';
  const dueTitle = input.topics.find((t) => t.code === dueTopic)?.title ?? '';
  useEffect(() => {
    if (!dueTopic) return;
    let live = true;
    // Kept on the phone now, so the re-check works with no network later (rule 5).
    void fetchRecheckItems(dueTopic);
    void snoozedUntil(dueTopic).then((until) => {
      if (live && shouldPromptRecheck({ due: true, snoozedUntil: until, now: new Date() })) {
        router.replace({ pathname: '/recheck/[id]', params: { id: dueTopic, due: dueAt, title: dueTitle } });
      }
    });
    return () => {
      live = false;
    };
  }, [dueTopic, dueAt, dueTitle, router]);

  const openTopic = (topicCode: string) => {
    const decision = decideOpen(topicCode, input, { [FAKE_PREREQ.code]: FAKE_PREREQ.title });
    if (decision.kind === 'open') goToTopic(topicCode);
    else setNudge({ topicCode: decision.topicCode, first: decision.first, titles: decision.titles });
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Heading size="display" style={styles.greeting}>
          {COPY.home.greeting(view.name)}
        </Heading>
        <IconButton icon="sliders" accessibilityLabel={COPY.settings.open} onPress={() => router.push('/settings')} />
      </View>

      <View style={styles.section}>
        <Heading size="heading">{COPY.home.recommended}</Heading>
        {view.recommended.length === 0 ? (
          <Body muted>{COPY.home.recommendedEmpty}</Body>
        ) : (
          view.recommended.map((item) => (
            <RecommendedCard
              key={itemKey(item)}
              item={item}
              onOpen={openTopic}
              onOpenRecheck={(topicCode) => router.push({ pathname: '/recheck/[id]', params: { id: topicCode, due: dueAt, title: dueTitle } })}
              onOpenPart={(topicCode, segmentCode) =>
                router.push({ pathname: '/segment/[id]', params: { id: segmentCode, topic: topicCode, from: 'recommended' } })
              }
            />
          ))
        )}
      </View>

      <View style={styles.section}>
        <Heading size="heading">{COPY.home.choose}</Heading>
        <View style={styles.subjects} accessibilityRole="radiogroup">
          {view.subjects.map((s) =>
            s.available ? (
              <ChoicePill
                key={s.name}
                kind="radio"
                label={s.name}
                selected={s.name === chosen?.name}
                onPress={() => setSubject(s.name)}
              />
            ) : (
              <View
                key={s.name}
                style={styles.soon}
                accessible
                accessibilityLabel={`${s.name}. ${COPY.home.comingSoon}`}
                accessibilityState={{ disabled: true }}
              >
                <Body muted>{s.name}</Body>
                <Label>{COPY.home.comingSoon}</Label>
              </View>
            ),
          )}
        </View>
        {chosen?.topics.map((t) => (
          <TopicCard key={t.topicCode} title={t.title} parts={t.parts} done={t.done} mastered={t.mastered} onPress={() => openTopic(t.topicCode)} />
        ))}
      </View>

      {__DEV__ ? (
        <View style={styles.dev}>
          <Label>Dev only</Label>
          <PillButton variant="secondary" label="Dev tools" onPress={() => router.push('/dev/components')} />
          <DevSignOut />
        </View>
      ) : null}

      <NudgeSheet nudge={nudge} onGoToMissing={goToTopic} onAnyway={goToTopic} onClose={() => setNudge(null)} />
    </Screen>
  );
}

function itemKey(item: RecommendedItem): string {
  return item.kind === 'reteach' ? `reteach-${item.topicCode}-${item.segmentCode}` : `${item.kind}-${item.topicCode}`;
}

/**
 * A moved-on part opens that segment for a fresh 3 tries (runbook S23 item 5,
 * FR-26) and says "Waiting for you". A re-check card opens the re-check (S33).
 */
function RecommendedCard({
  item,
  onOpen,
  onOpenRecheck,
  onOpenPart,
}: {
  item: RecommendedItem;
  onOpen: (topicCode: string) => void;
  onOpenRecheck: (topicCode: string) => void;
  onOpenPart: (topicCode: string, segmentCode: string) => void;
}) {
  const open = () => onOpen(item.topicCode);
  switch (item.kind) {
    case 'topic':
      return <TopicCard label={COPY.home.setByTeacher} title={item.title} parts={item.parts} done={item.done} mastered={item.mastered} onPress={open} />;
    case 'reteach':
      if (item.reason === 'exam') {
        return (
          <NoteCard
            label={COPY.home.reteachLabel(item.segmentCode)}
            title={item.segmentTitle}
            body={COPY.home.examRevise}
            onPress={() => onOpenPart(item.topicCode, item.segmentCode)}
          />
        );
      }
      return item.reason === 'moved_on' ? (
        <NoteCard
          label={COPY.home.reteachLabel(item.segmentCode)}
          title={item.segmentTitle}
          body={COPY.home.waiting}
          onPress={() => onOpenPart(item.topicCode, item.segmentCode)}
        />
      ) : (
        <NoteCard label={COPY.home.reteachLabel(item.segmentCode)} title={item.segmentTitle} body={COPY.home.reteach} onPress={open} />
      );
    case 'recheck':
      return <NoteCard label={COPY.home.recheckLabel} title={item.title} body={COPY.home.recheck(item.title)} onPress={() => onOpenRecheck(item.topicCode)} />;
  }
}

const useStyles = makeStyles((look) => ({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingTop: spacing.sm },
  greeting: { flex: 1 },
  section: { gap: spacing.md, paddingTop: spacing.sm },
  subjects: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  soon: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth,
    borderColor: look.c.line,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dev: { gap: spacing.sm, paddingTop: spacing.xl },
}));
