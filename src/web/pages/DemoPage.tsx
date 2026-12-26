import { useEffect, useMemo, useState } from 'react';
import { announcement } from '../../core/messages.ts';
import { DEMO_PLAN } from '../../demo/cast.ts';
import { useDemo, type DemoKind } from '../demo.ts';
import { reducedMotion } from '../hooks.ts';
import { Facade } from '../parts/Facade.tsx';
import { Header } from '../parts/Frame.tsx';
import { Icon } from '../parts/Icon.tsx';
import { previewView, SCENES } from '../preview.ts';
import { Link } from '../router.tsx';
import { demoClock } from '../sky.ts';

const KINDS = [
  { kind: 'watch', icon: 'eye', name: 'Watch it work', text: 'Thirty invented people answer. The agent takes it from there.' },
  { kind: 'join', icon: 'chat', name: 'Join in and try to fool it', text: 'You become person 31. Lie to it, dodge it, or give it orders.' },
] as const;

/** Where every demo starts: a preview of the building, the message to approve, and one button. */
export function DemoPage() {
  const demo = useDemo();
  const [kind, setKind] = useState<DemoKind>('watch');
  const [scene, setScene] = useState(() => (reducedMotion() ? 2 : 0));
  useEffect(() => {
    if (reducedMotion()) return;
    const t = setInterval(() => setScene((s) => (s + 1) % SCENES.length), 3800);
    return () => clearInterval(t);
  }, []);
  const view = useMemo(() => previewView(scene), [scene]);
  const now = SCENES[scene]!;
  return (
    <div className="room">
      <Header />
      <main className="room-main">
        <div className="stage">
          <div className="stage-top">
            <div>
              <h1>{DEMO_PLAN.title}</h1>
              <p className="change">
                {DEMO_PLAN.facts.map((f) => (
                  <span key={f.key}>
                    <s>{f.oldValue}</s> <b>{f.newValue}</b>
                  </span>
                ))}
              </p>
            </div>
            <div className="clock">
              <strong>{demoClock(now.clock)}</strong>
              <span>Preview</span>
            </div>
          </div>
          <div className="stage-hold" inert>
            <Facade view={view} progress={now.clock} picked={null} onPick={() => {}} />
          </div>
          <div className="story">
            <p key={scene} className="story-now">
              {now.text}
            </p>
            <div className="story-dots" role="group" aria-label="Preview scenes">
              {SCENES.map((s, i) => (
                <button key={s.text} type="button" aria-label={s.text} aria-pressed={i === scene} onClick={() => setScene(i)} />
              ))}
            </div>
          </div>
        </div>
        <div className="side">
          <section className="launch" aria-labelledby="launch-title">
            <h2 id="launch-title">Live demo</h2>
            <p className="quiet">The people and their first answers are invented. Reading, deciding and following up happen live.</p>
            <fieldset className="kinds">
              <legend className="sr-only">How do you want to see it?</legend>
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
              Four minutes at most, and no account. You can also <Link href="/how#test">test it on 120 replies</Link> or <Link href="/new">use your own change</Link>.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
