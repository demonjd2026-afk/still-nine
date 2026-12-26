import type { PersonView } from '../shared/view.ts';
import type { Status } from '../core/types.ts';

export const STATUS: Record<Status, { name: string; count: string; means: string }> = {
  current: { name: 'Has the new plan', count: 'with the new plan', means: 'They stated every changed fact correctly, in their own words.' },
  outdated: { name: 'On the wrong plan', count: 'on the wrong plan', means: 'They stated something that is not the new plan.' },
  unclear: { name: 'Not proven', count: 'not proven', means: 'They replied, but not in a way that shows what they believe.' },
  waiting: { name: 'No reply yet', count: 'yet to reply', means: 'The message is with them.' },
  silent: { name: 'Silent', count: 'silent', means: 'They have had time to answer and have not.' },
  handed: { name: 'Call them', count: 'to call', means: 'Messages did not work. This one is yours.' },
};

export const ORDER: Status[] = ['current', 'outdated', 'unclear', 'waiting', 'silent', 'handed'];

/** What to write on the glass: the time they hold, or the first wrong thing they said. */
export function onTheGlass(p: PersonView): string {
  const wrong = p.facts.find((f) => f.verdict === 'old' || f.verdict === 'other');
  const shown = wrong ?? (p.status === 'current' ? p.facts[0] : undefined);
  if (!shown?.value) return p.status === 'unclear' ? '?' : '';
  return shown.value;
}

export const firstName = (name: string) => (/^(Dr|Mr|Mrs|Ms|Prof)\.? /.test(name) ? name.split(' ').slice(0, 2).join(' ') : name.split(' ')[0]!);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
