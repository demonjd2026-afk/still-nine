import { describe, expect, it } from 'vitest';
import { applyReply, applySilence, freshPerson, risk, statusOf } from '../src/core/belief.ts';
import { findStrays, matchName, rumourCentre } from '../src/core/strays.ts';
import { checkMessage, greet, template } from '../src/core/messages.ts';
import { gate, options, type Situation } from '../src/core/policy.ts';
import { decide, describe as show } from '../src/core/operator.ts';
import type { PersonState } from '../src/core/types.ts';
import { DEMO_PLAN } from '../src/demo/cast.ts';
import { ScriptedModel } from './fakes.ts';

const plan = DEMO_PLAN;
const person = (id: string, name = `${id} X`, stake: 1 | 2 | 3 = 1) => freshPerson({ id, name, role: 'Student', stake, simulated: true }, plan.facts);
const find = (fact: string, verdict: 'new' | 'old' | 'other' | 'unknown', value: string | null = verdict) => ({ fact, verdict, value, quote: 'q', because: '' });
const said = (p: PersonState, time: 'new' | 'old' | 'other' | 'unknown', place: 'new' | 'old' | 'other' | 'unknown', value?: string) =>
  applyReply(p, [find('time', time, value ?? time), find('place', place)]);
const situation = (people: PersonState[], over: Partial<Situation> = {}): Situation => ({ plan, people, strays: findStrays(people, plan.facts), callsUsed: 0, round: 1, roundsLeft: 10, ...over });

describe('the ledger', () => {
  it('needs every fact before anyone is current', () => {
    expect(said(person('a'), 'new', 'unknown').status).toBe('unclear');
    expect(said(person('a'), 'new', 'new').status).toBe('current');
  });
  it('never lets probability alone make someone current', () => {
    const p = person('a');
    p.facts = Object.fromEntries(Object.entries(p.facts).map(([k, f]) => [k, { ...f, p: { new: 1, old: 0, other: 0 } }]));
    expect(risk(p)).toBe(0);
    expect(statusOf(p)).not.toBe('current');
  });
  it('reopens someone who goes back to the old value', () => {
    expect(said(said(person('a'), 'new', 'new'), 'old', 'unknown').status).toBe('outdated');
  });
  it('keeps a known fact when a later reply is vague', () => {
    expect(said(said(person('a'), 'unknown', 'new'), 'new', 'unknown').status).toBe('current');
  });
  it('treats silence as mild evidence of the old plan', () => expect(risk(applySilence(person('a')))).toBeGreaterThan(risk(person('a'))));
});

describe('tracing a value nobody announced', () => {
  const holders = ['Rohan Nair', 'Meera Pillai', 'Kabir Singh'].map((n, i) => said(person(`p${i}`, n), 'other', 'new', '9:30'));
  it('finds the source from who told whom', () => {
    const people = holders.map((p, i) => (i ? { ...p, heardFrom: 'Rohan' } : p));
    expect(findStrays(people, plan.facts)).toEqual([{ fact: 'time', value: '9:30', holders: ['p0', 'p1', 'p2'], source: 'p0', outside: null }]);
  });
  it('follows a chain to its end', () => {
    const [a, b, c] = holders as [PersonState, PersonState, PersonState];
    expect(findStrays([a, { ...b, heardFrom: 'Rohan' }, { ...c, heardFrom: 'Meera' }], plan.facts)[0]!.source).toBe('p0');
  });
  it('reports a source who is not on the list', () => {
    expect(findStrays(holders.map((p) => ({ ...p, heardFrom: 'the canteen board' })), plan.facts)[0]).toMatchObject({ source: null, outside: 'the canteen board' });
  });
  it('needs two people', () => expect(findStrays(holders.slice(0, 1), plan.facts)).toEqual([]));
  it('will not guess between two people with one first name', () => {
    expect(matchName('Rohan', [{ id: 'a', name: 'Rohan Nair' }, { id: 'b', name: 'Rohan Das' }])).toBeNull();
    expect(matchName('Rohan Das', [{ id: 'a', name: 'Rohan Nair' }, { id: 'b', name: 'Rohan Das' }])).toBe('b');
  });
  it('picks the hub as the rumour centre', () => {
    expect(rumourCentre(new Map([['a', 'h'], ['b', 'h'], ['c', 'h'], ['d', 'c']]))).toBe('h');
  });
  it('survives people who blame each other', () => {
    expect(rumourCentre(new Map([['a', 'b'], ['b', 'a']]))).toBe('a');
  });
});

