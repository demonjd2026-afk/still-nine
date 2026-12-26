import type { RoomView } from '../../shared/view.ts';
import { plural } from '../words.ts';
import { Icon } from './Icon.tsx';

/** Where this run has got to, in one line and four steps. Everything here is read from the run itself. */
export function Story({ view }: { view: RoomView }) {
  const name = (id: string) => view.people.find((p) => p.id === id)?.name.split(' ')[0] ?? 'someone';
  const replies = view.people.filter((p) => p.thread.some((m) => m.from === 'person')).length;
  const wrong = view.people.filter((p) => p.status === 'outdated').length;
  const vague = view.people.filter((p) => p.status === 'unclear').length;
  const source = view.strays.find((s) => s.source)?.source;
  const traced = Boolean(source) || view.events.some((e) => e.kind === 'trace');
  const chased = view.events.some((e) => e.kind === 'act');
  const done = view.phase === 'done';
  const steps = [
    { name: 'Sent', on: view.phase !== 'draft' },
    { name: 'Replies read', on: replies > 0 },
    ...(view.mode === 'demo' ? [{ name: 'Rumour found', on: traced }] : []),
    { name: 'Following up', on: chased },
    { name: 'Finished', on: done },
  ];
  const at = steps.findLastIndex((s) => s.on);
  const text =
    view.phase === 'draft' ? 'Nothing is sent until you approve it.'
    : done ? 'The run is over. The summary is beside the building.'
    : source ? `${plural(view.strays.find((s) => s.source)!.holders.length, 'person', 'people')} share a time nobody announced. It leads back to ${name(source)}.`
    : view.strays.length ? 'Several people share something nobody announced. The agent is looking for the source.'
    : wrong + vague > 0 ? `${replies} replied, but ${[wrong && `${wrong} ${wrong === 1 ? 'has' : 'have'} it wrong`, vague && `${vague} ${vague === 1 ? "hasn't" : "haven't"} shown they know`].filter(Boolean).join(' and ')}.`
    : replies ? 'Everyone who replied has it right. The agent is waiting for the rest.'
    : 'The message is out. Waiting for the first reply.';
  return (
    <div className="story">
      <p key={text} className="story-now" role="status">
        {text}
      </p>
      <ol className="story-steps">
        {steps.map((s, i) => (
          <li key={s.name} data-on={i <= at || undefined} aria-current={i === at ? 'step' : undefined}>
            <span>{i < at || (i === at && done) ? <Icon name="check" size={14} /> : null}</span>
            {s.name}
          </li>
        ))}
      </ol>
    </div>
  );
}
