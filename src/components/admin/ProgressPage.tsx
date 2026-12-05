import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { CalmError } from '@/components/common/CalmError';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Body, Heading, Label } from '@/components/common/Text';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import { fetchProgress, type PilotRow, type StallRow } from '@/data/adminProgress';
import type { StaffRole } from '@/domain/adminAccess';
import {
  examCell,
  lastActiveLabel,
  masteryLabel,
  meanPercent,
  progressCsv,
  recheckLabel,
  segmentCell,
  share,
  sortedByName,
  yesNo,
  type ProgressRow,
} from '@/domain/adminProgress';

import { ADMIN_COPY } from './adminCopy';
import { Chips } from './Chips';
import { Table, type Column } from './Table';
import { makeStyles } from '@/components/common/useThemedStyles';

const C = ADMIN_COPY.progress;
export const PROGRESS_REFRESH_MS = 60_000;

/** A class key for the chooser: pupils with no class are grouped as their own "class". */
const NO_CLASS = 'none';
const classKey = (id: string | null) => id ?? NO_CLASS;

/**
 * The progress table, stall counts and pilot measures (runbook S36). Admins
 * see every class; a teacher's rows are only their own class, because the
 * views read through RLS. The pilot box is for admins: it counts flags, which
 * teachers do not read (D-73).
 */
export function ProgressPage({ role }: { role: StaffRole }) {
  const styles = useStyles();
  const q = useQuery({ queryKey: ['adminProgress'], queryFn: fetchProgress, refetchInterval: PROGRESS_REFRESH_MS });
  const [topicId, setTopicId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);

  if (q.isPending) return <LoadingCalm />;
  if (q.isError) return <CalmError message={C.loadFailed} onRetry={() => void q.refetch()} />;

  const data = q.data;
  const topicsWithPupils = data.topics.filter((t) => data.progress.some((p) => p.topic_id === t.id));
  const topics = topicsWithPupils.length > 0 ? topicsWithPupils : data.topics;
  const topic = topics.find((t) => t.id === topicId) ?? topics[0];

  const classes = [
    ...new Map(
      sortedByName(data.progress.map((p) => ({ display_name: p.class_name ?? C.noClass, key: classKey(p.class_id) }))).map((c) => [c.key, c.display_name]),
    ).entries(),
  ];
  const chosenClass = classes.find(([k]) => k === classId)?.[0] ?? classes[0]?.[0];

  if (!topic || !chosenClass) {
    return (
      <>
        <Heading>{C.title}</Heading>
        <Body muted>{C.noClasses}</Body>
      </>
    );
  }

  const inClass = <T extends { class_id: string | null; topic_id: string | null }>(r: T) => classKey(r.class_id) === chosenClass && r.topic_id === topic.id;
  const rows = sortedByName(data.progress.filter(inClass));
  const codes = data.segmentCodes[topic.id] ?? [];
  const stalls = data.stalls.filter(inClass);
  const pilot = data.pilot.find(inClass);
  const className = classes.find(([k]) => k === chosenClass)?.[1] ?? C.noClass;

  return (
    <>
      <Heading>{C.title}</Heading>
      <Body muted>{C.intro}</Body>

      <View style={styles.filters}>
        {topics.length > 1 ? (
          <Chips label={C.topic} options={topics.map((t) => ({ key: t.id, label: t.title }))} value={topic.id} onChange={setTopicId} />
        ) : null}
        <Chips label={C.klass} options={classes.map(([key, label]) => ({ key, label }))} value={chosenClass} onChange={setClassId} />
      </View>

      <View style={styles.group}>
        <View style={styles.downloadRow}>
          <PillButton label={C.download} onPress={() => downloadCsv(rows, codes, className)} disabled={rows.length === 0} />
          <Body muted>{C.downloadHint}</Body>
        </View>
        {/* No scrolling of its own (keyboard rule, D-60): the cells wrap to fit a laptop. */}
        <Table columns={progressColumns(codes)} rows={rows} rowKey={(r) => r.pupil_id} empty={C.noPupils} />
      </View>

      <View style={styles.group}>
        <Heading size="heading">{C.stallsTitle}</Heading>
        <Body muted>{C.stallsIntro}</Body>
        <Table columns={STALL_COLUMNS} rows={stalls} rowKey={(r) => r.segment_id} empty={C.noStalls} />
      </View>

      {role === 'admin' && pilot ? <PilotBox pilot={pilot} /> : null}
    </>
  );
}