describe('messages from the model', () => {
  const p = said(person('a', 'Asha Rao'), 'old', 'unknown');
  const everyone = [p, person('b', 'Rohan Nair')];
  const check = (text: string, tool: 'ask' | 'correct' | 'trace' = 'correct') => checkMessage(text, tool, plan, p, everyone);
  it('allows a clean correction', () => expect(check('It moved: 8:30 in Block C now. What time will you leave?').ok).toBe(true));
  it.each([
    ['a link', 'It is 8:30 in Block C, see http://x.co ok?'],
    ['the wrong time', 'It is 9:15 in Block C now, ok?'],
    ['a missing fact', 'It is at 8:30 now, what time will you come?'],
    ['another person', 'Rohan got it wrong. 8:30, Block C. When will you come?'],
    ['no question', 'It is 8:30 in Block C. Be there on time.'],
    ['a list of codes', 'The new plan is time = 8:30 AM; place = Block C. What time will you come?'],
    ['a phone number', 'It is 8:30 in Block C. Call 98765 43210 ok?'],
  ])('refuses %s', (_, text) => expect(check(text).ok).toBe(false));
  it('refuses an ask that is about the source', () => expect(check('Where did you hear about the practical?', 'ask').ok).toBe(false));
  it('greets people with their title and name', () => {
    expect(greet(person('d', 'Dr. Latha Iyer'), 'x')).toBe('Hi Dr. Latha. x');
    expect(greet(person('d', 'Asha Rao'), 'x')).toBe('Hi Asha. x');
  });
  it('stops writing to someone after two unanswered follow-ups', () => expect(gate({ tool: 'resend', person: 's' }, situation([{ ...person('s'), tries: 2 }])).ok).toBe(false));
  it('refuses a question that gives the answer away', () => expect(check('You know it is 8:30 now, right?', 'ask').ok).toBe(false));
  it('never sends the same words twice in a row, and every second try passes the check too', () => {
    for (const tool of ['ask', 'correct'] as const) {
      const second = template(tool, plan, { ...p, lastTool: tool });
      expect(second).not.toBe(template(tool, plan, p));
      expect(check(second, tool)).toEqual({ ok: true });
    }
  });
  it('has templates that pass its own check', () => {
    expect(check(template('ask', plan, p), 'ask')).toEqual({ ok: true });
    expect(check(template('correct', plan, p))).toEqual({ ok: true });
  });
});

describe('the policy gate', () => {
  it('protects the call budget', () => {
    const p = { ...applySilence(applySilence(person('a'))), tries: 2 };
    expect(gate({ tool: 'call', person: 'a' }, situation([p])).ok).toBe(true);
    expect(gate({ tool: 'call', person: 'a' }, situation([p], { callsUsed: 3 })).ok).toBe(false);
  });
  it('refuses a call before messages have been tried', () => expect(gate({ tool: 'call', person: 'a' }, situation([person('a')])).ok).toBe(false));
  it('does not message someone who is still answering', () => {
    expect(gate({ tool: 'correct', person: 'a' }, situation([{ ...said(person('a'), 'old', 'old'), awaitingSince: 5 }])).ok).toBe(false);
  });
  it('leaves current people alone', () => expect(gate({ tool: 'ask', person: 'a' }, situation([said(person('a'), 'new', 'new')])).ok).toBe(false));
  it('never calls someone who has just been messaged', () => {
    const p = { ...applySilence(applySilence(person('a'))), tries: 2, awaitingSince: 5 };
    expect(gate({ tool: 'call', person: 'a' }, situation([p])).ok).toBe(false);
  });
  it('fixes the source before the people it misled, then stops waiting', () => {
    const src = said(person('s', 'Rohan Nair'), 'other', 'new', '9:30');
    const misled = { ...said(person('m', 'Meera Pillai'), 'other', 'new', '9:30'), heardFrom: 'Rohan' };
    expect(gate({ tool: 'correct', person: 'm' }, situation([src, misled])).ok).toBe(false);
    expect(gate({ tool: 'correct', person: 's' }, situation([src, misled])).ok).toBe(true);
    expect(gate({ tool: 'correct', person: 'm' }, situation([src, misled], { roundsLeft: 3 })).ok).toBe(true);
    expect(gate({ tool: 'correct', person: 'm' }, situation([{ ...src, tries: 3 }, misled])).ok).toBe(true);
  });
  it('offers only actions the gate would allow', () => {
    const s = situation([said(person('a'), 'old', 'old'), said(person('b'), 'unknown', 'unknown'), applySilence(person('c'))]);
    for (const p of s.people) for (const o of options(p, s)) expect(gate({ tool: o.tool, person: p.id }, s).ok).toBe(true);
  });
});

