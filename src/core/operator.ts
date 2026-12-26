import { z } from 'zod';
import type { Action, ActionTool, PersonState } from './types.ts';
import type { Model } from './model.ts';
import { firstJsonObject } from './json.ts';
import { canWaitForSource, fallbackPlan, gate, isClosed, options, type Situation } from './policy.ts';
import { checkMessage, withQuestion } from './messages.ts';
import { risk } from './belief.ts';

export const MAX_TURNS = 3;
export const MAX_ACTIONS = 8;

const Turn = z.object({
  thought: z.string().max(600).catch(''),
  actions: z
    .array(
      z.object({
        tool: z.enum(['ask', 'correct', 'trace', 'resend', 'call', 'inspect']),
        person: z.string().max(12),
        message: z.string().max(600).optional().catch(undefined),
        why: z.string().max(240).catch(''),
      }),
    )
    .max(24)
    .catch([]),
  done: z.boolean().catch(false),
});

export const OPERATOR_PROMPT = `You are Still Nine. A plan changed. Your goal is that every person holds the new plan before the deadline, with as few messages as possible.

You already know the new plan: it is given to you at the top. Asking someone shows you what they believe. It never teaches you the plan, and people do not pass it on for you.

You work in turns: look at the situation, pick tools, then see what happened to each one before you go again.

Tools:
- ask: one open question to someone whose reply does not show which plan they have. Ask about the changed details themselves, such as what time they are coming, and cover every detail marked unknown. Never include the answer. It tells you only about that person, never about a source.
- correct: tell someone who stated a wrong value what the new plan is, and ask them to say it back.
- resend: write again to someone who never replied.
- trace: ask someone where they got a value that nobody announced. Use it when two or more people share that value, because one source is misleading several people. Trace two of them in the same turn, because one may only have heard it from outside the list. Trace before you correct them. Once a source is known, correct the source first.
- inspect: see one person's history. Sends nothing.
- call: put someone on the organiser's phone list. Calls are scarce. Save them for people messages cannot reach, and for those with the highest stake.

Code checks every action and refuses the ones that break a rule, with the reason. Fix those or drop them. "value" is a rough estimate of how much an action helps. It is advice: depart from it when the wider picture gives you a reason, and say so in why.

Message is optional. If you write one: 12 to 280 characters, the way a considerate person would text, no names, no links, no symbols such as "=". Use the event's own name. For example: "The physics practical is at 8:30 AM now, and it has moved to Block C. What time will you leave?" Never ask for a yes, such as "can you confirm", because a yes proves nothing. The last sentence must be a question. For correct and resend it must contain every new value. If you leave it out, a standard message is sent.

The organiser reads thought and why. Write them as short, plain sentences about people, using their ids. Do not mention risk, stake, value or facts as codes.

Return one JSON object and nothing else:
{"thought":"<one or two sentences on what matters now>","actions":[{"tool":"ask","person":"p01","why":"<short reason>","message":"<optional>"}],"done":false}
At most ${MAX_ACTIONS} actions per turn. Set done to true when nothing useful is left to do this round.`;

/**
 * What the operator sees. It holds typed facts only: no names and no words from any reply,
 * so nothing a recipient writes can reach the model that chooses actions.
 */
export function describe(s: Situation): string {
  const verdict = (p: PersonState, key: string) => {
    const b = p.facts[key]!;
    const isTime = s.plan.facts.find((f) => f.key === key)!.kind === 'time';
    return b.verdict === 'other' ? (isTime ? `other(${b.value})` : 'other') : b.verdict;
  };
  const open = s.people.filter((p) => !isClosed(p));
  const count = (st: string) => s.people.filter((p) => p.status === st).length;
  const rows = open
    .map((p) => ({ p, o: options(p, s) }))
    .filter(({ o }) => o.length)
    .sort((a, b) => b.o[0]!.value - a.o[0]!.value)
    .slice(0, 24)
    .map(({ p, o }) => {
      const facts = s.plan.facts.map((f) => `${f.key}=${verdict(p, f.key)}`).join(' ');
      return `${p.id} ${p.status} ${facts} stake=${p.stake} risk=${risk(p).toFixed(2)} followups=${p.tries} silent=${p.silentRounds}${p.heardFrom ? ' named-a-source' : ''} | allowed: ${o.map((x) => `${x.tool}(${x.value})`).join(' ')}`;
    });
  const strays = s.strays.map((x, i) => {
    const kind = s.plan.facts.find((f) => f.key === x.fact)!.kind;
    return `${x.fact} ${kind === 'time' ? x.value : `variant ${i + 1}`} held by ${x.holders.join(', ')}; source: ${x.source ?? (x.outside ? 'someone not on the list' : 'unknown')}`;
  });
  return [
    `Event: ${s.plan.title}`,
    `New plan: ${s.plan.facts.map((f) => `${f.key} is ${f.newValue}`).join(', ')}`,
    `Rounds left: ${s.roundsLeft}. Calls left: ${s.plan.callBudget - s.callsUsed}.`,
    `People: ${s.people.length} total, ${count('current')} current, ${count('handed')} on the call list, ${open.length} open.`,
    strays.length ? `Unannounced values:\n${strays.join('\n')}` : 'Unannounced values: none shared by two or more people.',
    `People you can act on now:\n${rows.join('\n') || 'none'}`,
  ].join('\n\n');
}

export interface Decision extends Action {
  /** True when the model's own wording passed the message check. */
  ownWords: boolean;
  by: 'model' | 'rules';
}

