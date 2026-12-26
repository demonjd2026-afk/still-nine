import type { ActionTool, Fact, PersonState, Plan, Stray } from './types.ts';
import { findMentions } from './values.ts';
import { fold } from './time.ts';

const join = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
const TITLE = /^(dr|mr|mrs|ms|prof|sir|smt|shri)\.? /i;
const first = (name: string) => name.replace(TITLE, '').split(' ')[0]!;
const lower = (f: Fact) => f.label.toLowerCase();

export function announcement(plan: Plan): string {
  const changes = plan.facts.map((f) => `${lower(f)} is now ${f.newValue} (was ${f.oldValue})`);
  return `${plan.title} has changed: ${join(changes)}. Please reply so we know you have it.`;
}

const openFacts = (plan: Plan, person: PersonState) => plan.facts.filter((f) => person.facts[f.key]?.verdict !== 'new');
const ASK: Record<Fact['kind'], (f: Fact) => string> = {
  time: () => 'what time will you be there',
  text: (f) => (/place|venue|room|block|hall|where/i.test(f.label) ? 'where are you heading' : `which ${lower(f)} do you have`),
};

/** Wording that code can stand behind. Used whenever the model offers none, or offers something unsafe. */
export function template(tool: ActionTool, plan: Plan, person: PersonState, stray?: Stray): string {
  const open = openFacts(plan, person);
  const question = join((open.length ? open : plan.facts).map((f) => ASK[f.kind](f)));
  const now = plan.facts.map((f) => f.newValue).join(', ');
  // The same words twice read like a machine and get the same answer, so a second try is worded differently.
  const again = person.lastTool === tool;
  switch (tool) {
    case 'ask':
      if (again) return `Sorry to ask again about ${plan.title}. An "ok" doesn't tell us which plan you have. So, ${question}?`;
      return `Quick check on ${plan.title}: ${question}?`;
    case 'correct':
      if (again) return `We still have you on the wrong plan for ${plan.title}. Please go by this: ${now}. Now, ${question}?`;
      return `${plan.title} has moved. It is now ${now}. In your own words, ${question}?`;
    case 'resend':
      if (again) return `Last message before someone calls you. ${plan.title}: ${now}. So, ${question}?`;
      return `This one matters: ${plan.title} is now ${now}. ${question[0]!.toUpperCase()}${question.slice(1)}?`;
    case 'trace':
      return `You mentioned ${stray?.value ?? 'a different value'} for ${plan.title}. Who told you that, or where did you see it?`;
    case 'call':
      return '';
  }
}

const OPEN = /\b(what|when|where|which)\b/i;
const EMPTY = /^(please |kindly )?(confirm|repeat|acknowledge|let (me|us) know)\b/i;

/**
 * "Can you confirm?" gets a yes, and a yes proves nothing. Questions like that are cut,
 * and an open one is added when none is left.
 */
export function withQuestion(text: string, plan: Plan, person: PersonState): string {
  const kept = text.trim().split(/(?<=[.?!])\s+/).filter((x) => x && !EMPTY.test(x) && !(x.endsWith('?') && !OPEN.test(x)));
  const body = kept.join(' ');
  if (kept.some((x) => x.endsWith('?'))) return body;
  const open = openFacts(plan, person);
  return `${body}${/[.!]$/.test(body) ? '' : '.'} In your own words, ${join((open.length ? open : plan.facts).map((f) => ASK[f.kind](f)))}?`;
}

export interface MessageCheck {
  ok: boolean;
  reason?: string;
}

/**
 * Decides whether wording from the model may be sent. The rules are blunt on purpose:
 * a false refusal costs nothing, because the template goes out instead.
 */
export function checkMessage(text: string, tool: ActionTool, plan: Plan, person: PersonState, everyone: Pick<PersonState, 'id' | 'name'>[], stray?: Stray): MessageCheck {
  const no = (reason: string): MessageCheck => ({ ok: false, reason });
  const s = fold(text);
  if (text.length < 12 || text.length > 280) return no('The message must be 12 to 280 characters.');
  if (/https?:|www\.|\b[\w-]+\.(com|in|org|net|io|app|link|ly)\b|@|\+?\d[\d\s-]{7,}/.test(s)) return no('The message has a link, address or phone number.');
  if (/[<>{}[\]`=]/.test(text)) return no('Write it the way a person would, without symbols such as =.');
  if (tool === 'ask' && /\b(hear|heard|told|tell you|source|find out|get (the|this|that|your))\b/.test(s)) return no('An ask must find out which plan they have, not where it came from.');
  const others = everyone.filter((p) => p.id !== person.id && new RegExp(`(?<!\\p{L})${fold(first(p.name))}(?!\\p{L})`, 'u').test(s));
  if (others.length) return no('The message names somebody else.');

  for (const f of plan.facts) {
    const mentions = findMentions(f, text);
    if (tool === 'ask' && mentions.length) return no('A question must not contain the answer.');
    if (tool === 'trace') {
      if (mentions.some((m) => m.value !== stray?.value)) return no('A trace may only mention the value being traced.');
      continue;
    }
    if (mentions.some((m) => m.verdict !== 'new')) return no(`The message mentions a ${lower(f)} that is not the new one.`);
    if ((tool === 'correct' || tool === 'resend') && !mentions.length) return no(`The message leaves out the new ${lower(f)}.`);
  }
  if (tool === 'ask') {
    const missed = openFacts(plan, person).find((f) => !(f.kind === 'time' ? /\b(time|when)\b/ : new RegExp(`\\b(where|which|${fold(f.label).replace(/[^\p{L}\p{N} ]/gu, '')})\\b`, 'u')).test(s));
    if (missed) return no(`The question does not ask about the ${lower(missed)}.`);
  }
  if (!text.includes('?')) return no('The message must end with a question they can answer in their own words.');
  return { ok: true };
}

export const greet = (person: PersonState, body: string) => `Hi ${TITLE.exec(person.name)?.[0] ?? ''}${first(person.name)}. ${body}`;