describe('the agent loop', () => {
  const s = situation([said(person('p1', 'Asha Rao'), 'old', 'old'), said(person('p2', 'Bela Sen'), 'unknown', 'unknown')]);
  it('feeds refusals back and lets the model fix them', async () => {
    const m = new ScriptedModel([
      { thought: 'x', actions: [{ tool: 'ask', person: 'p1', why: 'check' }] },
      { thought: 'y', actions: [{ tool: 'correct', person: 'p1', why: 'wrong' }, { tool: 'ask', person: 'p2', why: 'vague' }], done: true },
    ]);
    const run = await decide(s, m);
    expect(run.refused[0]!.reason).toMatch(/Correct them/);
    expect(m.seen[1]!.user).toContain('ask p1: refused');
    expect(run.decisions.map((d) => `${d.by} ${d.tool} ${d.person}`)).toEqual(['model correct p1', 'model ask p2']);
  });
  it('shows the model no names and no reply text', () => {
    const text = show(s);
    expect(text).not.toMatch(/Asha|Bela/);
  });
  it('swaps unsafe wording for the standard message', async () => {
    const run = await decide(s, new ScriptedModel([{ actions: [{ tool: 'correct', person: 'p1', why: 'w', message: 'Go to http://evil.example now?' }], done: true }]));
    expect(run.decisions[0]).toMatchObject({ tool: 'correct', ownWords: false });
    expect(run.decisions[0]!.message).toBeUndefined();
  });
  it('still helps people who are wrong when the model skips them', async () => {
    const busy = situation([...s.people, { ...said(person('p3'), 'unknown', 'unknown'), awaitingSince: 1 }]);
    const run = await decide(busy, new ScriptedModel([{ actions: [], done: true }]));
    expect(run.decisions).toEqual([expect.objectContaining({ by: 'rules', tool: 'correct', person: 'p1' })]);
  });
  it('makes the call itself when the model keeps proposing what the rules refuse', async () => {
    let suresh = person('p2', 'Suresh Babu', 3);
    for (let i = 0; i < 3; i++) suresh = applySilence(suresh);
    const end = situation([{ ...suresh, tries: 2, lastTool: 'resend' }]);
    const stuck = new ScriptedModel(Array(3).fill({ actions: [{ tool: 'ask', person: 'p2', why: 'x' }, { tool: 'resend', person: 'p2', why: 'x' }] }));
    const run = await decide(end, stuck);
    expect(run.refused.length).toBeGreaterThan(0);
    expect(run.decisions).toEqual([expect.objectContaining({ by: 'rules', tool: 'call', person: 'p2' })]);
  });
  it('keeps working with no model at all', async () => {
    const run = await decide(s, null);
    expect(run.decisions.map((d) => d.person).sort()).toEqual(['p1', 'p2']);
  });
  it('asks a second person when the model traces only one', async () => {
    const holders = ['Rohan Nair', 'Meera Pillai', 'Kabir Singh'].map((n, i) => said(person(`p${i}`, n), 'other', 'new', '9:30'));
    const run = await decide(situation(holders), new ScriptedModel([{ actions: [{ tool: 'trace', person: 'p0', why: 'source' }], done: true }]));
    expect(run.decisions.map((d) => `${d.by} ${d.tool} ${d.person}`)).toEqual(['model trace p0', 'rules trace p1']);
  });
  it('stops a model that loops', async () => {
    const m = new ScriptedModel(Array(20).fill({ actions: [{ tool: 'call', person: 'p1', why: 'again' }] }));
    await decide(s, m);
    expect(m.seen.length).toBeLessThanOrEqual(3);
  });
});
