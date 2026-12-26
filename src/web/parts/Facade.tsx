import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { PersonView, RoomView } from '../../shared/view.ts';
import { firstName, onTheGlass, STATUS } from '../words.ts';
import { skyAt } from '../sky.ts';
import { Icon } from './Icon.tsx';

const FIGURES = [
  'M30 78c0-15 8-22 20-22s20 7 20 22v22H30zM50 26a13 13 0 1 1 0 27 13 13 0 0 1 0-27Z',
  'M27 80c2-14 10-21 23-21s21 7 23 21v20H27zM50 28a13 13 0 0 1 13 14c0 10-4 20-13 20s-13-10-13-20a13 13 0 0 1 13-14Z',
  'M24 82c4-14 13-20 26-20s22 6 26 20v18H24zM36 40c0-10 6-16 14-16s14 6 14 16v6c4 8 3 16 3 16H33s-1-8 3-16z',
];

function Window({ p, index, picked, onPick }: { p: PersonView; index: number; picked: boolean; onPick: (id: string) => void }) {
  const text = onTheGlass(p);
  const label = `${p.name}, ${p.role}. ${STATUS[p.status].name}${text && text !== '?' ? `: ${text}` : ''}.`;
  return (
    <button
      type="button"
      id={`w-${p.id}`}
      className={`win ${picked ? 'win-picked' : ''} ${p.simulated ? '' : 'win-real'}`}
      data-status={p.status}
      data-knock={p.waiting && p.tries > 0 ? '' : undefined}
      style={{ '--n': index } as CSSProperties}
      aria-label={label}
      aria-pressed={picked}
      onClick={() => onPick(p.id)}
    >
      <span className="win-frame">
        <span className="win-light" />
        <svg className="win-figure" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <path d={FIGURES[index % FIGURES.length]} />
        </svg>
        <span className="win-fog" />
        <span className={`win-text ${text.length > 5 ? 'win-text-long' : ''}`}>{text}</span>
        <span className="win-bars" />
        <span className="win-shutter win-shutter-left" />
        <span className="win-shutter win-shutter-right" />
        {p.status === 'handed' && (
          <span className="win-phone">
            <Icon name={p.reached ? 'check' : 'phone'} size={18} />
          </span>
        )}
      </span>
      <span className="win-name">{firstName(p.name)}</span>
    </button>
  );
}

interface Wire {
  d: string;
  key: string;
}

/** Lines from everyone holding an unannounced value to the person it came from. */
function Wires({ view, wall }: { view: RoomView; wall: React.RefObject<HTMLDivElement | null> }) {
  const [wires, setWires] = useState<Wire[]>([]);
  const signature = JSON.stringify(view.strays);
  useLayoutEffect(() => {
    const draw = () => {
      const box = wall.current?.getBoundingClientRect();
      if (!box) return;
      const at = (id: string) => {
        const r = wall.current!.querySelector(`#w-${id} .win-frame`)?.getBoundingClientRect();
        return r && { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height * 0.2 };
      };
      setWires(
        view.strays.flatMap((s) => {
          const to = s.source && at(s.source);
          if (!to) return [];
          return s.holders.filter((h) => h !== s.source).flatMap((h) => {
            const from = at(h);
            if (!from) return [];
            const sag = 26 + Math.hypot(to.x - from.x, to.y - from.y) * 0.18;
            return [{ key: `${s.value}-${h}`, d: `M${from.x} ${from.y} Q${(from.x + to.x) / 2} ${(from.y + to.y) / 2 + sag} ${to.x} ${to.y}` }];
          });
        }),
      );
    };
    draw();
    const watch = new ResizeObserver(draw);
    if (wall.current) watch.observe(wall.current);
    return () => watch.disconnect();
    // `signature` stands in for the strays, which are new objects on every update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, wall]);
  return (
    <svg className="wires" aria-hidden="true">
      {wires.map((w) => (
        <g key={w.key}>
          <path className="wire" d={w.d} pathLength={1} />
          <circle className="wire-pulse" r="4">
            <animateMotion dur="1.6s" repeatCount="indefinite" path={w.d} />
          </circle>
        </g>
      ))}
    </svg>
  );
}

/** The building. Every window is a person, and what is written on the glass is what they believe. */
export function Facade({ view, progress, picked, onPick }: { view: RoomView; progress: number; picked: string | null; onPick: (id: string) => void }) {
  const wall = useRef<HTMLDivElement>(null);
  const sky = skyAt(progress);
  const n = view.people.length;
  const columns = n <= 4 ? n : n <= 9 ? 3 : n <= 16 ? 4 : n <= 25 ? 5 : 6;
  const place = view.facts.find((f) => f.kind === 'text');
  return (
    <div className="scene" style={{ background: sky.background, '--wall': sky.wall, '--stars': sky.stars, '--columns': columns, '--rows': Math.ceil(n / columns) } as CSSProperties}>
      <div className="stars" />
      <div className="building">
        <div className="cornice">
          <span>{view.mode === 'demo' ? 'Hostel 4' : view.title}</span>
        </div>
        <div className="wall" ref={wall}>
          {view.people.map((p, i) => (
            <Window key={p.id} p={p} index={i} picked={picked === p.id} onPick={onPick} />
          ))}
          <Wires view={view} wall={wall} />
        </div>
        <div className="plinth" />
      </div>
      <span className="sr-only">{place ? `${place.label}: ${place.newValue}` : ''}</span>
    </div>
  );
}
