import { describe, expect, it } from 'vitest';
import { EVAL_FACTS } from '../eval/cases.ts';
import { afterCorrection, applySilence, freshPerson } from '../src/core/belief.ts';
import { interpret } from '../src/core/interpret.ts';
import { checkMessage, withQuestion } from '../src/core/messages.ts';
import { nothingLeft, options, type Situation } from '../src/core/policy.ts';
import type { PersonState } from '../src/core/types.ts';
import { DEMO_PLAN as plan } from '../src/demo/cast.ts';
import { reading } from './fakes.ts';

/** Each of these went wrong the first time a real model ran the demo. */
const claim = (fact: string, value: string, stance: 'states' | 'asks' | 'denies' = 'states') => ({ fact, value, quote: value, stance });
const verdicts = (reply: string, claims: ReturnType<typeof claim>[]) => Object.fromEntries(interpret(reading(claims), reply, EVAL_FACTS).findings.map((f) => [f.fact, f.verdict]));

describe('found on the live site', () => {
  const omkar = freshPerson({ id: 'p24', name: 'Omkar Patil', role: 'Student', stake: 1, simulated: true }, plan.facts);
  const world = (people: PersonState[]): Situation => ({ plan, people, strays: [], callsUsed: 0, round: 6, roundsLeft: 10 });
  const resend = (p: PersonState): PersonState => applySilence({ ...p, tries: p.tries + 1, lastTool: 'resend', facts: Object.fromEntries(Object.entries(p.facts).map(([k, f]) => [k, { ...f, p: afterCorrection(f.p) }])) });

  it('notices when nothing useful is left, instead of idling until the deadline', () => {
    let p = applySilence(omkar);
    expect(nothingLeft(world([p]))).toBe(false);
    for (let i = 0; i < 3; i++) p = resend(p);
    const spent = { ...world([p]), callsUsed: plan.callBudget };
    expect(options(p, spent)).toEqual([]);
    expect(nothingLeft(spent)).toBe(true);
    expect(nothingLeft({ ...spent, people: [{ ...p, awaitingSince: 1 }] })).toBe(false);
  });

  it('adds the question a model forgot, and the result passes the check', () => {
    const outdated = { ...omkar, status: 'outdated' as const };
    const text = withQuestion('The practical is now 8:30 AM in Block C', plan, outdated);
    expect(text).toMatch(/Block C\. In your own words, .+\?$/);
    expect(checkMessage(text, 'correct', plan, outdated, [outdated])).toEqual({ ok: true });
    expect(withQuestion('It is 8:30 AM in Block C now. What time will you leave?', plan, outdated)).toBe('It is 8:30 AM in Block C now. What time will you leave?');
  });

  it('never asks for a yes', () => {
    for (const end of ['Can you confirm?', 'Please confirm.', 'Do you have that?', 'Please repeat it back.']) {
      const text = withQuestion(`The practical is at 8:30 AM in Block C now. ${end}`, plan, omkar);
      expect(text).not.toContain(end);
      expect(text).toMatch(/what time will you be there and where are you heading\?$/);
    }
  });

  it('makes a question cover everything still unknown', () => {
    const vague = { ...omkar, replies: 1, status: 'unclear' as const };
    expect(checkMessage('What time are you planning to come?', 'ask', plan, vague, [vague]).ok).toBe(false);
    expect(checkMessage('What time are you coming, and where to?', 'ask', plan, vague, [vague]).ok).toBe(true);
  });

  it('does not raise a change for someone who is simply right', () => {
    const right = [claim('time', '8:30'), claim('place', 'Block C')];
    expect(interpret(reading(right, { saysPlanChanged: true }), 'Moved to Block C at 8:30', EVAL_FACTS).saysPlanChanged).toBe(false);
    expect(interpret(reading([claim('time', '9', 'asks')], { saysPlanChanged: true }), "Friend says it's back to 9 now?", EVAL_FACTS).saysPlanChanged).toBe(true);
  });

  it('treats a question as a question, whatever it asks about', () => {
    expect(verdicts('can we make it 10?', [claim('time', '10', 'asks')])).toMatchObject({ time: 'unknown' });
    expect(verdicts('8:30 Block C. Will the 10:30 class still happen?', [claim('time', '8:30'), claim('place', 'Block C'), claim('time', '10:30', 'asks')])).toEqual({ time: 'new', place: 'new' });
  });

  it('does not read a roll number as a time', () => {
    expect(verdicts('8:30 at Block C, and my roll number is 1045', [claim('time', '8:30'), claim('place', 'Block C')])).toEqual({ time: 'new', place: 'new' });
  });
});
