import { CAST, DEMO_PLAN } from '../demo/cast.ts';
import type { PersonView, RoomView } from '../shared/view.ts';
import type { Status } from '../core/types.ts';

/**
 * A short loop of what the demo looks like, for the page that starts it.
 * It is drawn from the cast's written replies. No agent is involved until someone presses start.
 */
const FALSE_TIME = ['Rohan Nair', 'Meera Pillai', 'Kabir Singh', 'Zoya Ali', 'Nikhil Joshi'];
const OLD_TIME = ['Diya Sharma', 'Arjun Das'];
const NEVER = ['Suresh Babu', 'Omkar Patil'];

function first(name: string, said: string | null | undefined): Status {
  if (!said) return 'waiting';
  if (FALSE_TIME.includes(name) || OLD_TIME.includes(name)) return 'outdated';
  return /(8[:.]30|half past eight|saadhe aath)/i.test(said) ? 'current' : 'unclear';
}

export const SCENES = [
  { text: 'The new plan goes to 30 people.', clock: 0 },
  { text: 'Most reply. Look closer: some only said ok, and some have it wrong.', clock: 0.12 },
  { text: 'Five share a time nobody announced. It leads back to Rohan.', clock: 0.3 },
  { text: 'It works through them, then gives you the two names to call.', clock: 0.97 },
] as const;

export function previewView(scene: number): RoomView {
  const people = CAST.map((c, i): PersonView => {
    const start = first(c.name, c.says.announce);
    const status: Status = scene === 0 ? 'waiting' : scene < 3 ? start : NEVER.includes(c.name) ? 'handed' : 'current';
    const holds = FALSE_TIME.includes(c.name) ? '9:30' : '9:00';
    const value = status === 'current' ? '8:30' : status === 'outdated' ? holds : null;
    return {
      id: `d${i}`, name: c.name, role: c.role, stake: c.stake, simulated: true, status,
      facts: [{ key: 'time', label: 'Time', verdict: status === 'current' ? 'new' : status === 'outdated' ? 'old' : 'unknown', value, quote: null }],
      tries: 0, waiting: false, heardFrom: null, flagged: false, because: '', reached: false, telegram: false, thread: [],
    };
  });
  const id = (name: string) => people.find((p) => p.name === name)!.id;
  return {
    id: 'preview', mode: 'demo', phase: 'running', title: DEMO_PLAN.title, facts: DEMO_PLAN.facts, announcement: '', callBudget: 3, callsUsed: 0,
    startedAt: null, deadlineAt: null, finishedAt: null, serverNow: 0, people, events: [], thinking: false, modelCalls: 0, modelDown: null, telegramBot: null, standIn: false,
    strays: scene === 2 ? [{ fact: 'time', value: '9:30', holders: FALSE_TIME.map(id), source: id('Rohan Nair'), outside: null }] : [],
  };
}
