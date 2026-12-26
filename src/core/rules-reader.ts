import type { Claim, Fact, Reading } from './types.ts';
import { findMentions } from './values.ts';
import { fold } from './time.ts';

const DOUBT = /\?|\bnot\b|n't\b|\bno longer\b|\binstead of\b|\bnahi+n?\b|\bwas\b|\bfrom\b/;

/**
 * Stand-in for the model when it is down or out of quota. It can spot a clearly wrong value,
 * but it never reports the new one, so nobody is marked current without the model having read them.
 */
export function readWithRules(reply: string, facts: Fact[]): Reading {
  const claims: Claim[] = [];
  if (!DOUBT.test(fold(reply))) {
    for (const fact of facts) {
      const mentions = findMentions(fact, reply);
      const first = mentions[0];
      if (!first || first.verdict === 'new' || mentions.some((m) => m.value !== first.value)) continue;
      claims.push({ fact: fact.key, value: first.value, quote: reply.slice(first.start, first.end), stance: 'states' });
    }
  }
  return { claims, heardFrom: null, saysPlanChanged: false, readBy: 'rules' };
}
