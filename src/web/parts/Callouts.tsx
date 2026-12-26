import { useLayoutEffect, useState, type CSSProperties } from 'react';
import type { RoomView } from '../../shared/view.ts';
import { firstName } from '../words.ts';

const HOLD = 3400;
const GAP = 650;

/** What was just said or done, spoken from the window it belongs to. */
export function Callouts({ view, now, pace, wall }: { view: RoomView; now: number; pace: number; wall: React.RefObject<HTMLDivElement | null> }) {
  // Many things can share one moment. They are shown one after another so each can be read.
  let next = 0;
  const shown = view.events
    .filter((e) => (e.kind === 'read' || e.kind === 'act') && e.person)
    .map((e) => {
      next = Math.max(e.at, next + GAP * pace);
      return { e, at: next };
    })
    .filter((x) => now >= x.at && now < x.at + HOLD * pace)
    .slice(-3);
  const ids = shown.map((x) => x.e.person).join();
  const [spots, setSpots] = useState<Record<string, { x: number; y: number }>>({});
  useLayoutEffect(() => {
    // Drawn over the scene and not inside the building, whose light dims at night.
    const w = wall.current?.closest<HTMLElement>('.scene');
    if (!w || !ids) return;
    const out: typeof spots = {};
    for (const id of ids.split(',')) {
      const f: HTMLElement | null = w.querySelector<HTMLElement>(`#w-${id} .win-frame`);
      if (!f) continue;
      let x = f.offsetWidth / 2;
      let y = 0;
      for (let el: HTMLElement | null = f; el && el !== w; el = el.offsetParent as HTMLElement | null) {
        x += el.offsetLeft;
        y += el.offsetTop;
      }
      out[id] = { x: x / w.offsetWidth, y };
    }
    setSpots(out);
  }, [ids, wall]);
  return (
    <div className="callouts" aria-hidden="true">
      {shown.map(({ e }) => {
        const spot = spots[e.person!];
        const p = view.people.find((x) => x.id === e.person);
        if (!spot || !p) return null;
        const agent = e.kind === 'act';
        return (
          <div key={e.id} className="callout" data-from={agent ? 'agent' : 'person'} data-status={p.status} style={{ '--x': spot.x, top: spot.y } as CSSProperties}>
            <b>{agent ? 'Still Nine' : firstName(p.name)}</b>
            <span>{agent ? e.text : e.detail}</span>
          </div>
        );
      })}
    </div>
  );
}
