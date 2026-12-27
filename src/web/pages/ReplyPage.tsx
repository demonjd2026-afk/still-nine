import { useCallback, useEffect, useState } from 'react';
import type { RecipientView } from '../../shared/view.ts';
import { api, fromHash, Gone, telegramHref } from '../api.ts';
import { Composer, Conversation } from '../parts/Chat.tsx';
import { Mark } from '../parts/Icon.tsx';

/** What a recipient sees: one conversation, one box, no account. */
export function ReplyPage() {
  const hash = fromHash();
  const [room, token] = hash ?? ['', ''];
  const [view, setView] = useState<RecipientView | null>(null);
  const [problem, setProblem] = useState<string | null>(hash ? null : 'This link is incomplete. Open it again from the message you were sent.');
  const [gone, setGone] = useState(false);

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

  const open = view?.phase === 'running' && view.repliesLeft > 0;
  const last = view?.thread.at(-1);

  return (
    <main className="reply">
      <header className="reply-about">
        <Mark size={44} />
        <h1>{view?.title ?? 'Still Nine'}</h1>
        {view && <p>Hello {view.name}. Something about this changed. Say what you now have planned, in your own words, so nobody turns up at the wrong time or place.</p>}
        <p className="fine">An AI agent reads what you write to check that you have the right plan. The organiser can see it too. It is deleted a day after this is finished.</p>
      </header>
      <section className="reply-window" aria-label="Messages">
        {problem && !view && <p className="notice">{problem}</p>}
        {view && (
          <Conversation
            me="person"
            name="Still Nine"
            faces={{ agent: <Mark size={30} />, person: <span className="mini mini-small" data-status={view.current ? 'current' : 'waiting'}>{view.name[0]}</span> }}
            items={view.thread.map((m, i) => ({ id: String(i), from: m.from, body: m.text, when: new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }))}
            waiting={!view.current && open && last?.from === 'person' ? 'Sent' : undefined}
            empty="Nothing yet. The message appears here when the organiser sends it."
          />
        )}
        {view && (
          <footer className="panel-foot">
            {view.current && <p className="reply-done">You have the new plan. Nothing more to do.</p>}
            {open && (
              <Composer
                label="Reply in your own words"
                onSend={async (text) => {
                  await api.reply(room, token, text);
                  await load();
                }}
              />
            )}
            {open && view.telegramBot && !view.telegram && (
              <a className="button button-quiet" href={telegramHref(view.telegramBot, room, token)}>
                Continue in Telegram
              </a>
            )}
            {view.phase === 'done' && <p className="quiet">This is finished, so replies are closed.</p>}
          </footer>
        )}
      </section>
    </main>
  );
}
