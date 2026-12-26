import type { Model, ModelRequest } from '../core/model.ts';
import { meterOf, type Env } from './env.ts';
import { sha256 } from './tokens.ts';

const TIMEOUT_MS = 25_000;

/** Models on Workers AI answer in one of three shapes. */
export function answerText(raw: unknown): string {
  const r = raw as {
    response?: unknown;
    choices?: { message?: { content?: unknown } }[];
    output?: { type?: string; content?: { text?: string }[] }[];
  } | null;
  const direct = r?.response ?? r?.choices?.[0]?.message?.content;
  if (typeof direct === 'string') return direct;
  if (direct && typeof direct === 'object') return JSON.stringify(direct);
  return (r?.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content ?? []).map((c) => c.text ?? '').join('');
}

/**
 * Workers AI behind a budget. Identical readings are answered from a cache, because the same
 * words against the same facts should not cost twice. The operator is never cached.
 */
export class SiteModel implements Model {
  calls = 0;
  constructor(private env: Env, private onUse: () => void = () => {}) {}

  async complete(request: ModelRequest): Promise<string> {
    const models = (request.role === 'operator' ? this.env.OPERATOR_MODELS : this.env.READER_MODELS).split(',').map((m) => m.trim());
    const meter = meterOf(this.env);
    const key = request.role === 'operator' ? null : await sha256([models[0], request.system, request.user].join('\n'));
    const cached = key && (await meter.recall(key));
    if (cached) return cached;

    let last = new Error('no model configured');
    for (const model of models) {
      if (!(await meter.spend())) throw new Error('daily model budget used up');
      this.calls++;
      this.onUse();
      try {
        const text = answerText(await this.run(model, request));
        if (!text.includes('{')) throw new Error(`empty answer from ${model}`);
        if (key) await meter.remember(key, text);
        return text;
      } catch (e) {
        last = e instanceof Error ? e : new Error(String(e));
        console.warn(JSON.stringify({ at: 'model', model, role: request.role, error: last.message }));
      }
    }
    throw last;
  }

  private run(model: string, r: ModelRequest): Promise<unknown> {
    const input = {
      messages: [
        { role: 'system', content: r.system },
        { role: 'user', content: r.user },
      ],
      max_tokens: r.maxTokens,
      temperature: r.role === 'operator' ? 0.2 : 0,
      ...(model.includes('gemma-4') || model.includes('qwen3') ? { chat_template_kwargs: { enable_thinking: false } } : {}),
      ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
    };
    const call = this.env.AI.run(model as Parameters<Ai['run']>[0], input as never, { signal: AbortSignal.timeout(TIMEOUT_MS) } as never);
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('model timeout')), TIMEOUT_MS)));
    return Promise.race([call as Promise<unknown>, late]).finally(() => clearTimeout(timer));
  }
}
