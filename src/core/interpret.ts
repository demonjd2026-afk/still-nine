import type { Claim, Fact, Reading, Verdict } from './types.ts';
import { fold } from './time.ts';
import { compare, findMentions } from './values.ts';

export interface FactFinding {
  fact: string;
  verdict: Verdict;
  value: string | null;
  quote: string | null;
  /** Plain-language reason, shown to the organiser. */
  because: string;
}

export interface Interpretation {
  findings: FactFinding[];
  heardFrom: string | null;
  saysPlanChanged: boolean;
  /** Claims thrown away because the reply does not support them. */
  dropped: { claim: Claim; because: string }[];
}

const squash = (s: string) => fold(s).replace(/\s+/g, ' ').trim();

/** Where the quote sits in the reply, or null when the reply never says it. */
function locate(quote: string, reply: string): { start: number; end: number } | null {
  const q = squash(quote);
  if (!q) return null;
  const start = squash(reply).indexOf(q);
  return start < 0 ? null : { start, end: start + q.length };
}

/**
 * Turns an untrusted reading into findings the ledger may use.
 *
 * Three checks, all in code:
 *  1. the quote must appear word for word in the reply;
 *  2. the value must be readable from that quote alone;
 *  3. every other value the reply names for the same fact must be accounted for.
 * A claim that fails 1 or 2 is dropped. A fact that fails 3 stays unknown.
 */
export function interpret(reading: Reading, reply: string, facts: Fact[]): Interpretation {
  const text = squash(reply);
  const dropped: Interpretation['dropped'] = [];
  const findings: FactFinding[] = [];

  for (const fact of facts) {
    const kept: { claim: Claim; verdict: Verdict; value: string | null; at: { start: number; end: number } }[] = [];
    for (const claim of reading.claims.filter((c) => c.fact === fact.key)) {
      const at = locate(claim.quote, reply);
      if (!at) {
        dropped.push({ claim, because: 'The quote is not in the reply.' });
        continue;
      }
      const seen = compare(fact, claim.quote);
      const said = compare(fact, claim.value);
      if (seen.verdict === 'unknown') {
        dropped.push({ claim, because: 'The quote does not name a value.' });
        continue;
      }
      if (said.verdict !== 'unknown' && said.value !== seen.value) {
        dropped.push({ claim, because: `The quote says ${seen.value}, not ${said.value}.` });
        continue;
      }
      kept.push({ claim, verdict: seen.verdict, value: seen.value, at });
    }
    findings.push(settle(fact, kept, text));
  }

  const h = reading.heardFrom;
  const heardOk = h && locate(h.quote, reply) && squash(h.quote).includes(squash(h.name)) && squash(h.name).length > 1;
  return { findings, heardFrom: heardOk ? h.name.trim() : null, saysPlanChanged: reading.saysPlanChanged && !findings.every((f) => f.verdict === 'new'), dropped };
}

type Kept = { claim: Claim; verdict: Verdict; value: string | null; at: { start: number; end: number } };

function settle(fact: Fact, kept: Kept[], text: string): FactFinding {
  const unknown = (because: string): FactFinding => ({ fact: fact.key, verdict: 'unknown', value: null, quote: null, because });
  // What someone says is so outweighs what they only ask about.
  const stated = kept.filter((k) => k.claim.stance === 'states');
  const held = stated.length ? stated : kept.filter((k) => k.claim.stance === 'asks');
  const label = fact.label.toLowerCase();
  if (!held.length) return unknown(`They did not say which ${label} they have.`);

  const first = held[0]!;
  if (held.some((k) => k.value !== first.value)) return unknown(`They gave more than one ${label}.`);

  const loose = findMentions(fact, text).filter(
    (m) => m.value !== first.value && !kept.some((k) => m.start < k.at.end && m.end > k.at.start && compare(fact, text.slice(m.start, m.end)).value === k.value),
  );
  if (loose.length) return unknown(`Their reply also mentions ${loose[0]!.value}.`);

  const quote = first.claim.quote.trim();
  if (!stated.length) {
    return unknown(`They asked about the ${label} instead of stating it.`);
  }
  const because = {
    new: `They state the new ${label}.`,
    old: `They still have the old ${label}.`,
    other: `They have a ${label} nobody announced.`,
    unknown: '',
  }[first.verdict];
  return { fact: fact.key, verdict: first.verdict, value: first.value, quote, because };
}
