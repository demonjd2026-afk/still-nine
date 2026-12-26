import { describe, expect, it } from 'vitest';
import { findTimes, formatTime } from '../src/core/time.ts';
import { compare, findMentions } from '../src/core/values.ts';
import { DEMO_PLAN } from '../src/demo/cast.ts';

const [time, place] = DEMO_PLAN.facts as [typeof DEMO_PLAN.facts[0], typeof DEMO_PLAN.facts[0]];

describe('clock times', () => {
  const cases: [string, string[]][] = [
    ['see you at 9', ['9:00']],
    ['8:30 am', ['8:30']],
    ['8.30', ['8:30']],
    ['reach by 0830', ['8:30']],
    ['half past eight', ['8:30']],
    ['quarter to nine', ['8:45']],
    ['eight thirty', ['8:30']],
    ['saadhe aath baje', ['8:30']],
    ['sadhe 8 baje', ['8:30']],
    ['paune nau', ['8:45']],
    ['sava nau baje', ['9:15']],
    ['nau baje', ['9:00']],
    ['kal 9 baje', ['9:00']],
    ['९ baje', ['9:00']],
    ['9', ['9:00']],
    ['not 9 anymore, 8:30', ['8:30']],
    ['its 9pm', ['9:00']],
    ['ok', []],
    ['I have 3 friends and 9 books', []],
    ['roll number 2026', []],
    ['give me 10 min', []],
    ['do it', []],
    ['at 100%', []],
  ];
  it.each(cases)('%s', (text, want) => {
    expect(findTimes(text).map((t) => formatTime(t.minutes))).toEqual(want);
  });
});

describe('places', () => {
  it.each([
    ['going to block c', 'new'],
    ['C block', 'new'],
    ['Block A as usual', 'old'],
    ['BLOCK-C', 'new'],
    ['Block B', 'other'],
    ['b block', 'other'],
  ])('%s is %s', (text, want) => expect(findMentions(place, text)[0]?.verdict).toBe(want));

  it.each(['a friend told me', 'see you', 'vitamin c', 'I got a c in maths'])('%s names no place', (text) =>
    expect(findMentions(place, text)).toEqual([]));
});

describe('other kinds of change', () => {
  const gate = { key: 'place', label: 'Place', kind: 'text' as const, oldValue: 'Gate 2', newValue: 'Gate 5' };
  const shift = { key: 'time', label: 'Time', kind: 'time' as const, oldValue: '10 PM', newValue: '9:30 PM' };
  const day = { key: 'day', label: 'Day', kind: 'text' as const, oldValue: 'Friday', newValue: 'Monday' };
  it.each([
    [gate, '9.30 at gate 5', 'new'],
    [gate, 'ok 10pm gate 2', 'old'],
    [gate, 'gate 7', 'other'],
    [shift, '9.30 at gate 5', 'new'],
    [shift, 'ok 10pm gate 2', 'old'],
    [day, 'see you monday', 'new'],
    [day, 'Friday right', 'old'],
  ])('$label in "%s"', (fact, text, want) => expect(findMentions(fact, text).map((m) => m.verdict)).toEqual([want]));
});

describe('comparing a value', () => {
  it('reads bare values', () => {
    expect(compare(time, '9').verdict).toBe('old');
    expect(compare(time, '8:30').verdict).toBe('new');
    expect(compare(place, 'C').verdict).toBe('new');
    expect(compare(time, '9:30')).toEqual({ verdict: 'other', value: '9:30' });
  });
  it('treats "same place" as the old value', () => expect(compare(place, 'same place').verdict).toBe('old'));
  it('keeps am and pm apart', () => expect(compare(time, '8:30 pm').verdict).toBe('other'));
  it('gives up when two values are named', () => expect(compare(time, '8:30 or 9:00').verdict).toBe('unknown'));
  it('gives up on nothing', () => expect(compare(place, 'yes').verdict).toBe('unknown'));
});
