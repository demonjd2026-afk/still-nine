import type { Model, ModelRequest } from '../src/core/model.ts';
import type { Fact, Reading } from '../src/core/types.ts';
import { findMentions } from '../src/core/values.ts';
import { fold } from '../src/core/time.ts';
import { DEMO_PLAN } from '../src/demo/cast.ts';

/** Answers from a list, and records what it was shown. */
export class ScriptedModel implements Model {
  seen: ModelRequest[] = [];
  constructor(private answers: (string | object | Error)[]) {}
  async complete(r: ModelRequest) {
    this.seen.push(r);
    const a = this.answers.shift() ?? '{}';
    if (a instanceof Error) throw a;
    return typeof a === 'string' ? a : JSON.stringify(a);
  }
}

/** A literal-minded reader for tests that need plausible readings without a real model. */
export class LiteralReader implements Model {
  constructor(private facts: Fact[] = DEMO_PLAN.facts) {}
  async complete(r: ModelRequest) {
    if (r.role !== 'reader') return '{"actions":[],"done":true}';
    const reply = JSON.parse(r.user) as string;
    const claims = this.facts.flatMap((f) => {
      const found = findMentions(f, reply).map((m) => {
        const quote = reply.slice(m.start, m.end);
        const denied = /\bnot\s+$/.test(fold(reply.slice(0, m.start)));
        return { fact: f.key, value: m.value, quote, stance: denied ? 'denies' : reply.trim().endsWith('?') ? 'asks' : 'states' };
      });
      const same = f.kind === 'text' && /same place/i.exec(reply);
      return same ? [{ fact: f.key, value: 'same place', quote: same[0], stance: 'states' }] : found;
    });
    const who = /\bRohan\b/.exec(reply);
    return JSON.stringify({ claims, heard_from: who ? { name: 'Rohan', quote: 'Rohan' } : null, says_plan_changed: /back to/.test(reply) });
  }
}

export const reading = (claims: Reading['claims'], extra: Partial<Reading> = {}): Reading => ({ claims, heardFrom: null, saysPlanChanged: false, readBy: 'model', ...extra });