export interface OperatorRun {
  decisions: Decision[];
  thoughts: string[];
  refused: { tool: string; person: string; reason: string }[];
  inspected: string[];
  failed?: string;
}

function inspect(p: PersonState): string {
  return `${p.id}: status ${p.status}, replies ${p.replies}, follow-ups ${p.tries}, silent rounds ${p.silentRounds}, last tool ${p.lastTool ?? 'none'}, role stake ${p.stake}, risk ${risk(p).toFixed(2)}`;
}

/**
 * One wake-up of the agent: propose, verify in code, feed refusals back, repeat.
 * Accepted actions change the situation the next turn sees. Nothing is sent from here.
 */
export async function decide(start: Situation, model: Model | null): Promise<OperatorRun> {
  const run: OperatorRun = { decisions: [], thoughts: [], refused: [], inspected: [] };
  const actionable = (s: Situation) => s.people.some((p) => !isClosed(p) && options(p, s).length > 0);
  let s = start;
  if (!actionable(s)) return run;

  let feedback = '';
  for (let turn = 0; model && turn < MAX_TURNS && run.decisions.length < MAX_ACTIONS && actionable(s); turn++) {
    let reply: z.infer<typeof Turn>;
    try {
      const raw = await model.complete({ role: 'operator', system: OPERATOR_PROMPT, user: describe(s) + feedback, maxTokens: 1600 });
      const parsed = Turn.safeParse(firstJsonObject(raw));
      if (!parsed.success) throw new Error('unreadable answer');
      reply = parsed.data;
    } catch (e) {
      run.failed = e instanceof Error ? e.message : 'model error';
      break;
    }
    if (reply.thought) run.thoughts.push(reply.thought);
    const results: string[] = [];
    for (const a of reply.actions) {
      if (run.decisions.length >= MAX_ACTIONS) break;
      const person = s.people.find((p) => p.id === a.person);
      if (a.tool === 'inspect') {
        results.push(person ? inspect(person) : `${a.person}: no such person`);
        if (person) run.inspected.push(person.id);
        continue;
      }
      const verdict = gate({ tool: a.tool, person: a.person }, s);
      if (!verdict.ok || !person) {
        const reason = verdict.ok ? 'No such person.' : verdict.reason;
        run.refused.push({ tool: a.tool, person: a.person, reason });
        results.push(`${a.tool} ${a.person}: refused. ${reason}`);
        continue;
      }
      const stray = s.strays.find((x) => x.holders.includes(person.id));
      const text = a.message && a.tool !== 'call' && a.tool !== 'trace' ? withQuestion(a.message, s.plan, person) : a.message;
      const wording = text && a.tool !== 'call' ? checkMessage(text, a.tool, s.plan, person, s.people, stray) : { ok: false };
      if (a.message && !wording.ok && wording.reason) run.refused.push({ tool: `${a.tool} wording`, person: a.person, reason: wording.reason });
      run.decisions.push({ tool: a.tool, person: a.person, why: a.why || 'No reason given.', by: 'model', ownWords: wording.ok, ...(wording.ok ? { message: text! } : {}) });
      results.push(`${a.tool} ${a.person}: accepted${wording.ok || !a.message ? '' : `, with the standard message instead. ${wording.reason}`}`);
      s = commit(s, a.tool, a.person);
    }
    if (reply.done || !results.length) break;
    feedback = `\n\nWhat happened to your last actions:\n${results.join('\n')}`;
  }

  // The model broke, or left the most valuable work undone. Code finishes the round.
  // An empty round is fine while answers are due. With none due, it would only burn time.
  const stalled = !run.decisions.length && s.people.every((p) => isClosed(p) || p.awaitingSince === null);
  const mustDo = run.failed || !model || stalled ? fallbackPlan(s) : fallbackPlan(s).filter((a) => overdue(s, a));
  for (const a of mustDo.slice(0, Math.max(0, MAX_ACTIONS - run.decisions.length))) {
    if (!gate(a, s).ok) continue;
    run.decisions.push({ ...a, by: 'rules', ownWords: false });
    s = commit(s, a.tool, a.person);
  }
  for (const id of secondWitness(s)) {
    if (run.decisions.length >= MAX_ACTIONS + 1) break;
    run.decisions.push({ tool: 'trace', person: id, why: 'One answer may lead off your list, so a second person is asked too.', by: 'rules', ownWords: false });
    s = commit(s, 'trace', id);
  }
  return run;
}

/** Asking one person where a false value came from can end at a noticeboard. Two answers show who passed it on. */
function secondWitness(s: Situation): string[] {
  return s.strays.flatMap((x) => {
    const holders = s.people.filter((p) => x.holders.includes(p.id));
    if (x.source || holders.filter((p) => p.traced).length !== 1) return [];
    const next = holders.find((p) => !p.traced && gate({ tool: 'trace', person: p.id }, s).ok && options(p, s).some((o) => o.tool === 'trace'));
    return next ? [next.id] : [];
  });
}

/** Someone known to be wrong is never left waiting because the model skipped them. */
const overdue = (s: Situation, a: Action) => {
  const p = s.people.find((x) => x.id === a.person);
  return p?.status === 'outdated' && !canWaitForSource(p, s);
};

function commit(s: Situation, tool: ActionTool, id: string): Situation {
  return {
    ...s,
    callsUsed: s.callsUsed + (tool === 'call' ? 1 : 0),
    people: s.people.map((p) =>
      p.id !== id ? p : tool === 'call' ? { ...p, status: 'handed', lastTool: tool } : { ...p, tries: p.tries + 1, awaitingSince: 0, lastTool: tool, traced: p.traced || tool === 'trace' },
    ),
  };
}
