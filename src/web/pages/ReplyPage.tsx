import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { RecipientView } from '../../shared/view.ts';
import { api, fromHash, Gone, telegramHref } from '../api.ts';
import { useAction } from '../hooks.ts';
import { Mark } from '../parts/Icon.tsx';

/** What a recipient sees: one conversation, one box, no account. */
export function ReplyPage() {
  const hash = fromHash();
  const [room, token] = hash ?? ['', ''];
  const [view, setView] = useState<RecipientView | null>(null);
  const [problem, setProblem] = useState<string | null>(hash ? null : 'This link is incomplete. Open it again from the message you were sent.');
  const [gone, setGone] = useState(false);
  const [text, setText] = useState('');

  const load = useCallback(async () => {
    try {
      setView(await api.recipient(room, token));
      setProblem(null);
    } catch (e) {
      if (e instanceof Gone) setGone(true);
      setProblem(e instanceof Error ? e.message : 'This link did not open.');
    }
  }, [room, token]);
  useEffect(() => {
    if (!room || gone) return;
    void load();
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 2500);
    return () => clearInterval(t);
  }, [load, room, gone]);

  const send = useAction(async () => {
    await api.reply(room, token, text.trim());
    setText('');
    await load();
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send.go();
  };
  const last = view?.thread.at(-1);
  const open = view?.phase === 'running' && view.repliesLeft > 0;

  return (
    <main className="reply">
      <header>
        <Mark /> <span>{view?.title ?? 'Still Nine'}</span>
      </header>
      {problem && !view && <p className="notice">{problem}</p>}
      <ol className="thread" aria-live="polite">
        {view?.thread.map((m, i) => (
          <li key={i} className="bubble" data-from={m.from === 'agent' ? 'person' : 'agent'}>
            <p>{m.text}</p>
          </li>
        ))}
        {view?.phase === 'draft' && <li className="empty">Nothing yet. The message will appear here when the organiser sends it.</li>}
      </ol>
      {view?.current && <p className="reply-done">You have the new plan. Nothing more to do.</p>}
      {view && !view.current && last?.from === 'person' && open && <p className="quiet">Sent.</p>}
      {open && (
        <form onSubmit={submit}>
          <label htmlFor="answer">Reply in your own words</label>
          <textarea id="answer" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && submit(e)} />
          <button className="button" disabled={send.busy || !text.trim()}>
            {send.busy ? 'Sending' : 'Send reply'}
          </button>
          {send.error && <p className="error">{send.error}</p>}
        </form>
      )}
      {open && view.telegramBot && !view.telegram && (
        <a className="button button-quiet" href={telegramHref(view.telegramBot, room, token)}>
          Continue in Telegram
        </a>
      )}
      {view?.phase === 'done' && <p className="quiet">This is finished, so replies are closed.</p>}
      <p className="fine">An AI agent reads what you write to check that you have the right plan. The organiser can see it too. It is deleted within a day.</p>
    </main>
  );
}
