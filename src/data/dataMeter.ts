import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

/**
 * Dev builds only (runbook S38 items 4 and 6): how much data the app uses and
 * how fast it is, for docs/data-use.md. Nothing here runs in a release build
 * (__DEV__ is false there, and npm run check:stripped proves the marker is
 * gone). Never counts what a pupil typed, only byte counts and times.
 *
 * Bytes are counted per kind (videos, content, AI, other server calls) for
 * this app run and for each topic. A topic's count is kept on the phone, so
 * a whole-topic run across restarts adds up. Calls made while no topic
 * screen is open count under "none".
 */

export type MeterKind = 'video' | 'content' | 'ai' | 'api';
export type MeterTotals = Record<MeterKind, number>;
export type SpeedKind = 'coldStart' | 'screenChange' | 'videoStart';
export type SpeedSample = { kind: SpeedKind; ms: number; at: number; label: string };

const zero = (): MeterTotals => ({ video: 0, content: 0, ai: 0, api: 0 });
const STORAGE_KEY = 'atlas.dev.dataMeter';

type MeterState = {
  topic: string;
  session: MeterTotals;
  byTopic: Record<string, MeterTotals>;
  speed: SpeedSample[];
};

export const useDataMeter = create<MeterState>(() => ({ topic: 'none', session: zero(), byTopic: {}, speed: [] }));

let loaded = false;
function load(): void {
  if (loaded) return;
  loaded = true;
  void AsyncStorage.getItem(STORAGE_KEY)
    .then((text) => {
      if (!text) return;
      const byTopic = JSON.parse(text) as Record<string, MeterTotals>;
      useDataMeter.setState((s) => {
        const merged: Record<string, MeterTotals> = { ...byTopic };
        for (const [topic, t] of Object.entries(s.byTopic)) {
          const old = merged[topic] ?? zero();
          merged[topic] = { video: old.video + t.video, content: old.content + t.content, ai: old.ai + t.ai, api: old.api + t.api };
        }
        return { byTopic: merged };
      });
    })
    .catch(() => undefined);
}

function save(): void {
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(useDataMeter.getState().byTopic)).catch(() => undefined);
}

/** Which topic the next calls count towards (the topic, segment and exam screens set it). */
export function setMeterTopic(topicCode: string | null): void {
  if (__DEV__) {
    load();
    useDataMeter.setState({ topic: topicCode || 'none' });
  }
}

export function countBytes(kind: MeterKind, bytes: number, topicCode?: string): void {
  if (__DEV__) {
    if (!Number.isFinite(bytes) || bytes <= 0) return;
    load();
    useDataMeter.setState((s) => {
      const topic = topicCode ?? s.topic;
      const t = s.byTopic[topic] ?? zero();
      return {
        session: { ...s.session, [kind]: s.session[kind] + bytes },
        byTopic: { ...s.byTopic, [topic]: { ...t, [kind]: t[kind] + bytes } },
      };
    });
    save();
  }
}

export function markSpeed(kind: SpeedKind, ms: number, label = ''): void {
  if (__DEV__) {
    if (!Number.isFinite(ms) || ms < 0) return;
    useDataMeter.setState((s) => ({ speed: [...s.speed.slice(-49), { kind, ms: Math.round(ms), at: Date.now(), label }] }));
  }
}

export function resetDataMeter(): void {
  if (__DEV__) {
    console.info('atlas-dev-data-meter');
    useDataMeter.setState({ session: zero(), byTopic: {}, speed: [] });
    void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  }
}

function kindFor(url: string): MeterKind {
  if (url.includes('/functions/v1/ai-')) return 'ai';
  if (url.includes('/rest/v1/topics') || url.includes('/rest/v1/segments') || url.includes('reserve_exam_paper')) return 'content';
  return 'api';
}

const textBytes = (s: string): number => {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdbff ? 2 : 3;
  }
  return n;
};

/**
 * fetch, counted in dev builds: what was sent plus what came back (the
 * content-length when the server gives one, else the body read from a copy).
 * In a release build this is plain fetch.
 */
export const meteredFetch: typeof fetch = __DEV__
  ? async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const sent = typeof init?.body === 'string' ? textBytes(init.body) : 0;
      const res = await fetch(input, init);
      const kind = kindFor(url);
      const length = Number(res.headers.get('content-length'));
      if (Number.isFinite(length) && length > 0) countBytes(kind, sent + length);
      else
        void res
          .clone()
          .text()
          .then((t) => countBytes(kind, sent + textBytes(t)))
          .catch(() => countBytes(kind, sent));
      return res;
    }
  : (input, init) => fetch(input, init);
