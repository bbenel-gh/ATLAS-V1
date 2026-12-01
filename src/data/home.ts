import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { HomeInput, SegmentState } from '@/domain/home';
import { withPhoneProgress } from '@/domain/phoneProgress';
import { localRecheckDue } from '@/domain/recheckDue';

import { readHomeCache, writeHomeCache, type HomeSnapshot } from './homeCache';
import { toHomeInput, type ClassTopicRow, type ExamWeakRow,
  type RecheckDueRow, type MasteryRow, type SegmentStatusRow, type TopicRow } from './homeData';
import { OfflineError, signedInUserId, withTimeout } from './pupilAuth';
import { fetchRecheckItems } from './recheck';
import { supabase } from './supabase';

/**
 * Home data (runbook S15). Every read uses the pupil's own session, so RLS
 * limits it to their own rows and their own class. No AI call anywhere.
 */
export async function fetchHome(userId: string): Promise<HomeSnapshot> {
  const pupil = await withTimeout((signal) =>
    supabase.from('pupils').select('id, display_name, class_id').eq('user_id', userId).abortSignal(signal).maybeSingle(),
  );
  if (pupil.error || !pupil.data) throw new OfflineError('Could not find the pupil');
  const { id: pupilId, display_name: name, class_id: classId } = pupil.data;

  const [topics, classTopics, status, mastery, examWeak, recheckDue] = await Promise.all([
    withTimeout((signal) =>
      supabase
        .from('topics')
        .select('code, title, subject, class_level, prerequisites, segments (id, code, title, sort_order)')
        .abortSignal(signal),
    ),
    classId
      ? withTimeout((signal) =>
          supabase.from('class_topics').select('set_at, topics (code)').eq('class_id', classId).abortSignal(signal),
        )
      : Promise.resolve({ data: [] as ClassTopicRow[], error: null }),
    withTimeout((signal) =>
      supabase.from('segment_status').select('segment_id, status').eq('pupil_id', pupilId).abortSignal(signal),
    ),
    withTimeout((signal) =>
      supabase
        .from('mastery')
        .select('status, recheck_result, missed_segment_ids, recheck_due_at, topics (code)')
        .eq('pupil_id', pupilId)
        .abortSignal(signal),
    ),
    // S31: weak parts of the latest exam, not worked on since (the server decides).
    withTimeout((signal) => supabase.rpc('exam_revision_segments').abortSignal(signal)),
    // S33: re-checks due now, by the server's clock.
    withTimeout((signal) => supabase.rpc('recheck_due').abortSignal(signal)),
  ]);
  const failed = topics.error ?? classTopics.error ?? status.error ?? mastery.error ?? examWeak.error ?? recheckDue.error;
  if (failed) throw new OfflineError(failed.message);

  const input = toHomeInput({
    name,
    topics: (topics.data ?? []) as TopicRow[],
    classTopics: (classTopics.data ?? []) as ClassTopicRow[],
    segmentStatus: (status.data ?? []) as SegmentStatusRow[],
    mastery: (mastery.data ?? []) as MasteryRow[],
    examWeak: (examWeak.data ?? []) as ExamWeakRow[],
    recheckDue: (recheckDue.data ?? []) as RecheckDueRow[],
  });
  const snapshot: HomeSnapshot = { pupilId, input, savedAt: Date.now() };
  await writeHomeCache(userId, snapshot);
  // S39: the re-check questions come to the phone as soon as the topic is mastered,
  // so a re-check that falls due offline can still be done (they are kept by fetchRecheckItems).
  for (const m of input.mastery) {
    if (m.status === 'achieved' && m.recheckResult === null) void fetchRecheckItems(m.topicCode).catch(() => null);
  }
  return snapshot;
}

/**
 * S38: the status of every part this pupil has on this phone (kept by
 * src/data/segmentRepo.ts), by segment code. Merged into Home on every
 * render (src/domain/phoneProgress.ts), so a part finished in airplane mode
 * counts at once and the exam opens.
 */
async function readPhoneProgress(userId: string): Promise<Record<string, SegmentState>> {
  const prefix = `atlas.segment.${userId}.`;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
    const rows = await AsyncStorage.multiGet(keys);
    const out: Record<string, SegmentState> = {};
    for (const [k, text] of rows) {
      const status = text ? (JSON.parse(text) as { status?: unknown }).status : undefined;
      if (status === 'not_started' || status === 'in_progress' || status === 'complete' || status === 'moved_on') {
        out[k.slice(prefix.length)] = status;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export type HomeState =
  | { kind: 'loading' }
  | { kind: 'offline'; retry: () => void }
  | { kind: 'ready'; input: HomeInput; refreshing: boolean };

/**
 * The phone copy first, then a background refresh (runbook S15 item 8). A
 * failed refresh keeps what is on screen. Only a first visit with no phone
 * copy and no network shows the calm offline message.
 */
export function useHome(): HomeState {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [cached, setCached] = useState<HomeSnapshot | null | undefined>(undefined);
  const [phone, setPhone] = useState<Record<string, SegmentState>>({});

  useEffect(() => {
    let live = true;
    void (async () => {
      const id = await signedInUserId();
      const copy = id ? await readHomeCache(id) : null;
      if (!live) return;
      setUserId(id);
      setCached(copy);
    })();
    return () => {
      live = false;
    };
  }, []);

  // S38: the phone's part status, read again each time the screen comes back
  // into view (Home and the topic screen stay mounted under a lesson).
  const [focusCount, setFocusCount] = useState(0);
  const [focusedAt, setFocusedAt] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setFocusCount((n) => n + 1);
      setFocusedAt(Date.now());
    }, []),
  );
  useEffect(() => {
    if (!userId) return undefined;
    let live = true;
    void readPhoneProgress(userId).then((mine) => {
      if (live) setPhone(mine);
    });
    return () => {
      live = false;
    };
  }, [userId, focusCount]);

  const query = useQuery({
    queryKey: ['home', userId],
    queryFn: () => fetchHome(userId ?? ''),
    enabled: typeof userId === 'string',
    retry: 1,
  });

  const snapshot = query.data ?? cached ?? null;
  const input = useMemo(() => {
    if (!snapshot) return null;
    const segments = snapshot.input.topics.flatMap((t) => t.segments);
    const merged = { ...snapshot.input, segmentStatus: withPhoneProgress(snapshot.input.segmentStatus, segments, phone) };
    // S39: from the phone copy (offline), a re-check whose date has passed is due by the kept date.
    if (!query.data && !merged.recheckDue) {
      const due = localRecheckDue(
        merged.mastery.map((m) => ({ topicCode: m.topicCode, status: m.status, recheckResult: m.recheckResult, recheckDueAt: m.recheckDueAt ?? null })),
        focusedAt,
      );
      if (due) return { ...merged, recheckDue: due };
    }
    return merged;
  }, [snapshot, phone, query.data, focusedAt]);
  if (input) return { kind: 'ready', input, refreshing: query.isFetching };
  if (userId === undefined || cached === undefined || query.isPending) {
    return userId === null ? { kind: 'offline', retry: () => undefined } : { kind: 'loading' };
  }
  return { kind: 'offline', retry: () => void query.refetch() };
}
