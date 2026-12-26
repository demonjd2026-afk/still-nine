import { useEffect, useRef, type ReactNode } from 'react';
import type { MessageView, PersonView, RoomView } from '../../shared/view.ts';
import { firstName, onTheGlass, STATUS } from '../words.ts';
import { Conversation, type ChatItem } from './Chat.tsx';
import { Icon, Mark } from './Icon.tsx';

const TOOL = { announce: 'Announcement', ask: 'Open question', correct: 'Correction', resend: 'Second try', trace: 'Looking for the source', call: '' } as const;

/** Marks the exact words that decided someone's status. */
function Quoted({ text, quotes }: { text: string; quotes: { quote: string; verdict: string }[] }) {
  const hits = quotes
    .map((q) => ({ ...q, at: text.toLowerCase().indexOf(q.quote.toLowerCase()) }))
    .filter((q) => q.at >= 0)
    .sort((a, b) => a.at - b.at);
  const out: ReactNode[] = [];
  let i = 0;
  for (const h of hits) {
    if (h.at < i) continue;
    out.push(text.slice(i, h.at), <mark key={h.at} data-verdict={h.verdict}>{text.slice(h.at, h.at + h.quote.length)}</mark>);
    i = h.at + h.quote.length;
  }
  return <>{[...out, text.slice(i)]}</>;
}

function toItem(m: MessageView, p: PersonView, when: (at: number) => string): ChatItem {
  const quotes = p.facts.flatMap((f) => (f.quote ? [{ quote: f.quote, verdict: f.verdict }] : []));
  const note = [
    m.ownWords ? "In the agent's own words" : '',
    m.readBy === 'rules' ? 'Read by rules, not the model' : '',
    m.via === 'telegram' ? 'Sent on Telegram' : m.via === 'failed' ? 'Telegram refused it' : '',
  ].filter(Boolean).join('. ');
  return {
    id: m.id,
    from: m.from,
    body: m.from === 'person' ? <Quoted text={m.text} quotes={quotes} /> : m.text,
    label: m.from === 'agent' && m.tool ? TOOL[m.tool] : undefined,
    when: when(m.at),
    notes: (note || m.dropped?.length) ? (
      <>
        {note && <small>{note}</small>}
        {m.dropped?.map((d, i) => <small key={i} className="dropped">Threw out a claim: {d}</small>)}
      </>
    ) : undefined,
  };
}

const HOLDS = { new: 'Correct', old: 'Old plan', other: 'Never announced', unknown: 'Not proven' } as const;

export function PersonPanel({ view, p, when, asThem, foot, onClose, onStep, onReached }: { view: RoomView; p: PersonView; when: (at: number) => string; asThem: boolean; foot: ReactNode; onClose: () => void; onStep: (by: 1 | -1) => void; onReached?: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const glass = onTheGlass(p).slice(0, 7);
  return (
    <section className="panel" aria-labelledby="person-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header className="panel-head" data-status={p.status}>
        <span className="mini">{glass}</span>
        <div>
          <h2 id="person-title">{p.name}</h2>
          <p>
            {p.role || 'On the list'}
            {p.stake === 3 ? ', many depend on them' : p.stake === 2 ? ', others depend on them' : ''}
          </p>
        </div>
        <div className="panel-tools">
          <button type="button" className="icon-button" onClick={() => onStep(-1)} aria-label="Previous person">
            <Icon name="back" />
          </button>
          <button type="button" className="icon-button" onClick={() => onStep(1)} aria-label="Next person">
            <Icon name="next" />
          </button>
          <button ref={close} type="button" className="icon-button" onClick={onClose} aria-label="Close this conversation">
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div className="verdict" data-status={p.status}>
        <strong>{p.reached ? 'You called them' : STATUS[p.status].name}</strong>
        {p.because !== `${STATUS[p.status].name}.` && <p>{p.because}</p>}
        <dl className="beliefs">
          {p.facts.map((f) => {
            const right = view.facts.find((x) => x.key === f.key)?.newValue;
            return (
              <div key={f.key} data-verdict={f.verdict}>
                <dt>{f.label}</dt>
                <dd>{f.value ?? '?'}</dd>
                <dd>{f.verdict === 'new' ? HOLDS.new : `${HOLDS[f.verdict]}. Should be ${right}`}</dd>
              </div>
            );
          })}
        </dl>
        {p.heardFrom && <p>They heard it from {p.heardFrom}.</p>}
        {p.status === 'handed' && !p.reached && onReached && (
          <button type="button" className="button" onClick={onReached}>
            <Icon name="check" /> I called them
          </button>
        )}
      </div>

      <Conversation
        key={p.id}
        items={p.thread.map((m) => toItem(m, p, when))}
        me={asThem ? 'person' : 'agent'}
        name={p.name}
        faces={{ agent: <Mark size={30} />, person: <span className="mini mini-small" data-status={p.status}>{firstName(p.name).replace(/^\w+\.? (?=\w)/, '')[0]}</span> }}
        waiting={view.phase === 'running' && p.waiting ? (asThem ? 'Your turn to reply' : `Waiting for ${firstName(p.name)} to reply`) : undefined}
        empty={view.phase === 'draft' ? 'Nothing is sent until you approve the announcement.' : 'Nothing has been sent yet.'}
      />

      <footer className="panel-foot">
        {foot}
        {p.simulated && <p className="fine">{firstName(p.name)} and these replies are invented. How they are read and answered is not.</p>}
      </footer>
    </section>
  );
}
