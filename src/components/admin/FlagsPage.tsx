import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { CalmError } from '@/components/common/CalmError';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Body, Heading, Label } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { borderWidth, fonts, radius, spacing } from '@/components/common/theme';
import { decideFlag, fetchFlags, reviewTheory, type AdminFlag } from '@/data/adminFlags';
import {
  arrangeFlags,
  decisionsFor,
  disagreementCount,
  flagStatus,
  sectionOf,
  theoryTotal,
  validateDecision,
  type FlagAction,
  type FlagFilter,
  type Section,
} from '@/domain/adminFlags';

import { Chips } from './Chips';
import { SmallButton } from './SmallButton';
import { makeStyles } from '@/components/common/useThemedStyles';

/** "Within a minute" (runbook S35 You check): the list refreshes every 30 seconds. */
export const FLAGS_REFRESH_MS = 30_000;
export const FLAGS_QUERY_KEY = ['adminFlags'] as const;

export function useFlags() {
  return useQuery({ queryKey: FLAGS_QUERY_KEY, queryFn: fetchFlags, refetchInterval: FLAGS_REFRESH_MS });
}

const KINDS: { key: FlagFilter['kind']; label: string }[] = [
  { key: 'all', label: 'All kinds' },
  { key: 'examUnsaved', label: 'Unsaved exam papers' },
  { key: 'stalled', label: 'Stalled' },
  { key: 'borderlineCheck', label: 'Borderline checks' },
  { key: 'borderlineTheory', label: 'Borderline theory marks' },
];
const STATES: { key: FlagFilter['state']; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'done', label: 'Done' },
  { key: 'all', label: 'Open and done' },
];

const when = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;

/** Flags and borderline marks (runbook S35). Admin only: AdminPage checks the role. */
export function FlagsPage() {
  const styles = useStyles();
  const flags = useFlags();
  const [filter, setFilter] = useState<FlagFilter>({ kind: 'all', classId: null, segmentCode: null, state: 'open' });

  if (flags.isPending) return <LoadingCalm />;
  if (flags.isError) return <CalmError message="We could not load the flags. Check the connection and try again." onRetry={() => void flags.refetch()} />;

  const all = flags.data;
  const classes = [...new Map(all.filter((f) => f.class_id).map((f) => [f.class_id, f.class_name ?? ''])).entries()];
  const segments = [...new Set(all.map((f) => f.segment_code).filter((c): c is string => !!c))].sort();
  const shown = arrangeFlags(all, filter);
  const set = (part: Partial<FlagFilter>) => setFilter((f) => ({ ...f, ...part }));

  return (
    <>
      <Heading>Flags</Heading>
      <Body muted>{`Disagreements with the AI so far: ${disagreementCount(all)}. The list refreshes every 30 seconds.`}</Body>

      <View style={styles.filters}>
        <Chips label="Kind" options={KINDS} value={filter.kind} onChange={(kind) => set({ kind })} />
        <Chips label="State" options={STATES} value={filter.state} onChange={(state) => set({ state })} />
        <Chips
          label="Class"
          options={[{ key: null, label: 'All classes' }, ...classes.map(([key, label]) => ({ key, label }))]}
          value={filter.classId}
          onChange={(classId) => set({ classId })}
        />
        <Chips
          label="Segment"
          options={[{ key: null, label: 'All segments' }, ...segments.map((s) => ({ key: s, label: s }))]}
          value={filter.segmentCode}
          onChange={(segmentCode) => set({ segmentCode })}
        />
      </View>

      {/* Safeguarding: pinned at the top, always, in its own box (rule 14). */}
      <View style={[styles.box, styles.safeguarding]} accessibilityRole="summary">
        <Heading size="heading">Safeguarding</Heading>
        {shown.safeguarding.length === 0 ? <Body muted>No safeguarding flags here.</Body> : null}
        {shown.safeguarding.map((f) => (
          <FlagCard key={f.id} flag={f} />
        ))}
      </View>

      <Group title="Unsaved exam papers" rows={shown.examUnsaved} empty="No unsaved exam papers here." />
      <Group title="Stalled" rows={shown.stalled} empty="No stalled flags here." />
      <Group title="Borderline checks" rows={shown.borderlineCheck} empty="No borderline checks here." />
      <Group title="Borderline theory marks" rows={shown.borderlineTheory} empty="No theory marks waiting here." />
    </>
  );
}

function Group({ title, rows, empty }: { title: string; rows: AdminFlag[]; empty: string }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Heading size="heading">{title}</Heading>
      {rows.length === 0 ? <Body muted>{empty}</Body> : rows.map((f) => <FlagCard key={f.id} flag={f} />)}
    </View>
  );
}

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  const styles = useStyles();
  if (!value) return null;
  return (
    <View style={styles.line}>
      <Label>{label}</Label>
      <Body>{value}</Body>
    </View>
  );
}

