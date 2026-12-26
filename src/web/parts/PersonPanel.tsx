import { useEffect, useRef, type ReactNode } from 'react';
import type { MessageView, PersonView, RoomView } from '../../shared/view.ts';
import { STATUS } from '../words.ts';
import { Icon } from './Icon.tsx';

const TOOL = { announce: 'Announcement', ask: 'Asked an open question', correct: 'Corrected', resend: 'Wrote again', trace: 'Asked for the source', call: '' } as const;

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

function Bubble({ m, p }: { m: MessageView; p: PersonView }) {
  const quotes = p.facts.flatMap((f) => (f.quote ? [{ quote: f.quote, verdict: f.verdict }] : []));
  const note = [
    m.from === 'agent' && m.tool ? TOOL[m.tool] : '',
    m.ownWords ? "in the agent's own words" : '',
    m.readBy === 'rules' ? 'read by rules, not the model' : '',
    m.via === 'telegram' ? 'sent on Telegram' : m.via === 'failed' ? 'Telegram refused it' : '',
  ].filter(Boolean).join(', ');
  return (
    <li className="bubble" data-from={m.from}>
      <p>{m.from === 'person' ? <Quoted text={m.text} quotes={quotes} /> : m.text}</p>
      {note && <small>{note}</small>}
      {m.dropped?.map((d, i) => <small key={i} className="dropped">Threw out a claim: {d}</small>)}
    </li>
  );
}

export function PersonPanel({ view, p, link, onClose, onReached }: { view: RoomView; p: PersonView; link: ReactNode; onClose: () => void; onReached: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), [p.id]);
  return (
    <section className="panel" aria-labelledby="person-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="panel-head">
        <div>
          <h2 id="person-title">{p.name}</h2>
          <p className="quiet">
            {p.role || 'On the list'}
            {p.stake === 3 ? ', many people depend on them' : p.stake === 2 ? ', others depend on them' : ''}
          </p>
        </div>
        <button ref={close} type="button" className="icon-button" onClick={onClose} aria-label="Back to the agent">
          <Icon name="close" />
        </button>
      </div>
      <div className="verdict" data-status={p.status}>
        <strong>{p.reached ? 'You called them' : STATUS[p.status].name}</strong>
        <p>{p.because}</p>
        <dl>
          {p.facts.map((f) => (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd data-verdict={f.verdict}>{f.value ?? 'not stated'}</dd>
              <dd className="quiet">{view.facts.find((x) => x.key === f.key)?.newValue} is right</dd>
            </div>
          ))}
        </dl>
        {p.heardFrom && <p>They heard it from {p.heardFrom}.</p>}
        {p.status === 'handed' && !p.reached && (
          <button type="button" className="button" onClick={onReached}>
            <Icon name="check" /> I called them
          </button>
        )}
      </div>
      {link}
      <ol className="thread">
        {p.thread.map((m) => (
          <Bubble key={m.id} m={m} p={p} />
        ))}
        {!p.thread.length && <li className="empty">Nothing has been sent yet.</li>}
      </ol>
      {p.simulated && <p className="fine">{p.name} is invented, and so are these replies. How they are read and answered is not.</p>}
    </section>
  );
}
