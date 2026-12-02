/**
 * One call to the model for an Edge Function, Claude or the D-50 stand-in.
 * Never throws, never parses: it gives back the raw reply (text, API error,
 * timeout or network error) and runAiJob (src/domain/aiCall.ts, S25) decides
 * what it means. Called through callAi.ts.
 *
 * Claude (rule 1: the key is a Supabase secret, the app never calls Anthropic):
 * official SDK, maxRetries 0 (runAiJob retries once itself, rule 3), the time
 * left of the 20 seconds as the request timeout, server-side refusal fallback
 * (`fallbacks: "default"`); the text counts as finished only on end_turn. The
 * OpenRouter free chain is the provider for the pilot and release (D-81); it is used whenever ANTHROPIC_API_KEY is
 * unset.
 */
import Anthropic from '@anthropic-ai/sdk';

import { classifyOpenRouter, type RawReply } from '../../../src/domain/aiCall.ts';
import { loggedModel, type Provider } from '../../../src/domain/aiProvider.ts';

export type AskOptions = {
  provider: Provider;
  anthropic: Anthropic | null;
  openrouterKey: string;
  model: string;
  system: string;
  userMessage: string;
  effort: 'low' | 'medium' | 'high';
  maxTokens: number;
  /** The time left of the job's 20 seconds. */
  timeoutMs: number;
  /** JSON schema of the model's answer, for Claude structured outputs. zod still parses it (rule 3). */
  jsonSchema?: Record<string, unknown>;
  /** S40: one photo sent with the message (ai-read-handwriting). Never logged. */
  image?: { mediaType: 'image/jpeg' | 'image/png'; base64: string };
};

export function askModel(o: AskOptions): Promise<RawReply> {
  if (o.provider.kind === 'openrouter') return askOpenRouter(o, o.provider.models);
  return askClaude(o);
}

async function askClaude(o: AskOptions): Promise<RawReply> {
  if (!o.anthropic) return { kind: 'api_error', status: null, model: o.model, message: 'no AI key is set' };
  try {
    const res = await o.anthropic.beta.messages.create(
      {
        model: o.model,
        max_tokens: o.maxTokens,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: {
          effort: o.effort,
          ...(o.jsonSchema ? { format: { type: 'json_schema', schema: o.jsonSchema } } : {}),
        },
        system: o.system,
        messages: [
          {
            role: 'user',
            content: o.image
              ? [
                  { type: 'image', source: { type: 'base64', media_type: o.image.mediaType, data: o.image.base64 } },
                  { type: 'text', text: o.userMessage },
                ]
              : o.userMessage,
          },
        ],
      } as unknown as Anthropic.Beta.MessageCreateParamsNonStreaming,
      { timeout: Math.max(1, Math.round(o.timeoutMs)) },
    );
    const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    return {
      kind: 'text',
      text,
      finished: res.stop_reason === 'end_turn',
      model: o.model,
      meta: { stop_reason: res.stop_reason, served_by: res.model, usage: res.usage },
    };
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) return { kind: 'timeout', model: o.model };
    if (e instanceof Anthropic.APIError) {
      return { kind: 'api_error', status: e.status ?? null, model: o.model, message: e.message.slice(0, 300) };
    }
    return { kind: 'error', model: o.model };
  }
}

/** The D-50 stand-in: OpenRouter with a model chain, no app name or referrer, same prompt, limit and zod check. */
async function askOpenRouter(o: AskOptions, models: string[]): Promise<RawReply> {
  const chain = { kind: 'openrouter' as const, models };
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${o.openrouterKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: models[0],
        models: models.slice(1),
        max_tokens: o.maxTokens,
        messages: [
          { role: 'system', content: o.system },
          {
            role: 'user',
            content: o.image
              ? [
                  { type: 'image_url', image_url: { url: `data:${o.image.mediaType};base64,${o.image.base64}` } },
                  { type: 'text', text: o.userMessage },
                ]
              : o.userMessage,
          },
        ],
      }),
      signal: AbortSignal.timeout(Math.max(1, Math.round(o.timeoutMs))),
    });
    const body = (await res.json().catch(() => null)) as { model?: unknown } | null;
    const model = loggedModel(chain, o.model, typeof body?.model === 'string' ? body.model : undefined);
    return classifyOpenRouter(res.status, body, model);
  } catch (e) {
    const timedOut = e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return timedOut ? { kind: 'timeout', model: loggedModel(chain, o.model) } : { kind: 'error', model: loggedModel(chain, o.model) };
  }
}
