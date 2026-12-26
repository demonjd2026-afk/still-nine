import type { Action, ActionTool, PersonState, Plan, Stray } from './types.ts';
import { risk } from './belief.ts';

export const MAX_TRIES = 3;
export const MAX_TRACES = 2;

export interface Situation {
  plan: Plan;
  people: PersonState[];
  strays: Stray[];
  callsUsed: number;
  /** Counts the agent's wake-ups. */
  round: number;
  /** Follow-up rounds that still fit before the deadline. */
  roundsLeft: number;
}

export const isClosed = (p: PersonState) => p.status === 'current' || p.status === 'handed';
const strayOf = (s: Situation, id: string) => s.strays.find((x) => x.holders.includes(id));

/** Every rule an action must pass. Returns the reason when it fails, so the model can try again. */
export function gate(action: Pick<Action, 'tool' | 'person'>, s: Situation): { ok: true } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  const p = s.people.find((x) => x.id === action.person);
  if (!p) return no('No such person.');
  if (p.status === 'current') return no('They already have the new plan. Leave them alone.');
  if (p.status === 'handed') return no('They are already on the call list.');
  if (p.awaitingSince !== null) return no('They have not had time to answer the last message.');
  if (action.tool === 'call') {
    if (s.callsUsed >= s.plan.callBudget) return no('The organiser has no calls left.');
    const triedEnough = p.tries >= 2 || p.silentRounds >= 2 || s.roundsLeft <= 1;
    return triedEnough ? { ok: true } : no('Too early for a call. Try messages first.');
  }
  if (p.tries >= MAX_TRIES) return no('Three follow-ups is the limit.');
  if (s.roundsLeft < 1) return no('Too close to the deadline for another message.');
  switch (action.tool) {
    case 'ask':
      return p.status === 'outdated' ? no('We already know they are wrong. Correct them.') : p.replies === 0 ? no('They have not replied yet. Resend instead.') : { ok: true };
    case 'correct':
      if (p.status !== 'outdated') return no('Nothing they said is wrong.');
      return canWaitForSource(p, s) ? no('Somebody else misled them. Deal with that person first and give it one round.') : { ok: true };
    case 'resend':
      if (p.replies > 0) return no('They have replied, so a resend tells us nothing.');
      return p.tries < 2 ? { ok: true } : no('Two follow-ups went unanswered. Another will not help.');
    case 'trace': {
      const stray = strayOf(s, p.id);
      if (!stray) return no('Nobody else holds the same unannounced value.');
      if (p.heardFrom) return no('They already said where it came from.');
      if (p.traced) return no('Already asked.');
      const asked = s.people.filter((x) => stray.holders.includes(x.id) && x.traced).length;
      return asked >= MAX_TRACES ? no('Enough people have been asked about this value.') : { ok: true };
    }
  }
}

/** Costs are in the same made-up unit as the loss from one person arriving wrong, which is 10. */
const COST: Record<ActionTool, number> = { ask: 0.4, correct: 0.5, resend: 0.5, trace: 0.6, call: 3 };
const LOSS = 10;
const ANSWER_RATE = 0.75;
const FIX_RATE = 0.7;

export interface Option {
  tool: ActionTool;
  value: number;
}

/**
 * Expected benefit of each allowed action for one person, best first.
 *
 * `ask` is worth the value of perfect information scaled by the chance of an answer: it is only
 * useful when the answer could change what we do. The others are worth the loss they remove.
 */
