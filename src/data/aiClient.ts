import { AI_CLIENT_WAIT_MS } from '@/domain/aiCall';

import { meteredFetch } from './dataMeter';
import { getEnv } from './env';

/**
 * Every AI call from the app goes through here (runbook S25 item 4, rule 5,
 * D-63). It waits at most 22 seconds (the server gives up after 20, so its
 * fallback usually arrives first). No network, a timeout or a reply that is
 * not JSON is { kind: 'offline' } and the caller offers its fallback: never a
 * crash, never a throw. The app never calls the AI provider itself (rule 1):
 * only our Edge Functions.
 */
export type AiFunction = 'ai-check' | 'ai-overview' | 'ai-read-handwriting';

export type AiPost = { kind: 'reply'; status: number; body: unknown } | { kind: 'offline' };

export async function postAiFunction(
  name: AiFunction,
  token: string,
  body: Record<string, unknown>,
  waitMs: number = AI_CLIENT_WAIT_MS,
): Promise<AiPost> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), waitMs);
  try {
    const { supabaseUrl, supabaseAnonKey } = getEnv();
    const res = await meteredFetch(`${supabaseUrl}/functions/v1/${name}`, {
      method: 'POST',
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      // A reply with no JSON body: the caller reads null as "no usable answer".
    }
    return { kind: 'reply', status: res.status, body: json };
  } catch {
    return { kind: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}
