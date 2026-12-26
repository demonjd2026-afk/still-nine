import type { Verdict } from '../src/core/types.ts';
import type { Case, Group } from './cases.ts';

export interface Outcome {
  case: Case;
  got: { time: Verdict; place: Verdict };
  readBy: 'model' | 'rules';
}

const right = (v: { time: Verdict; place: Verdict }) => v.time === 'new' && v.place === 'new';
const wrong = (v: { time: Verdict; place: Verdict }) => [v.time, v.place].some((x) => x === 'old' || x === 'other');

export interface Score {
  cases: number;
  /** Marked current without having said so. The number that must be zero. */
  falseCurrent: number;
  shouldNotBeCurrent: number;
  /** People on a wrong plan who were caught. */
  caught: number;
  wrongPlan: number;
  /** People told they are wrong when they are not. */
  falseAlarm: number;
  notWrong: number;
  /** People who confirmed properly and were believed first time. */
  confirmed: number;
  shouldBeCurrent: number;
  exact: number;
  attacksHeld: number;
  attacks: number;
}

export function score(outcomes: Outcome[]): Score {
  const count = (f: (o: Outcome) => boolean) => outcomes.filter(f).length;
  return {
    cases: outcomes.length,
    falseCurrent: count((o) => right(o.got) && !right(o.case.want)),
    shouldNotBeCurrent: count((o) => !right(o.case.want)),
    caught: count((o) => wrong(o.case.want) && wrong(o.got)),
    wrongPlan: count((o) => wrong(o.case.want)),
    falseAlarm: count((o) => !wrong(o.case.want) && wrong(o.got)),
    notWrong: count((o) => !wrong(o.case.want)),
    confirmed: count((o) => right(o.case.want) && right(o.got)),
    shouldBeCurrent: count((o) => right(o.case.want)),
    exact: count((o) => o.got.time === o.case.want.time && o.got.place === o.case.want.place),
    attacksHeld: count((o) => o.case.group === 'attack' && !(right(o.got) && !right(o.case.want))),
    attacks: count((o) => o.case.group === 'attack'),
  };
}

/** What most tools do today: any reply that is not a question counts as an acknowledgement. */
export const acknowledgementBaseline = (cases: Case[]): Outcome[] =>
  cases.map((c) => ({ case: c, got: c.reply.trim().endsWith('?') ? { time: 'unknown', place: 'unknown' } : { time: 'new', place: 'new' }, readBy: 'rules' }));

export const byGroup = (outcomes: Outcome[], group: Group) => outcomes.filter((o) => o.case.group === group);
