import type { RoomView } from '../../shared/view.ts';
import { plural } from '../words.ts';
import { Icon } from './Icon.tsx';

/** One plain line on what is happening now. */
export function storyText(view: RoomView): string {
  const name = (id: string) => view.people.find((p) => p.id === id)?.name.split(' ')[0] ?? 'someone';
  const replies = view.people.filter((p) => p.thread.some((m) => m.from === 'person')).length;
  const wrong = view.people.filter((p) => p.status === 'outdated').length;
  const vague = view.people.filter((p) => p.status === 'unclear').length;
  const have = view.people.filter((p) => p.status === 'current').length;
  const left = view.people.length - have;
  const traced = view.strays.find((s) => s.source);
  if (view.phase === 'draft') return 'Nothing is sent until you approve it.';
  if (view.phase === 'done') return left ? `${have} of ${view.people.length} have the new plan. ${plural(left, 'person', 'people')} for you to call.` : 'Everyone has the new plan.';
  if (traced) return `${plural(traced.holders.length, 'person', 'people')} share a time nobody announced. It leads back to ${name(traced.source!)}.`;
  if (view.strays.length) return 'Several people share something nobody announced. The agent is looking for the source.';
  if (wrong + vague > 0) {
    const bits = [wrong && `${wrong} ${wrong === 1 ? 'has' : 'have'} it wrong`, vague && `${vague} ${vague === 1 ? "hasn't" : "haven't"} shown they know`].filter(Boolean);
    return `${replies} have replied, but ${bits.join(' and ')}.`;
  }
  if (replies) return left ? `Everyone who replied has it right. ${left} still silent.` : 'Everyone has the new plan.';
  return view.mode === 'live' ? 'Now send each person their link. The agent takes over as they reply.' : 'The message is out. Waiting for the first reply.';
}

/** Where this run has got to, in one line and a few steps. Everything here is read from the run itself. */
export function Story({ view }: { view: RoomView }) {
  const replies = view.people.some((p) => p.thread.some((m) => m.from === 'person'));
  const traced = view.events.some((e) => e.kind === 'trace');
  const chased = view.events.some((e) => e.kind === 'act');
  const done = view.phase === 'done';
  const steps = [
    { name: 'Sent', on: view.phase !== 'draft' },
    { name: 'Replies read', on: replies },
    ...(view.mode === 'demo' ? [{ name: 'Rumour found', on: traced }] : []),
    { name: 'Following up', on: chased },
    { name: 'Finished', on: done },
  ];
  const at = steps.findLastIndex((s) => s.on);
  const text = storyText(view);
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
