import * as Tabs from '@radix-ui/react-tabs';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { announcement } from '../../core/messages.ts';
import { DEMO_PLAN } from '../../demo/cast.ts';
import { useDemo, type DemoKind } from '../demo.ts';
import { AgentPanel } from '../parts/AgentPanel.tsx';
import { Header } from '../parts/Frame.tsx';
import { Icon } from '../parts/Icon.tsx';
import { PersonPanel } from '../parts/PersonPanel.tsx';
import { Chapters, Player, usePlayback } from '../parts/Player.tsx';
import { Section } from '../parts/Section.tsx';
import { Link } from '../router.tsx';
import { demoClock } from '../sky.ts';

const KINDS = [
  { kind: 'join', icon: 'chat', name: 'Join in and try to fool it', text: 'You become person 31. Lie to it, dodge it, or give it orders.' },
  { kind: 'watch', icon: 'eye', name: 'Watch a new run', text: 'The same thirty people, decided afresh by the agent.' },
] as const;

function Launch() {
  const demo = useDemo();
  const [kind, setKind] = useState<DemoKind>('join');
  return (
    <section className="launch" aria-label="Run it live">
      <p className="quiet">The people and their replies are invented. Reading, deciding and following up happen live, with the real agent.</p>
      <fieldset className="kinds">
        <legend className="sr-only">How do you want to run it?</legend>
        {KINDS.map((k) => (
          <label key={k.kind}>
            <input type="radio" name="kind" value={k.kind} checked={kind === k.kind} onChange={() => setKind(k.kind)} />
            <Icon name={k.icon} size={24} />
            <span>
              <b>{k.name}</b>
              <small>{k.text}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="launch-message">
        <h3>The message you approve</h3>
        <p className="bubble" data-from="agent">
          {announcement(DEMO_PLAN)}
        </p>
      </div>
      <button type="button" className="button button-big" onClick={() => demo.go(kind)} disabled={demo.busy}>
        <Icon name="send" /> {demo.busy ? 'Opening the building' : 'Approve and start'}
      </button>
      {demo.error && (
        <p className="error" role="alert">
          {demo.error}
        </p>
      )}
      <p className="fine">
        Four minutes at most, and no account. You can also <Link href="/new">use your own change</Link>.
      </p>
    </section>
  );
}

/** The id from the video's YouTube address, and the second each part starts. Until it is set, the page has no video tab. */
const VIDEO: string | null = 'QQzaECcL1F4';
const PARTS = [
  { at: 0, name: 'The problem' },
  { at: 29, name: 'Run it live' },
  { at: 52, name: 'Try to fool it' },
  { at: 75, name: 'Trace the rumour' },
  { at: 98, name: 'Use your own change' },
  { at: 114, name: 'Why it holds' },
] as const;

const TABS = [
  ...(VIDEO ? [{ id: 'video', name: 'Video', icon: 'film' } as const] : []),
  { id: 'replay', name: 'Replay', icon: 'play' } as const,
  { id: 'live', name: 'Run it live', icon: 'send' } as const,
];

const YOUTUBE = 'https://www.youtube-nocookie.com';

/** Where the video should start, and how to move it once it is playing. */
interface Film {
  from: number | null;
  /** The second the video is at now, as YouTube reports it. */
  at: number | null;
  start: (at: number) => void;
  setAt: (at: number) => void;
  frame: React.RefObject<HTMLIFrameElement | null>;
}

/** YouTube's player reports its time by message, so the page needs none of YouTube's own script. */
function useFilm(): Film {
  const frame = useRef<HTMLIFrameElement>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const start = (to: number) => {
    const player = frame.current?.contentWindow;
    if (player && at !== null) {
      for (const [func, args] of [['seekTo', [to, true]], ['playVideo', []]] as const) player.postMessage(JSON.stringify({ event: 'command', func, args }), YOUTUBE);
    } else setFrom(to);
    if (at !== null) setAt(to);
  };
  return { from, at, start, setAt, frame };
}

/** YouTube is only contacted once someone presses play. It refuses to play (error 153) unless it is told which site is asking. */
function Video({ film: { from, start, setAt, frame } }: { film: Film }) {
  useEffect(() => {
    if (from === null) return;
    // The player starts reporting only after it is asked, and it may not be ready the first time.
    const ask = setInterval(() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'demo', channel: 'widget' }), YOUTUBE), 400);
    const hear = (e: MessageEvent) => {
      if (e.origin !== YOUTUBE || e.source !== frame.current?.contentWindow || typeof e.data !== 'string') return;
      try {
        const time = (JSON.parse(e.data) as { info?: { currentTime?: unknown } }).info?.currentTime;
        if (typeof time !== 'number') return;
        clearInterval(ask);
        setAt(time);
      } catch {
        // Not a message for this page.
      }
    };
    addEventListener('message', hear);
    return () => {
      clearInterval(ask);
      removeEventListener('message', hear);
    };
  }, [from, frame, setAt]);
  return (
    <div className="watch-screen">
      {from === null ? (
        <button type="button" className="watch-poster" onClick={() => start(0)} aria-label="Play the demo video">
          <img src="/demo-poster.jpg" alt="" width="1536" height="864" />
          <span className="watch-play">
            <Icon name="play" size={44} />
          </span>
        </button>
      ) : (
        <iframe ref={frame} key={from} src={`${YOUTUBE}/embed/${VIDEO}?autoplay=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}&start=${from}`} title="Still Nine demo video" referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen />
      )}
    </div>
  );
}

