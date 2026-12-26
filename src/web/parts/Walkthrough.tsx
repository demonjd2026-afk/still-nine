import * as Tabs from '@radix-ui/react-tabs';
import { useState, type ReactNode } from 'react';
import { interpret } from '../../core/interpret.ts';
import type { Reading } from '../../core/types.ts';
import { DEMO_PLAN } from '../../demo/cast.ts';
import { Icon, type IconName } from './Icon.tsx';

const REPLY = 'Okay, 9:30 at Block C';
const READING: Reading = {
  claims: [
    { fact: 'time', value: '9:30', quote: '9:30', stance: 'states' },
    { fact: 'place', value: 'Block C', quote: 'at Block C', stance: 'states' },
  ],
  heardFrom: null,
  saysPlanChanged: false,
  readBy: 'model',
};
// The same function the server runs, on the reading above.
const FOUND = interpret(READING, REPLY, DEMO_PLAN.facts).findings;

const Code = ({ children }: { children: string }) => (
  <pre className="artefact" tabIndex={0}>
    <code>{children}</code>
  </pre>
);

const STEPS: { name: string; who: 'Model' | 'Code'; icon: IconName; text: string; show: ReactNode }[] = [
  {
    name: 'Read', who: 'Model', icon: 'eye',
    text: 'A model with no tools reads one reply and copies out what it says, with the exact words. It sees no names, no other replies and no instructions from you.',
    show: <Code>{JSON.stringify(READING.claims.map(({ fact, value, quote }) => ({ fact, value, quote })), null, 2)}</Code>,
  },
  {
    name: 'Check', who: 'Code', icon: 'shield',
    text: 'The quote must be in the reply, and the value must be readable from that quote alone. If the reply names a second time that the model skipped, the answer stays open.',
    show: (
      <table className="artefact-table">
        <thead>
          <tr><th>Detail</th><th>Quote found</th><th>Value</th><th>Against the plan</th></tr>
        </thead>
        <tbody>
          {FOUND.map((f) => (
            <tr key={f.fact}>
              <td>{f.fact}</td>
              <td>“{f.quote}”</td>
              <td>{f.verdict === 'new' ? DEMO_PLAN.facts.find((x) => x.key === f.fact)!.newValue : f.value}</td>
              <td data-verdict={f.verdict}>{f.verdict === 'new' ? 'Matches' : f.verdict === 'other' ? 'Never announced' : f.verdict}</td>
            </tr>
          ))}
        </tbody>
      </table>
    ),
  },
  {
    name: 'Remember', who: 'Code', icon: 'layers',
    text: 'A ledger keeps what each person believes about each changed detail. Someone is done only when every one matches the new plan.',
    show: (
      <div className="ledger">
        {[['Farida', '8:30', 'current'], ['Meera', '9:30', 'outdated'], ['Ananya', '?', 'unclear'], ['Suresh', '', 'waiting']].map(([n, v, s]) => (
          <div key={n} data-status={s}>
            <span className="mini">{v}</span>
            <b>{n}</b>
          </div>
        ))}
      </div>
    ),
  },
  {
    name: 'Look for patterns', who: 'Code', icon: 'people',
    text: 'If two or more people hold the same value and nobody announced it, the ledger follows who told whom back to a source.',
    show: <Code>{'time 9:30   announced: never\nheld by     Rohan, Meera, Kabir, Zoya, Nikhil\n\nMeera   heard it from   Rohan\nKabir   heard it from   Rohan\nZoya    heard it from   Rohan\n\nsource      Rohan'}</Code>,
  },
  {
    name: 'Choose', who: 'Model', icon: 'route',
    text: 'A second model sees the ledger as codes and numbers, never anyone’s words. It picks tools: ask, correct, trace, write again, or hand over to you.',
    show: <Code>{'p6  outdated  time=other(9:30)  place=new\np7  outdated  time=other(9:30)  place=new  named-a-source\n\ntime 9:30 held by p6, p7, p8, p9, p10; source: p6\n\n→ correct p6   "one source is misleading several people"'}</Code>,
  },
  {
    name: 'Refuse', who: 'Code', icon: 'close',
    text: 'Every action passes a rule check. A refused action goes back to the model with the reason, and it gets up to three turns to do better.',
    show: (
      <ul className="gate">
        <li data-ok="yes"><Icon name="check" /> <b>correct Rohan</b> <span>Allowed</span></li>
        <li><Icon name="close" /> <b>correct Meera</b> <span>Somebody else misled them. Deal with that person first and give it one round.</span></li>
        <li><Icon name="close" /> <b>call Suresh</b> <span>Too early for a call. Try messages first.</span></li>
      </ul>
    ),
  },
  {
    name: 'Act and wait', who: 'Code', icon: 'send',
    text: 'Messages go out once each. A timer on the server wakes the agent again, whether or not a browser is open.',
    show: (
      <div className="artefact-chat">
        <p className="bubble" data-from="agent">Hi Rohan. Physics practical has moved. It is now 8:30 AM, Block C. In your own words, what time will you be there?</p>
        <p className="bubble" data-from="person">My mistake, it's 8:30 in Block C. Telling everyone now.</p>
      </div>
    ),
  },
];

/** One reply, followed through every stage of the agent. */
export function Walkthrough() {
  const [at, setAt] = useState('0');
  return (
    <Tabs.Root className="walk" value={at} onValueChange={setAt} orientation="vertical">
      <Tabs.List className="walk-list" aria-label="Stages">
        {STEPS.map((s, i) => (
          <Tabs.Trigger key={s.name} value={String(i)} data-who={s.who}>
            <span className="walk-icon"><Icon name={s.icon} size={18} /></span>
            <b>{s.name}</b>
            <small>{s.who}</small>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {STEPS.map((s, i) => (
        <Tabs.Content key={s.name} value={String(i)} className="walk-body">
          <p className="walk-reply">
            Meera replied <q>{REPLY}</q>
          </p>
          <p className="walk-text">{s.text}</p>
          {s.show}
          {i < STEPS.length - 1 && (
            <button type="button" className="button button-quiet" onClick={() => setAt(String(i + 1))}>
              Next: {STEPS[i + 1]!.name} <Icon name="next" size={18} />
            </button>
          )}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
