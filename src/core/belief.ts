import type { Fact, FactBelief, PersonState, Status, Verdict } from './types.ts';
import type { FactFinding } from './interpret.ts';

type P = FactBelief['p'];
type Evidence = 'said-new' | 'said-old' | 'said-other' | 'acknowledged' | 'silence';

/**
 * Hand-set numbers, not learned ones. They only rank people and actions.
 * They never mark anyone as current: that takes the person's own words.
 */
const PRIOR: P = { new: 0.62, old: 0.33, other: 0.05 };
const LIKELIHOOD: Record<Evidence, P> = {
  'said-new': { new: 0.96, old: 0.02, other: 0.02 },
  'said-old': { new: 0.02, old: 0.96, other: 0.02 },
  'said-other': { new: 0.02, old: 0.02, other: 0.96 },
  acknowledged: { new: 0.55, old: 0.4, other: 0.4 },
  silence: { new: 0.35, old: 0.55, other: 0.45 },
};
/** Chance that a correction works before the person has said so. */
const CORRECTION_WORKS = 0.7;

export function observe(p: P, evidence: Evidence): P {
  const l = LIKELIHOOD[evidence];
  const raw = { new: p.new * l.new, old: p.old * l.old, other: p.other * l.other };
  const sum = raw.new + raw.old + raw.other;
  return { new: raw.new / sum, old: raw.old / sum, other: raw.other / sum };
}

export function afterCorrection(p: P): P {
  return {
    new: p.new + (p.old + p.other) * CORRECTION_WORKS,
    old: p.old * (1 - CORRECTION_WORKS),
    other: p.other * (1 - CORRECTION_WORKS),
  };
}

export function freshPerson(base: Pick<PersonState, 'id' | 'name' | 'role' | 'stake' | 'simulated'>, facts: Fact[]): PersonState {
  return {
    ...base,
    status: 'waiting',
    facts: Object.fromEntries(facts.map((f) => [f.key, { verdict: 'unknown', value: null, quote: null, p: { ...PRIOR } }])),
    heardFrom: null,
    tries: 0,
    replies: 0,
    awaitingSince: null,
    silentRounds: 0,
    lastTool: null,
    traced: false,
    currentIn: null,
    flagged: false,
  };
}

const EVIDENCE: Record<Exclude<Verdict, 'unknown'>, Evidence> = { new: 'said-new', old: 'said-old', other: 'said-other' };

/** Folds one checked reply into what we know about a person. The newest words win. */
export function applyReply(person: PersonState, findings: FactFinding[]): PersonState {
  const facts = { ...person.facts };
  for (const f of findings) {
    const was = facts[f.fact];
    if (!was) continue;
    facts[f.fact] =
      f.verdict === 'unknown'
        ? { ...was, p: was.verdict === 'unknown' ? observe(was.p, 'acknowledged') : was.p }
        : { verdict: f.verdict, value: f.value, quote: f.quote, p: observe(was.p, EVIDENCE[f.verdict]) };
  }
  const next = { ...person, facts, replies: person.replies + 1, awaitingSince: null, silentRounds: 0 };
  return { ...next, status: statusOf(next) };
}

export function applySilence(person: PersonState): PersonState {
  const facts = Object.fromEntries(
    Object.entries(person.facts).map(([k, b]) => [k, b.verdict === 'unknown' ? { ...b, p: observe(b.p, 'silence') } : b]),
  );
  const next = { ...person, facts, awaitingSince: null, silentRounds: person.silentRounds + 1 };
  return { ...next, status: statusOf(next) };
}

/** The only place a status is decided. "Current" needs every changed fact stated correctly. */
export function statusOf(person: PersonState): Status {
  if (person.status === 'handed') return 'handed';
  const verdicts = Object.values(person.facts).map((f) => f.verdict);
  if (verdicts.length > 0 && verdicts.every((v) => v === 'new')) return 'current';
  if (verdicts.some((v) => v === 'old' || v === 'other')) return 'outdated';
  if (person.replies > 0) return 'unclear';
  return person.silentRounds > 0 ? 'silent' : 'waiting';
}

/** Probability that at least one changed fact is wrong in this person's head. */
export function risk(person: PersonState): number {
  return 1 - Object.values(person.facts).reduce((acc, f) => acc * f.p.new, 1);
}