function FlagCard({ flag }: { flag: AdminFlag }) {
  const styles = useStyles();
  const section = sectionOf(flag);
  const status = flagStatus(flag);
  const t = flag.pupil_text;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Body style={styles.strong}>{`${flag.pupil_name}${flag.class_name ? `, ${flag.class_name}` : ''}`}</Body>
        <Label>{`${when(flag.created_at)} · ${status.label}`}</Label>
      </View>
      <Line label="Segment" value={flag.segment_code} />
      <Line label="Job" value={section === 'safeguarding' ? flag.job : null} />

      {section === 'safeguarding' ? (
        <>
          <Line label="Pupil's words: answer" value={t?.answer ?? t?.theory} />
          <Line label="Pupil's words: reason" value={t?.reason} />
          <Line label="Pupil's words: what the video was about" value={t?.summary} />
          <Line label="Pupil's words: what felt confusing" value={t?.confusing} />
          {!t || Object.keys(t).length === 0 ? <Body muted>{"The pupil's words were not found for this flag."}</Body> : null}
          <Line label="Where" value={flag.note} />
        </>
      ) : null}

      {section === 'stalled' && flag.stalled ? (
        <>
          <Line label="Tries" value={`${flag.stalled.tries ?? 0} in round ${flag.stalled.round ?? 1}`} />
          <Line label="Versions seen" value={flag.stalled.versions_seen.join(', ') || 'None recorded'} />
          <Line label="Last reasons given" value={flag.stalled.last_reasons.filter(Boolean).map((r) => `"${r}"`).join('; ') || 'None given'} />
          <Line label="Rounds" value={flag.note} />
        </>
      ) : null}

      {section === 'examUnsaved' ? <UnsavedDetail flag={flag} /> : null}
      {section === 'borderlineCheck' ? <CheckDetail flag={flag} /> : null}
      {section === 'borderlineTheory' ? <TheoryReview flag={flag} /> : null}

      {flag.admin_note ? <Line label={`Note${flag.decided_by ? ` by ${flag.decided_by}` : ''}`} value={flag.admin_note} /> : null}
      {section !== 'borderlineTheory' && !(status.done && section !== 'stalled') && !flag.cleared_at ? (
        <Decide flagId={flag.id} section={section} decided={flag.admin_action} />
      ) : null}
    </View>
  );
}

/**
 * S39 (D-77): a paper started offline that the server could not open (its
 * reservation was used elsewhere, or another paper was open). Every answer is
 * here so a teacher can mark it by hand; "Mark as handled" with a note closes it.
 */
function UnsavedDetail({ flag }: { flag: AdminFlag }) {
  const u = flag.unsaved;
  if (!u) return <Body muted>The paper for this flag was not found.</Body>;
  return (
    <>
      <Body muted>This exam was done offline and could not be saved as a normal paper. Every answer the pupil wrote is below.</Body>
      <Line label="Paper" value={u.paper ?? 'Not known'} />
      <Line label="Started" value={when(u.started_at)} />
      <Line label="Handed in" value={u.handed_in_at ? when(u.handed_in_at) : 'Not handed in'} />
      {u.answers.length === 0 ? <Body muted>No answers were written.</Body> : null}
      {u.answers.map((a, i) => (
        <Line key={i} label={`${i + 1}. ${a.question ?? 'Question not found'}`} value={a.answer ?? 'No answer'} />
      ))}
    </>
  );
}

function CheckDetail({ flag }: { flag: AdminFlag }) {
  const c = flag.check;
  if (!c) return <Body muted>The attempt for this flag was not found.</Body>;
  const ai = c.ai;
  const verdict = (v: string | null) => v ?? 'not decided';
  return (
    <>
      <Line label="Question" value={c.question} />
      <Line label="Pupil's answer" value={c.answer} />
      <Line label="Pupil's reason" value={c.reason} />
      <Line
        label="AI output"
        value={ai ? `answer correct ${ai.answerCorrect ?? '?'}, reasoning sound ${ai.reasoningSound ?? '?'}${ai.misconceptionCodes?.length ? `, codes ${ai.misconceptionCodes.join(', ')}` : ''}` : 'No AI output kept'}
      />
      <Line label="Read-back" value={c.read_back ?? ai?.readBack} />
      <Line label="Tie-break taps" value={[c.tap_answer && `answer "${c.tap_answer}"`, c.tap_reason && `reason "${c.tap_reason}"`].filter(Boolean).join(', ') || 'None'} />
      <Line label="What the tie-break decided" value={`answer correct: ${verdict(c.answer_verdict)}, reasoning sound: ${verdict(c.reasoning_verdict)}`} />
    </>
  );
}