/** A recorded run to watch at once, and a live one a press away. */
export function DemoPage() {
  const box = useRef<HTMLDivElement>(null);
  const play = usePlayback(box);
  const [tab, setTab] = useState<string>(() => (location.hash === '#live' ? 'live' : VIDEO ? 'video' : 'replay'));
  const film = useFilm();
  const reached = film.at ?? film.from;
  const part = reached === null ? undefined : PARTS.findLast((p) => p.at <= reached);
  const [picked, setPicked] = useState<string | null>(null);
  const { view, replay } = play;
  const person = view?.people.find((p) => p.id === picked);
  const step = (by: number) => view && person && setPicked(view.people[(view.people.indexOf(person) + by + view.people.length) % view.people.length]!.id);
  return (
    <div className="room">
      <Header />
      <main className="room-main">
        <div className="stage stage-player">
          <h1 className="sr-only">Watch the demo</h1>
          {tab === 'video' && <Video film={film} />}
          <Player hidden={tab === 'video'} play={play} box={box} picked={picked} onPick={(id) => (setPicked((x) => (x === id ? null : id)), setTab('replay'))} />
        </div>
        <div className="side">
          {person && view && replay ? (
            <PersonPanel
              view={view}
              p={person}
              when={(at) => demoClock((at - replay.startedAt) / (view.deadlineAt! - replay.startedAt))}
              asThem={false}
              foot={null}
              onClose={() => setPicked(null)}
              onStep={step}
            />
          ) : (
            <Tabs.Root className="side-tabs" value={tab} onValueChange={setTab}>
              <Tabs.List className="side-list" style={{ gridTemplateColumns: `repeat(${TABS.length}, 1fr)` }} aria-label="Demo">
                {TABS.map((t) => (
                  <Tabs.Trigger key={t.id} value={t.id}>
                    {tab === t.id && <motion.span layoutId="demo-pill" className="tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                    <Icon name={t.icon} size={18} />
                    <span>{t.name}</span>
                    {t.id === 'live' && <i className="live-dot" aria-hidden="true" />}
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
              {VIDEO && (
                <Tabs.Content value="video" className="side-body" tabIndex={-1}>
                  <div className="parts">
                    <Section title="In this video" icon="layers">
                      <ol className="chapters">
                        {PARTS.map((p) => (
                          <li key={p.at}>
                            <button type="button" aria-current={p === part || undefined} data-past={(reached !== null && p.at <= reached) || undefined} onClick={() => film.start(p.at)}>
                              <span>{p.name}</span>
                              <time>{`${Math.floor(p.at / 60)}:${String(p.at % 60).padStart(2, '0')}`}</time>
                            </button>
                          </li>
                        ))}
                      </ol>
                    </Section>
                  </div>
                </Tabs.Content>
              )}
              <Tabs.Content value="replay" className="side-body" tabIndex={-1}>
                <div className="parts">
                  <Section title="Chapters" icon="layers">
                    <p className="quiet">A real run on this site, start to finish. Press any window to read that conversation.</p>
                    <Chapters play={play} />
                  </Section>
                </div>
                {view && <AgentPanel view={view} onPick={setPicked} />}
              </Tabs.Content>
              <Tabs.Content value="live" className="side-body" tabIndex={-1}>
                <Launch />
              </Tabs.Content>
            </Tabs.Root>
          )}
          {tab !== 'live' && !person && (
            <button type="button" className="button button-big side-cta" onClick={() => setTab('live')}>
              Now try to fool it yourself
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
