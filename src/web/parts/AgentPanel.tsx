import type { EventView, RoomView } from '../../shared/view.ts';
import { plural } from '../words.ts';
import { Icon } from './Icon.tsx';
import { Newest, Section } from './Section.tsx';

const NOTE: Record<EventView['kind'], string> = {
  start: 'Start',
  connect: 'Connected',
  read: 'Read',
  thought: 'Plan',
  act: 'Did',
  refused: 'Stopped by a rule',
  trace: 'Found a pattern',
  flag: 'For you',
  fallback: 'Rules took over',
  call: 'Handed to you',
  done: 'Finished',
};

function now(view: RoomView): string {
  if (view.phase === 'draft') return 'Waiting for your approval';
  if (view.phase === 'done') return 'Finished';
  if (view.thinking) return 'Choosing who to help next';
  const waiting = view.people.filter((p) => p.waiting).length;
  return waiting ? `Waiting for ${plural(waiting, 'reply', 'replies')}` : 'Reading replies';
}

/** What the agent is doing, what it needs from you, what it decided and what people said. */
export function AgentPanel({ view, onPick, onReached }: { view: RoomView; onPick: (id: string) => void; onReached?: (id: string) => void }) {
  const latest = view.phase === 'running' ? view.events.findLast((e) => e.kind === 'thought') : undefined;
  const newest = [...view.events].reverse();
  const reads = newest.filter((e) => e.kind === 'read');
  const flags = newest.filter((e) => e.kind === 'flag');
  const decisions = newest.filter((e) => e !== latest && e.kind !== 'read' && e.kind !== 'flag');
  const calls = view.people.filter((p) => p.status === 'handed' && !p.reached);
  const written = view.people.reduce((n, p) => n + p.thread.filter((m) => m.from === 'agent' && m.tool !== 'announce').length, 0);
  return (
    <div className="parts">
      <Section title="Right now" icon="eye">
        <p className="now" data-busy={view.phase === 'running' || undefined} role="status">
          {now(view)}
        </p>
        {latest && <p className="thought">{latest.text}</p>}
        {view.phase !== 'draft' && (
          <dl className="stats">
            <div><dt>Replies read</dt><dd>{reads.length}</dd></div>
            <div><dt>Follow-ups sent</dt><dd>{written}</dd></div>
            <div><dt>For you to call</dt><dd>{view.people.filter((p) => p.status === 'handed').length}</dd></div>
          </dl>
        )}
        {view.standIn && <p className="notice">No AI model is running here. A small set of rules is standing in for it, so judge the app by this, not the agent.</p>}
        {view.modelDown && (
          <p className="notice">
            The language model is not answering ({view.modelDown}). Built-in rules are running instead. They can spot a wrong time, but they never mark anyone as having the new plan.
          </p>
        )}
      </Section>

      {calls.length + flags.length > 0 && (
        <Section title="Needs you" icon="phone" count={calls.length + flags.length} tone="call">
          <ol className="rows">
            {calls.map((p) => (
              <li key={p.id} className="need">
                <button type="button" className="link" onClick={() => onPick(p.id)}>
                  Call {p.name}
                </button>
                {onReached && (
                  <button type="button" className="button button-quiet" onClick={() => onReached(p.id)} aria-label={`I called ${p.name}`}>
                    <Icon name="check" size={18} /> Called
                  </button>
                )}
                <span>{p.because}</span>
              </li>
            ))}
            {flags.map((e) => (
              <li key={e.id} className="need">
                {e.person ? <button type="button" className="link" onClick={() => onPick(e.person!)}>{e.text}</button> : <b>{e.text}</b>}
                {e.detail && <span>“{e.detail}”</span>}
              </li>
            ))}
          </ol>
        </Section>
      )}

      <Section title="What it decided" icon="route" count={decisions.length || undefined}>
        {decisions.length ? (
          <Newest
            className="rows"
            rows={decisions.map((e) => (
              <li key={e.id} className="event" data-kind={e.kind}>
                <span className="event-kind">{NOTE[e.kind]}</span>
                {e.person ? (
                  <button type="button" className="event-text link" onClick={() => onPick(e.person!)}>
                    {e.text}
                  </button>
                ) : (
                  <p className="event-text">{e.text}</p>
                )}
                {e.detail && <p className="event-detail">{e.detail}</p>}
              </li>
            ))}
          />
        ) : (
          <p className="empty">Approve the announcement and the agent starts work. Each decision is listed here with its reason.</p>
        )}
      </Section>

      {reads.length > 0 && (
        <Section title="What people said" icon="chat" count={reads.length}>
          <Newest
            className="rows"
            rows={reads.map((e) => (
              <li key={e.id} className="event event-read">
                <button type="button" className="link" onClick={() => onPick(e.person!)}>
                  <q>{e.detail}</q>
                </button>
                <span>{e.text}</span>
              </li>
            ))}
          />
        </Section>
      )}
    </div>
  );
}
