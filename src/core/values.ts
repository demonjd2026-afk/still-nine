import type { Fact, Verdict } from './types.ts';
import { findTimes, fold, formatTime, sameTime } from './time.ts';

/** A place where the text names a value for a fact. */
export interface Mention {
  verdict: Exclude<Verdict, 'unknown'>;
  value: string;
  start: number;
  end: number;
}

/** Words that name a kind of place, not which one. */
const GENERIC = new Set(
  'block blk building bldg hall room gate floor wing lab campus ground venue centre center the a an at in on new old main same no number'.split(' '),
);
const SAME_AS_BEFORE = /\b(same|usual|as before|like before|earlier (?:one|place|time)|wahi|wahin|pehle wal[aie])\b/;

const words = (s: string): string[] => fold(s).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** The words that set the two values apart: "Block A" and "Block C" differ in "a" and "c". */
function telling(fact: Fact): { old: string[]; new: string[] } {
  const o = words(fact.oldValue);
  const n = words(fact.newValue);
  return { old: o.filter((w) => !n.includes(w)), new: n.filter((w) => !o.includes(w)) };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches a value's telling words. Short ones ("a") must sit beside a kind word ("block a", "a block"). */
function pattern(tokens: string[], fact: Fact): RegExp | null {
  if (!tokens.length) return null;
  const phrase = tokens.map(escape).join('\\W+');
  if (tokens.join('').length >= 3) return new RegExp(`(?<![\\p{L}\\p{N}])${phrase}(?![\\p{L}\\p{N}])`, 'gu');
  const kinds = [...new Set([...words(fact.newValue), ...words(fact.oldValue)].filter((w) => w.length > 2 && GENERIC.has(w))), ...['block', 'blk']];
  const kind = `(?:${[...new Set(kinds)].map(escape).join('|')})`;
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${kind}[\\s-]*${phrase}|${phrase}[\\s-]*${kind})(?![\\p{L}\\p{N}])`, 'gu');
}

function matches(re: RegExp | null, text: string) {
  return re ? [...text.matchAll(re)].map((m) => ({ start: m.index, end: m.index + m[0].length })) : [];
}

/** Finds other values of the same shape, such as "Block B" when the plan is A to C. */
function otherOfShape(fact: Fact, text: string) {
  const kinds = words(fact.newValue).filter((w) => w.length > 2 && GENERIC.has(w));
  const t = telling(fact);
  if (!kinds.length || t.new.length !== 1 || t.new[0]!.length > 3) return [];
  const id = /^\d+$/.test(t.new[0]!) ? '\\d{1,4}' : '[b-hj-z]';
  const kind = kinds.map(escape).join('|');
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:${kind})[\\s-]*(${id})|(${id})[\\s-]*(?:${kind}))(?![\\p{L}\\p{N}])`, 'gu');
  return [...text.matchAll(re)]
    .map((m) => ({ id: (m[1] ?? m[2])!, start: m.index, end: m.index + m[0].length }))
    .filter((m) => m.id !== t.new[0] && m.id !== t.old[0])
    .map((m) => ({ value: `${kinds[0]} ${m.id}`, start: m.start, end: m.end }));
}

/** Every value for `fact` named in the text, whether it is the new one, the old one or neither. */
export function findMentions(fact: Fact, text: string): Mention[] {
  if (fact.kind === 'time') {
    const oldTime = findTimes(fact.oldValue)[0];
    const newTime = findTimes(fact.newValue)[0];
    return findTimes(text).map((t) => ({
      verdict: newTime && sameTime(t, newTime) ? 'new' : oldTime && sameTime(t, oldTime) ? 'old' : 'other',
      value: formatTime(t.minutes),
      start: t.start,
      end: t.end,
    }));
  }
  const s = fold(text);
  const t = telling(fact);
  return [
    ...matches(pattern(t.new, fact), s).map((m) => ({ ...m, verdict: 'new' as const, value: fold(fact.newValue) })),
    ...matches(pattern(t.old, fact), s).map((m) => ({ ...m, verdict: 'old' as const, value: fold(fact.oldValue) })),
    ...otherOfShape(fact, s).map((m) => ({ ...m, verdict: 'other' as const })),
  ].sort((a, b) => a.start - b.start);
}

/** Compares a value somebody gave with the plan. Returns unknown rather than guessing. */
export function compare(fact: Fact, value: string): { verdict: Verdict; value: string | null } {
  const mentions = findMentions(fact, value);
  const first = mentions[0];
  if (first) {
    const agree = mentions.every((m) => m.verdict === first.verdict && m.value === first.value);
    return agree ? { verdict: first.verdict, value: first.value } : { verdict: 'unknown', value: null };
  }
  if (fact.kind === 'time') {
    const bare = /^\W*(\d{1,2}|[a-z]+)\W*$/.exec(fold(value));
    const viaWord = bare && findMentions(fact, `at ${bare[1]}`)[0];
    if (viaWord) return { verdict: viaWord.verdict, value: viaWord.value };
  } else {
    const t = telling(fact);
    const w = words(value).filter((x) => !GENERIC.has(x) || t.new.includes(x) || t.old.includes(x));
    if (w.length === 1 && t.new.length === 1 && w[0] === t.new[0]) return { verdict: 'new', value: fold(fact.newValue) };
    if (w.length === 1 && t.old.length === 1 && w[0] === t.old[0]) return { verdict: 'old', value: fold(fact.oldValue) };
  }
  if (SAME_AS_BEFORE.test(fold(value))) {
    return { verdict: 'old', value: fact.kind === 'time' ? formatTime(findTimes(fact.oldValue)[0]?.minutes ?? 0) : fold(fact.oldValue) };
  }
  return { verdict: 'unknown', value: null };
}