function Decide({ flagId, section, decided }: { flagId: string; section: Section; decided: FlagAction | null }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: decideFlag,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FLAGS_QUERY_KEY }),
    onError: () => setMessage('That did not save. Check the connection and try again.'),
  });
  const choose = (action: FlagAction) => {
    const v = validateDecision(section, action, note);
    if (!v.ok) {
      setMessage(v.error);
      return;
    }
    setMessage(null);
    save.mutate({ flagId, action, note: v.note });
  };
  const hint = section === 'safeguarding' ? 'Note: what was done (required)' : 'Note (required)';
  return (
    <View style={styles.decide}>
      <TextField label={hint} accessibilityLabel={hint} value={note} onChangeText={setNote} multiline maxLength={2000} />
      {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
      <View style={styles.chipRow}>
        {decisionsFor(section).map((d) => (
          <PillButton
            key={d.action}
            variant={decided === d.action ? 'primary' : 'secondary'}
            label={d.label}
            disabled={save.isPending}
            onPress={() => choose(d.action)}
          />
        ))}
      </View>
    </View>
  );
}

function TheoryReview({ flag }: { flag: AdminFlag }) {
  const styles = useStyles();
  const queryClient = useQueryClient();
  const th = flag.theory;
  const scheme = th?.scheme ?? [];
  const aiPoints = th?.ai?.points ?? [];
  const start = th?.approved_points ?? scheme.map((_, i) => aiPoints[i]?.awarded ?? 0);
  const [points, setPoints] = useState<number[]>(start);
  const [message, setMessage] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: reviewTheory,
    onSuccess: async () => {
      setMessage('Saved. The pupil sees the mark once the total is final.');
      await queryClient.invalidateQueries({ queryKey: FLAGS_QUERY_KEY });
    },
    onError: () => setMessage('That did not save. Check the connection and try again.'),
  });
  if (!th) return <Body muted>The exam answer for this flag was not found.</Body>;
  const total = theoryTotal(scheme, points, th.max);
  const approved = !!th.approved_at;

  return (
    <>
      <Line label={`Paper ${th.paper}, question`} value={th.question} />
      <Line label="Pupil's answer" value={th.answer ?? '(no answer)'} />
      <Line label="Why it waits" value={th.ai?.reasons?.join(', ')} />
      <Label>{`Scheme points (question out of ${th.max})`}</Label>
      {scheme.map((sp, i) => {
        const ai = aiPoints[i];
        const given = points[i] ?? 0;
        return (
          <View key={sp.id} style={styles.point}>
            <Body>{`${i + 1}. ${sp.text} (${sp.marks})`}</Body>
            <Body muted>{`AI: ${ai ? `${ai.awarded} of ${sp.marks}` : 'no mark'}${ai?.evidence ? `, evidence "${ai.evidence}"` : ''}`}</Body>
            <View style={styles.chipRow}>
              {[0, sp.marks].map((m) => (
                <SmallButton
                  key={m}
                  label={`${given === m ? '● ' : ''}${m} of ${sp.marks}`}
                  accessibilityLabel={`Point ${i + 1}: ${m} of ${sp.marks}${given === m ? ', chosen' : ''}`}
                  disabled={approved}
                  onPress={() => setPoints((p) => p.map((v, k) => (k === i ? m : v)))}
                />
              ))}
            </View>
          </View>
        );
      })}
      <Body style={styles.strong}>{total.ok ? `Total: ${total.total} of ${th.max}` : total.error}</Body>
      {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
      {approved ? null : (
        <PillButton
          label="Approve these marks"
          disabled={!total.ok || save.isPending || !flag.exam_answer_id}
          onPress={() => flag.exam_answer_id && save.mutate({ answerId: flag.exam_answer_id, points })}
        />
      )}
    </>
  );
}

const useStyles = makeStyles((look) => ({
  filters: { gap: spacing.sm },
  chipRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
  box: { gap: spacing.md, padding: spacing.xl, borderWidth, borderRadius: radius.card },
  // Needs a teacher's eye: the notice colour, never a warning red.
  safeguarding: { backgroundColor: look.c.noticeSoft, borderColor: look.c.notice },
  group: { gap: spacing.md },
  card: { gap: spacing.sm, padding: spacing.lg, backgroundColor: look.c.surface, borderWidth, borderColor: look.c.line, borderRadius: radius.card },
  cardHead: { gap: spacing.xs },
  strong: { fontFamily: fonts.bodySemiBold },
  line: { gap: spacing.xs },
  point: { gap: spacing.xs, paddingVertical: spacing.xs },
  decide: { gap: spacing.sm, marginTop: spacing.sm },
}));
