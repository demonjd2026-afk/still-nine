import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { RoomView } from '../../shared/view.ts';
import { reducedMotion } from '../hooks.ts';
import { loadReplay, type Replay } from '../replay.ts';
import { demoClock } from '../sky.ts';
import { Facade } from './Facade.tsx';
import { Icon } from './Icon.tsx';
import { storyText } from './Story.tsx';

const SPEEDS = [1, 2, 4] as const;
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export interface Playback {
  replay: Replay | null;
  failed: string | null;
  at: number;
  playing: boolean;
  speed: number;
  view: RoomView | null;
  seek: (ms: number) => void;
  toggle: () => void;
  setSpeed: (n: number) => void;
}

/** The recording's clock. It stops at the end, when asked, and whenever nobody can see it. */
export function usePlayback(box: React.RefObject<HTMLElement | null>): Playback {
  const [replay, setReplay] = useState<Replay | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [speed, setSpeed] = useState(2);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold: 0.25 });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, [box]);
  useEffect(() => {
    if (!seen || replay || failed) return;
    loadReplay().then(setReplay, (e: unknown) => setFailed(e instanceof Error ? e.message : 'The replay did not load.'));
  }, [seen, replay, failed]);
  const length = replay?.length ?? 0;
  const run = playing && seen && length > 0;
  useEffect(() => {
    if (!run) return;
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      const step = document.visibilityState === 'visible' ? (now - last) * speed : 0;
      last = now;
      setAt((x) => Math.min(length, x + step));
    }, 100);
    return () => clearInterval(t);
  }, [run, speed, length]);
  useEffect(() => {
    if (length && at >= length) setPlaying(false);
  }, [at, length]);
  const seek = useCallback((ms: number) => setAt(ms), []);
  const toggle = useCallback(() => {
    if (length && at >= length) {
      setAt(0);
      setPlaying(true);
    } else setPlaying((p) => !p);
  }, [at, length]);
  return { replay, failed, at, playing, speed, view: replay?.viewAt(at) ?? null, seek, toggle, setSpeed };
}

/** The building, played back like a film: captions, chapters and a timeline. */
export function Player({ play, box, picked, onPick, children, hidden }: { hidden?: boolean; play: Playback; box: React.RefObject<HTMLDivElement | null>; picked: string | null; onPick: (id: string) => void; children?: ReactNode }) {
  const { replay, view, at } = play;
  const length = replay?.length ?? 1;
  const progress = view?.phase === 'done' ? 1 : view?.deadlineAt && replay ? at / (view.deadlineAt - replay.startedAt) : 0;
  const full = () => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen())?.catch(() => {});
  const chapter = replay?.chapters.findLast((c) => c.at <= at);
  return (
    <div className="player" ref={box} hidden={hidden}>
      <div className="player-screen">
        {view ? (
          <Facade view={view} progress={progress} picked={picked} onPick={onPick} now={replay!.startedAt + at} pace={play.speed} />
        ) : (
          <div className="scene scene-loading">
            <p>{play.failed ?? 'Loading the recording'}</p>
          </div>
        )}
        {view && (
          <div className="player-top">
            <span className="player-tag">Recorded {replay!.recordedOn}</span>
            <strong>{demoClock(progress)}</strong>
          </div>
        )}
        {view && (
          <p className="player-caption">
            <span key={storyText(view)}>{storyText(view)}</span>
          </p>
        )}
        {view && !play.playing && (
          <button type="button" className="player-big" onClick={play.toggle} aria-label={at >= length ? 'Play it again' : 'Play'}>
            <Icon name="play" size={40} />
          </button>
        )}
      </div>
      <div className="player-bar">
        <button type="button" className="player-play" onClick={play.toggle} disabled={!replay} aria-label={play.playing ? 'Pause' : at >= length ? 'Play it again' : 'Play'}>
          <Icon name={play.playing ? 'pause' : 'play'} size={22} />
        </button>
        <div className="player-line" style={{ '--at': at / length } as CSSProperties}>
          <input type="range" min={0} max={Math.round(length)} step={500} value={Math.round(at)} disabled={!replay} aria-label="Timeline" aria-valuetext={`${clock(at)} of ${clock(length)}${chapter ? `, ${chapter.name}` : ''}`} onChange={(e) => play.seek(Number(e.target.value))} />
          {replay?.chapters.map((c) => <i key={c.at + c.name} style={{ left: `${(c.at / length) * 100}%` }} aria-hidden="true" />)}
        </div>
        <span className="player-time">
          {clock(at)} / {clock(replay ? length : 0)}
        </span>
        <div className="player-speed" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" aria-pressed={play.speed === s} onClick={() => play.setSpeed(s)}>
              {s}×
            </button>
          ))}
        </div>
        <button type="button" className="icon-button" onClick={full} aria-label="Full screen">
          <Icon name="expand" />
        </button>
      </div>
      {children}
    </div>
  );
}

export function Chapters({ play }: { play: Playback }) {
  const list = play.replay?.chapters ?? [];
  const now = list.findLast((c) => c.at <= play.at);
  return (
    <ol className="chapters">
      {list.map((c) => (
        <li key={c.at + c.name}>
          <button type="button" aria-current={c === now || undefined} data-past={c.at <= play.at || undefined} onClick={() => play.seek(c.at + 50)}>
            <span>{c.name}</span>
            <time>{clock(c.at)}</time>
          </button>
        </li>
      ))}
    </ol>
  );
}
