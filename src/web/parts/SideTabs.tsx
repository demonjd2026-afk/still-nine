import * as Tabs from '@radix-ui/react-tabs';
import { motion } from 'motion/react';
import { useState } from 'react';
import type { RoomView } from '../../shared/view.ts';
import type { Status } from '../../core/types.ts';
import { onTheGlass } from '../words.ts';
import { AgentPanel } from './AgentPanel.tsx';
import { Icon } from './Icon.tsx';

const URGENCY: Status[] = ['outdated', 'handed', 'unclear', 'silent', 'waiting', 'current'];

function People({ view, onPick }: { view: RoomView; onPick: (id: string) => void }) {
  const people = [...view.people].sort((a, b) => URGENCY.indexOf(a.status) - URGENCY.indexOf(b.status) || b.stake - a.stake);
  return (
    <ul className="people">
      {people.map((p) => (
        <motion.li key={p.id} layout="position" transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
          <button type="button" data-status={p.status} onClick={() => onPick(p.id)}>
            <span className="people-win">{onTheGlass(p).slice(0, 7)}</span>
            <span>
              <b>{p.name}</b>
              <small>{p.because}</small>
            </span>
          </button>
        </motion.li>
      ))}
    </ul>
  );
}

function Rumours({ view, onPick }: { view: RoomView; onPick: (id: string) => void }) {
  const name = (id: string) => view.people.find((p) => p.id === id)?.name ?? id;
  const past = view.events.filter((e) => e.kind === 'trace').reverse();
  return (
    <div className="rumours">
      {view.strays.map((s) => (
        <section key={s.fact + s.value}>
          <h3>
            {s.holders.length} people say {s.value}
          </h3>
          <p>{s.source ? `It started with ${name(s.source)}.` : s.outside ? `They heard it from ${s.outside}.` : 'The agent is asking where they heard it.'}</p>
          <ul>
            {s.holders.map((h) => (
              <li key={h}>
                <button type="button" className="link" onClick={() => onPick(h)}>
                  {name(h)}
                </button>
                {h === s.source ? ' passed it on' : ''}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!view.strays.length && <p className="empty">{past.length ? 'Cleared up. Nobody holds a shared wrong value now.' : 'When two or more people believe something nobody announced, it shows up here.'}</p>}
      {past.map((e) => (
        <p key={e.id} className="rumour-past">
          {e.text}
        </p>
      ))}
    </div>
  );
}

const TABS = [
  { id: 'agent', name: 'Agent', icon: 'eye' },
  { id: 'people', name: 'People', icon: 'people' },
  { id: 'rumours', name: 'Rumours', icon: 'route' },
] as const;

export function SideTabs({ view, onPick }: { view: RoomView; onPick: (id: string) => void }) {
  const [tab, setTab] = useState<string>('agent');
  const count: Record<string, number> = { rumours: view.strays.length };
  return (
    <Tabs.Root className="side-tabs" value={tab} onValueChange={setTab}>
      <Tabs.List className="side-list" aria-label="What to look at">
        {TABS.map((t) => (
          <Tabs.Trigger key={t.id} value={t.id}>
            {tab === t.id && <motion.span layoutId="side-pill" className="tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
            <Icon name={t.icon} size={18} />
            <span>{t.name}</span>
            {count[t.id] ? <em>{count[t.id]}</em> : null}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content value="agent" className="side-body" tabIndex={-1}>
        <AgentPanel view={view} onPick={onPick} />
      </Tabs.Content>
      <Tabs.Content value="people" className="side-body" tabIndex={-1}>
        <People view={view} onPick={onPick} />
      </Tabs.Content>
      <Tabs.Content value="rumours" className="side-body" tabIndex={-1}>
        <Rumours view={view} onPick={onPick} />
      </Tabs.Content>
    </Tabs.Root>
  );
}
