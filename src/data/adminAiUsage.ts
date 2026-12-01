/**
 * The AI usage page's reads and its one write (S37, D-75). Web dashboard only.
 * ai_usage_daily runs as the signed-in person (security_invoker), so only an
 * admin reads rows; app_settings is read and changed by an admin only. The
 * server stamps updated_by and writes the audit line.
 */
import { USAGE_DAYS, utcDay, type UsageRow } from '@/domain/aiUsage';

import { supabase } from './supabase';

/** handwriting (S40, D-78): the photo of handwriting switch, off by default. */
export type AiUsageData = { rows: UsageRow[]; globalCap: number; handwriting: boolean };

export async function fetchAiUsage(now = new Date()): Promise<AiUsageData> {
  const from = new Date(now.getTime());
  from.setUTCDate(from.getUTCDate() - (USAGE_DAYS - 1));
  const [usage, settings] = await Promise.all([
    supabase
      .from('ai_usage_daily')
      .select('day, job, calls, failures, avg_latency_ms, pupils_at_cap')
      .gte('day', utcDay(from)),
    supabase.from('app_settings').select('global_daily_ai_cap, handwriting_enabled').single(),
  ]);
  if (usage.error) throw usage.error;
  if (settings.error) throw settings.error;
  return { rows: usage.data ?? [], globalCap: settings.data.global_daily_ai_cap, handwriting: settings.data.handwriting_enabled };
}

/** S40 (D-78): turns the photo of handwriting on or off for every pupil. The audit trigger logs it. */
export async function saveHandwritingEnabled(on: boolean): Promise<void> {
  const { data, error } = await supabase.from('app_settings').update({ handwriting_enabled: on }).eq('id', true).select('id');
  if (error) throw error;
  if ((data ?? []).length !== 1) throw new Error('app_settings was not updated');
}

export async function saveGlobalCap(value: number): Promise<void> {
  const { data, error } = await supabase.from('app_settings').update({ global_daily_ai_cap: value }).eq('id', true).select('id');
  if (error) throw error;
  if ((data ?? []).length !== 1) throw new Error('app_settings was not updated');
}
