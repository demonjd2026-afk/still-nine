import type { Fact, PersonState, Stray } from './types.ts';
import { fold } from './time.ts';

/** Matches a name from a reply to exactly one person, or gives up. */
export function matchName(name: string, people: Pick<PersonState, 'id' | 'name'>[]): string | null {
  const n = fold(name).replace(/[^\p{L}\p{M} ]/gu, '').replace(/\b(sir|maam|madam|bhai|bhaiya|didi|ji|mam)\b/g, '').trim();
  if (!n) return null;
  const full = people.filter((p) => fold(p.name) === n);
  if (full.length === 1) return full[0]!.id;
  const first = people.filter((p) => fold(p.name).split(' ')[0] === n.split(' ')[0]);
  return first.length === 1 && !(n.includes(' ') && fold(first[0]!.name) !== n) ? first[0]!.id : null;
}

/**
 * Groups people who hold the same value that nobody announced, then looks for where it began.
 *
 * Who-told-whom comes from replies. If the pointers lead to one person who points at nobody,
 * that person is the source. If they conflict, rumour centrality (Shah and Zaman, 2011) breaks
 * the tie: on a tree of n holders, R(v) = n! / product of subtree sizes when rooted at v.
 */
export function findStrays(people: PersonState[], facts: Fact[]): Stray[] {
  const out: Stray[] = [];
  for (const fact of facts) {
    const groups = new Map<string, PersonState[]>();
    for (const p of people) {
      const b = p.facts[fact.key];
      if (b?.verdict !== 'other' || !b.value) continue;
      groups.set(b.value, [...(groups.get(b.value) ?? []), p]);
    }
    for (const [value, holders] of groups) {
      if (holders.length < 2) continue;
      out.push({ fact: fact.key, value, holders: holders.map((h) => h.id), ...origin(holders, people) });
    }
  }
  return out;
}

function origin(holders: PersonState[], people: PersonState[]): Pick<Stray, 'source' | 'outside'> {
  const toldBy = new Map<string, string>();
  const outside = new Map<string, number>();
  for (const h of holders) {
    if (!h.heardFrom) continue;
    const id = matchName(h.heardFrom, people);
    if (id && id !== h.id) toldBy.set(h.id, id);
    else if (!id) outside.set(h.heardFrom, (outside.get(h.heardFrom) ?? 0) + 1);
  }
  const topOutside = [...outside].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  if (!toldBy.size) return { source: null, outside: topOutside };

  const roots = new Map<string, number>();
  for (const start of toldBy.keys()) {
    const seen = new Set<string>();
    let at = start;
    while (toldBy.has(at) && !seen.has(at)) {
      seen.add(at);
      at = toldBy.get(at)!;
    }
    if (!seen.has(at)) roots.set(at, (roots.get(at) ?? 0) + 1);
  }
  const ranked = [...roots].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 1 || (ranked[0] && ranked[1] && ranked[0][1] > ranked[1][1])) return { source: ranked[0]![0], outside: topOutside };
  return { source: rumourCentre(toldBy), outside: topOutside };
}

/** Node with the highest rumour centrality in the largest connected group. Works in logs to avoid overflow. */
export function rumourCentre(edges: Map<string, string>): string | null {
  const near = new Map<string, Set<string>>();
  const link = (a: string, b: string) => near.set(a, (near.get(a) ?? new Set()).add(b));
  for (const [a, b] of edges) {
    link(a, b);
    link(b, a);
  }
  const size = (v: string, parent: string | null, seen: Set<string>): { n: number; logProduct: number } => {
    seen.add(v);
    let n = 1;
    let logProduct = 0;
    for (const w of near.get(v)!) {
      if (w === parent || seen.has(w)) continue;
      const sub = size(w, v, seen);
      n += sub.n;
      logProduct += sub.logProduct;
    }
    return { n, logProduct: logProduct + Math.log(n) };
  };
  let best: { id: string; n: number; score: number } | null = null;
  for (const v of [...near.keys()].sort()) {
    const { n, logProduct } = size(v, null, new Set());
    if (!best || n > best.n || (n === best.n && -logProduct > best.score + 1e-9)) best = { id: v, n, score: -logProduct };
  }
  return best?.id ?? null;
}
