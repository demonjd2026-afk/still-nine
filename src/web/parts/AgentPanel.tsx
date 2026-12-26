import type { EventView, RoomView } from '../../shared/view.ts';
import { plural } from '../words.ts';

const NOTE: Record<EventView['kind'], string> = {
  start: 'Start',
  connect: 'Connected',
  read: 'Read',
  thought: 'Thinking',
  act: 'Did',
  refused: 'Stopped by a rule',
  trace: 'Found a pattern',
  flag: 'For you',
  fallback: 'Rules took over',
  call: 'For you',
  done: 'Finished',
};

function now(view: RoomView): string {
  if (view.phase === 'draft') return 'Waiting for your approval';
  if (view.phase === 'done') return 'Finished';
  if (view.thinking) return 'Choosing who to help next';
  const waiting = view.people.filter((p) => p.waiting).length;
  return waiting ? `Waiting for ${plural(waiting, 'reply', 'replies')}` : 'Reading replies';
}

/** Everything the agent did and why, newest first. */
export function AgentPanel({ view, onPick }: { view: RoomView; onPick: (id: string) => void }) {
  const latest = view.phase === 'running' ? view.events.findLast((e) => e.kind === 'thought') : undefined;
  const events = view.events.filter((e) => e !== latest).reverse();
  return (
    <section className="agent">
      <p className="now" data-busy={view.phase === 'running' || undefined} role="status">
        {now(view)}
      </p>
      {view.standIn && <p className="notice">No AI model is running here. A small set of rules is standing in for it, so judge the app by this, not the agent.</p>}
      {view.modelDown && (
        <p className="notice">
          The language model is not answering ({view.modelDown}). Built-in rules are running instead. They can spot a wrong time, but they never mark anyone as having the new plan.
        </p>
      )}
      {latest && <p className="thought">{latest.text}</p>}
      <ol className="feed">
        {events.map((e) => e.kind === 'read' ? (
          <li key={e.id} className="event event-read">
            <button type="button" className="link" onClick={() => onPick(e.person!)}>
              <q>{e.detail}</q>
            </button>
            <span>{e.text}</span>
          </li>
        ) : (
          <li key={e.id} className="event" data-kind={e.kind}>
            <span className="event-kind">{NOTE[e.kind]}</span>
            {e.person ? (
              <button type="button" className="event-text link" onClick={() => onPick(e.person!)}>
                {e.text}
              </button>
            ) : (
              <p className="event-text">{e.text}</p>
            )}
            {e.detail && <p className="event-detail">{e.kind === 'flag' ? `“${e.detail}”` : e.detail}</p>}
          </li>
        ))}
        {!events.length && <li className="empty">Approve the announcement and the agent starts work. Each thing it does will be listed here with its reason.</li>}
      </ol>
    </section>
  );
}