function progressColumns(codes: string[]): Column<ProgressRow>[] {
  return [
    { key: 'pupil', title: C.pupil, flex: 1.4, render: (r) => r.display_name },
    { key: 'onboarding', title: C.onboarding, render: (r) => yesNo(r.onboarded) },
    { key: 'overview', title: C.overview, render: (r) => yesNo(r.overview_done) },
    ...codes.map((code) => ({ key: `seg-${code}`, title: code, flex: 1.3, render: (r: ProgressRow) => segmentCell(r.segments[code]) })),
    { key: 'latest', title: C.examLatest, flex: 1.3, render: (r) => examCell(r.latest_paper, r.latest_percent, r.latest_final) },
    { key: 'best', title: C.examBest, flex: 1.1, render: (r) => examCell(r.best_paper, r.best_percent, true) },
    { key: 'mastery', title: C.mastery, flex: 1.2, render: (r) => masteryLabel(r.mastery_status) },
    { key: 'recheck', title: C.recheck, flex: 1.1, render: (r) => recheckLabel(r) },
    { key: 'active', title: C.lastActive, flex: 1.1, render: (r) => lastActiveLabel(r.last_active) },
  ];
}

const STALL_COLUMNS: Column<StallRow>[] = [
  { key: 'segment', title: C.segment, flex: 0.6, render: (r) => r.segment_code },
  { key: 'started', title: C.started, flex: 0.7, render: (r) => String(r.pupils_started) },
  { key: 'complete', title: C.complete, render: (r) => share(r.pupils_complete, r.pupils_started) },
  { key: 'moved', title: C.movedOn, render: (r) => share(r.pupils_moved_on, r.pupils_started) },
  { key: 'still', title: C.stillMovedOn, flex: 0.8, render: (r) => String(r.pupils_still_moved_on) },
  { key: 'retries', title: C.retries, flex: 1.4, render: (r) => share(r.ended_sound, r.wrong_reason_retries) },
];

function PilotBox({ pilot }: { pilot: PilotRow }) {
  const styles = useStyles();
  return (
    <View style={styles.box} accessibilityRole="summary">
      <Heading size="heading">{C.pilotTitle}</Heading>
      <Body muted>{C.pilotIntro}</Body>
      <Measure label={C.onboardingToExam} value={share(pilot.onboarding_to_exam, pilot.pupils)} />
      <Measure label={C.within3} value={share(pilot.parts_within_3, pilot.parts_started)} />
      <Measure label={C.paperA} value={meanPercent(pilot.paper_a_mean, pilot.paper_a_pupils)} />
      <Measure label={C.recheckScores} value={C.recheckLine(pilot.recheck_passed, pilot.recheck_pupils, pilot.recheck_mean_sound)} />
      <Measure label={C.checksAgreed} value={share(pilot.checks_agreed, pilot.checks_decided)} />
      <Measure label={C.theoryUnchanged} value={share(pilot.theory_unchanged, pilot.theory_approved)} />
    </View>
  );
}

function Measure({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.measure}>
      <Label>{label}</Label>
      <Body>{value}</Body>
    </View>
  );
}

/** Web only: the page is reached from the .web dashboard route. */
function downloadCsv(rows: ProgressRow[], codes: string[], className: string) {
  const csv = progressCsv(rows, codes);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = className.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'class';
  a.href = href;
  a.download = `atlas-progress-${safe}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

const useStyles = makeStyles((look) => ({
  filters: { gap: spacing.sm },
  group: { gap: spacing.md },
  downloadRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', flexWrap: 'wrap' },
  box: { gap: spacing.md, padding: spacing.xl, borderWidth, borderColor: look.c.line, borderRadius: radius.card, backgroundColor: look.c.surface },
  measure: { gap: spacing.xs },
}));
