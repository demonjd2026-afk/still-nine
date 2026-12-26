import * as Tabs from '@radix-ui/react-tabs';
import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import type { RoomView } from '../../shared/view.ts';
import type { Status } from '../../core/types.ts';
import { onTheGlass, STATUS } from '../words.ts';
import { AgentPanel } from './AgentPanel.tsx';
import { Icon } from './Icon.tsx';
import { Section } from './Section.tsx';

const URGENCY: Status[] = ['handed', 'outdated', 'unclear', 'silent', 'waiting', 'current'];

function People({ view, onPick }: { view: RoomView; onPick: (id: string) => void }) {
  const groups = URGENCY.map((s) => ({ s, people: view.people.filter((p) => p.status === s).sort((a, b) => b.stake - a.stake) })).filter((g) => g.people.length);
  return (
    <div className="parts">
      {groups.map(({ s, people }) => (
        <Section key={s} title={STATUS[s].name} count={people.length} tone={s === 'handed' ? 'call' : s === 'outdated' ? 'warn' : undefined}>
          <ul className="people">
            {people.map((p) => (
              <li key={p.id}>
                <button type="button" data-status={p.status} onClick={() => onPick(p.id)}>
                  <span className="mini">{onTheGlass(p).slice(0, 7)}</span>
                  <span>
                    <b>{p.name}</b>
                    <small>{p.because}</small>
                  </span>
                  <Icon name="next" size={18} />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}

function Rumours({ view, onPick }: { view: RoomView; onPick: (id: string) => void }) {
  const name = (id: string) => view.people.find((p) => p.id === id)?.name ?? id;
  const past = view.events.filter((e) => e.kind === 'trace').reverse();
  return (
    <div className="parts">
      <Section title="Spreading now" icon="route" count={view.strays.length || undefined} tone={view.strays.length ? 'warn' : undefined}>
        {view.strays.map((s) => (
          <article key={s.fact + s.value} className="stray">
            <h4>
              {s.holders.length} people say {s.value}
            </h4>
            <p>{s.source ? `It started with ${name(s.source)}.` : s.outside ? `One of them names ${s.outside}.` : 'The agent is asking where they heard it.'}</p>
            <ul>
              {[...s.holders].sort((a, b) => Number(b === s.source) - Number(a === s.source)).map((h) => (
                <li key={h} data-source={h === s.source || undefined}>
                  <button type="button" onClick={() => onPick(h)}>
                    {name(h)}
                  </button>
                </li>
              ))}
            </ul>
          </article>
        ))}
        {!view.strays.length && <p className="empty">{past.length ? 'Nobody shares a wrong value now.' : 'When two or more people believe something nobody announced, it shows up here.'}</p>}
      </Section>
      {past.length > 0 && (
        <Section title="What the agent worked out" icon="eye" count={past.length}>
          <ol className="rows">
            {past.map((e) => (
              <li key={e.id} className="event">
                <p className="event-text">{e.text}</p>
                {e.detail && <p className="event-detail">{e.detail}</p>}
              </li>
            ))}
          </ol>
        </Section>
      )}
    </div>
  );
}

const TABS = [
  { id: 'agent', name: 'Agent', icon: 'eye' },
  { id: 'people', name: 'People', icon: 'people' },
  { id: 'rumours', name: 'Rumours', icon: 'route' },
] as const;

export function SideTabs({ view, onPick, onReached, first }: { view: RoomView; onPick: (id: string) => void; onReached: (id: string) => void; first?: ReactNode }) {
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
        <div className="parts parts-first">{first}</div>
        <AgentPanel view={view} onPick={onPick} onReached={onReached} />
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
