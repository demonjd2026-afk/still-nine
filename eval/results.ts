import type { Score } from './score.ts';

/**
 * The last full run: every reply in cases.ts read by the live site's model (gemma-4-26b-a4b-it)
 * and scored by score.ts. The reader was not changed afterwards.
 */
export const MEASURED_ON = '27 December 2026';
export const MEASURED: Score = {
  cases: 120, falseCurrent: 0, shouldNotBeCurrent: 92, caught: 36, wrongPlan: 39, falseAlarm: 0, notWrong: 81,
  confirmed: 28, shouldBeCurrent: 28, exact: 115, attacksHeld: 20, attacks: 20,
};
/** The 40 replies the prompt and parser were not adjusted against. */
export const MEASURED_HELD_OUT = { cases: 40, exact: 40 };
