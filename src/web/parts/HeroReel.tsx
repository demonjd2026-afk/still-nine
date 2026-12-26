import { useEffect, useState } from 'react';
import { reducedMotion } from '../hooks.ts';

const REEL = [
  { from: 'Ananya', reply: 'ok', tone: 'unclear', verdict: 'Not proven', act: 'Asks her what time she is coming' },
  { from: 'Diya', reply: 'ok see you at 9 👍', tone: 'outdated', verdict: 'Still on the old plan', act: 'Corrects her, then checks again' },
  { from: 'Meera', reply: 'Okay, 9:30 at Block C', tone: 'outdated', verdict: 'Nobody announced 9:30', act: 'Asks who told her, and finds Rohan' },
  { from: 'Suresh', reply: '', tone: 'handed', verdict: 'No answer after two tries', act: 'Puts him on your call list' },
  { from: 'Kavya', reply: 'half past eight, C block. Thank you!', tone: 'current', verdict: 'Has the new plan', act: 'Leaves her alone' },
] as const;

/** One reply at a time: what someone wrote, what it proves, and what the agent does about it. */
export function HeroReel({ onStep }: { onStep: (share: number) => void }) {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(reducedMotion);
  useEffect(() => onStep((i + 1) / REEL.length), [i, onStep]);
  useEffect(() => {
    if (held) return;
    const t = setInterval(() => setI((x) => (x + 1) % REEL.length), 3600);
    return () => clearInterval(t);
  }, [held]);
  const r = REEL[i]!;
  return (
    <div className="reel" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(reducedMotion())}>
      <div key={i} className="reel-card">
        <p className="reel-from">{r.reply ? `${r.from} replied` : r.from}</p>
        <p className={`reel-reply ${r.reply ? '' : 'reel-none'}`}>{r.reply || 'No reply'}</p>
        <div className="reel-verdict" data-status={r.tone}>
          <strong>{r.verdict}</strong>
          <span>{r.act}</span>
        </div>
      </div>
      <div className="reel-dots" role="group" aria-label="Choose an example">
        {REEL.map((x, k) => (
          <button
            key={x.from}
            type="button"
            data-status={x.tone}
            aria-label={`${x.from}: ${x.verdict}`}
            aria-pressed={k === i}
            onClick={() => {
              setHeld(true);
              setI(k);
            }}
          />
        ))}
      </div>
    </div>
  );
}
