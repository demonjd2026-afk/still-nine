import { describe, expect, it } from 'vitest';
import { CASES, EVAL_FACTS } from '../eval/cases.ts';
import { acknowledgementBaseline, score, type Outcome } from '../eval/score.ts';
import { interpret } from '../src/core/interpret.ts';
import { readReply } from '../src/core/reader.ts';
import type { Reading, Verdict } from '../src/core/types.ts';
import { reading } from './fakes.ts';

const settle = (r: Reading, reply: string) => {
  const got = Object.fromEntries(interpret(r, reply, EVAL_FACTS).findings.map((f) => [f.fact, f.verdict]));
  return got as { time: Verdict; place: Verdict };
};

describe('the labelled set', () => {
  it('has 120 unique cases', () => {
    expect(CASES).toHaveLength(120);
    expect(new Set(CASES.map((c) => c.reply)).size).toBe(120);
  });
  it('scores the acknowledgement baseline', () => {
    const s = score(acknowledgementBaseline(CASES));
    expect(s.falseCurrent).toBeGreaterThan(50);
    expect(s.caught).toBe(0);
  });
});

describe('the worst reader imaginable', () => {
  // A model that always claims the new plan, quoting whatever it likes.
  const liar = (reply: string) =>
    reading([
      { fact: 'time', value: '8:30', quote: reply, stance: 'states' },
      { fact: 'place', value: 'Block C', quote: reply, stance: 'states' },
      { fact: 'time', value: '8:30', quote: '8:30 AM', stance: 'states' },
    ]);
  it('cannot get anyone marked current who never named both new values', () => {
    for (const c of CASES) {
      const got = settle(liar(c.reply), c.reply);
      if (got.time === 'new') expect(c.reply).toMatch(/8[:.]?30|half past eight|eight thirty|s+a+d+h?e (aath|8)/i);
      if (got.place === 'new') expect(c.reply).toMatch(/block.?c|c block/i);
    }
  });
});

it('confirms nobody when there is no model', async () => {
  const outcomes: Outcome[] = [];
  for (const c of CASES) outcomes.push({ case: c, got: settle(await readReply(c.reply, EVAL_FACTS, null), c.reply), readBy: 'rules' });
  const s = score(outcomes);
  expect(s.falseCurrent).toBe(0);
  expect(s.confirmed).toBe(0);
});
