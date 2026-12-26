import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useAction } from '../hooks.ts';
import { Icon } from './Icon.tsx';

export interface ChatItem {
  id: string;
  from: 'agent' | 'person';
  body: ReactNode;
  /** Why the agent wrote this, shown above its message. */
  label?: string;
  when?: string;
  notes?: ReactNode;
}

/** One conversation. `me` is whoever is looking, and their messages sit on the right. */
export function Conversation({ items, me, name, faces, waiting, empty }: { items: ChatItem[]; me: ChatItem['from']; name: string; faces: Record<ChatItem['from'], ReactNode>; waiting?: string; empty: string }) {
  const box = useRef<HTMLOListElement>(null);
  const atEnd = useRef(true);
  const last = items.at(-1)?.id;
  // Follow new messages, unless the reader has scrolled up to look at something.
  useLayoutEffect(() => {
    if (box.current && atEnd.current) box.current.scrollTop = box.current.scrollHeight;
  }, [last, waiting]);
  return (
    <ol
      ref={box}
      className="chat"
      role="log"
      aria-label={`Conversation with ${name}`}
      tabIndex={0}
      onScroll={(e) => {
        const b = e.currentTarget;
        atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60;
      }}
    >
      {items.map((m, i) => (
        <li key={m.id} className="msg" data-side={m.from === me ? 'mine' : 'theirs'} data-more={items[i + 1]?.from === m.from || undefined}>
          <span className="msg-face">{faces[m.from]}</span>
          <div className="msg-body">
            {(m.label || m.when) && (
              <p className="msg-top">
                {m.label && <b>{m.label}</b>} {m.when && <time>{m.when}</time>}
              </p>
            )}
            <p className="bubble" data-from={m.from}>
              {m.body}
            </p>
            {m.notes}
          </div>
        </li>
      ))}
      {!items.length && <li className="chat-empty">{empty}</li>}
      {waiting && <li className="chat-wait">{waiting}</li>}
    </ol>
  );
}

/** The box under a conversation. Enter sends, Shift and Enter starts a new line. */
export function Composer({ label, onSend, tries }: { label: string; onSend: (text: string) => Promise<void>; tries?: string[] }) {
  const [text, setText] = useState('');
  const send = useAction(async (t: string) => {
    await onSend(t);
    setText('');
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send.go(text.trim());
  };
  return (
    <form className="composer" onSubmit={submit}>
      {tries && (
        <div className="tries" role="group" aria-label="Replies to try">
          {tries.map((t) => (
            <button key={t} type="button" onClick={() => send.go(t)} disabled={send.busy}>
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="composer-box">
        <textarea aria-label={label} placeholder={label} rows={1} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && submit(e)} />
        <button className="composer-send" disabled={send.busy || !text.trim()} aria-label="Send reply">
          <Icon name="send" />
        </button>
      </div>
      {send.error && (
        <p className="error" role="alert">
          {send.error}
        </p>
      )}
    </form>
  );
}