export function options(p: PersonState, s: Situation): Option[] {
  const r = risk(p);
  const leave = p.stake * LOSS * r;
  const fixed = Math.min(p.stake * LOSS * (1 - FIX_RATE), COST.call) + COST.correct;
  const now = Math.min(leave, COST.call);
  const stray = strayOf(s, p.id);
  const value: Record<ActionTool, number> = {
    ask: ANSWER_RATE * Math.max(0, now - r * Math.min(fixed, now)) + ANSWER_RATE * leave * 0.25 - COST.ask,
    correct: leave * FIX_RATE - COST.correct,
    resend: leave * FIX_RATE * (p.silentRounds > 1 ? 0.3 : 0.6) - COST.resend,
    trace: stray ? stray.holders.length * LOSS * 0.4 - COST.trace : 0,
    call: leave * 0.95 - COST.call,
  };
  // Knowing the source is worth it once. Holders the source already explains are simply corrected.
  if (stray?.source || p.tries > 0) value.trace = 0;
  return (Object.keys(value) as ActionTool[])
    .filter((tool) => value[tool] > 0 && gate({ tool, person: p.id }, s).ok)
    .map((tool) => ({ tool, value: Math.round(value[tool] * 10) / 10 }))
    .sort((a, b) => b.value - a.value);
}

/**
 * Someone misled by another person can wait one step while that person is asked or corrected,
 * because fixing the source often fixes them too. Never close to the deadline.
 */
export function canWaitForSource(p: PersonState, s: Situation): boolean {
  const stray = strayOf(s, p.id);
  if (!stray || s.roundsLeft <= 4) return false;
  const holders = s.people.filter((x) => stray.holders.includes(x.id));
  if (holders.some((x) => x.id !== p.id && x.traced && x.awaitingSince !== null)) return true;
  if (!stray.source || stray.source === p.id) return false;
  const source = s.people.find((x) => x.id === stray.source);
  if (source?.status === 'current') return source.currentIn !== null && s.round - source.currentIn <= 1;
  return source?.status === 'outdated' && source.tries < 3;
}

/** What code would do on its own. The model may do better, and this covers for it when it cannot. */
export function fallbackPlan(s: Situation): Action[] {
  let calls = s.plan.callBudget - s.callsUsed;
  const reason: Record<ActionTool, string> = {
    ask: 'Their reply does not show what they believe.',
    correct: 'They stated something that is not the new plan.',
    resend: 'No reply yet.',
    trace: 'Several people hold the same unannounced value.',
    call: 'Messages are not getting through.',
  };
  const traces = new Map<Stray, number>(s.strays.map((x) => [x, s.people.filter((p) => x.holders.includes(p.id) && p.traced).length]));
  const ranked = s.people
    .filter((p) => !isClosed(p) && !canWaitForSource(p, s))
    .map((p) => ({ p, best: options(p, s).find((o) => o.tool !== 'call' || calls > 0) }))
    .filter((x): x is { p: PersonState; best: Option } => x.best !== undefined)
    .sort((a, b) => b.best.value - a.best.value);
  return ranked
    .filter((x) => x.best.tool !== 'call' || calls-- > 0)
    .filter(({ p, best }) => {
      const stray = strayOf(s, p.id);
      if (!stray || stray.source || best.tool === 'call') return true;
      const n = traces.get(stray)!;
      if (best.tool === 'trace' && n < MAX_TRACES) return traces.set(stray, n + 1), true;
      return best.tool !== 'trace' && n === 0;
    })
    .map(({ p, best }) => ({ tool: best.tool, person: p.id, why: reason[best.tool] }));
}

/**
 * True when nobody who is still open has an answer due or an action worth taking.
 * Waiting longer would change nothing, so the organiser should hear about them now.
 */
export function nothingLeft(s: Situation): boolean {
  const open = s.people.filter((p) => !isClosed(p));
  return open.length > 0 && open.every((p) => p.tries > 0 && p.awaitingSince === null && !canWaitForSource(p, s) && options(p, s).length === 0);
}

/** At the deadline, spend the remaining calls where being wrong costs most. */
export function callList(s: Situation): string[] {
  return s.people
    .filter((p) => !isClosed(p))
    .sort((a, b) => b.stake * risk(b) - a.stake * risk(a) || a.id.localeCompare(b.id))
    .map((p) => p.id);
}
