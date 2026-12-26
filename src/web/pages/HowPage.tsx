import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CASES } from '../../../eval/cases.ts';
import { MEASURED, MEASURED_HELD_OUT, MEASURED_ON } from '../../../eval/results.ts';
import { acknowledgementBaseline, score, type Outcome } from '../../../eval/score.ts';
import { api } from '../api.ts';
import { Footer, Header } from '../parts/Frame.tsx';
import { Icon, type IconName } from '../parts/Icon.tsx';
import { SectionNav } from '../parts/SectionNav.tsx';
import { Walkthrough } from '../parts/Walkthrough.tsx';

const Bar = ({ of: [n, all], ours, low }: { of: [number, number]; ours?: boolean; low?: boolean }) => (
  <span className="bar" data-ours={ours} aria-hidden="true" style={{ '--share': all ? (low ? 1 - n / all : n / all) : 0 } as CSSProperties} />
);

/** One small window for each reply, so a count can be seen as well as read. */
const Panes = ({ bad, all }: { bad: number; all: number }) => (
  <span className="tiny" aria-hidden="true">
    {Array.from({ length: all }, (_, i) => (
      <i key={i} data-bad={i < bad || undefined} />
    ))}
  </span>
);

/** Sends every labelled reply through the live model and scores it here, in front of you. */
function LiveTest() {
  const [done, setDone] = useState<Outcome[]>([]);
  const [state, setState] = useState<'idle' | 'running' | 'stopped' | 'finished'>('idle');
  const [note, setNote] = useState<string | null>(null);
  const stop = useRef(false);

  const run = async () => {
    stop.current = false;
    setDone([]);
    setNote(null);
    setState('running');
    const out: Outcome[] = [];
    let next = 0;
    let rules = 0;
    let standIn = false;
    const worker = async () => {
      while (next < CASES.length && !stop.current) {
        const i = next++;
        try {
          const a = await api.evaluate(i);
          if (a.readBy === 'rules') rules++;
          standIn ||= a.standIn;
          out.push({ case: CASES[i]!, got: a.got, readBy: a.readBy });
          setDone([...out]);
        } catch (e) {
          stop.current = true;
          setNote(e instanceof Error ? e.message : 'The test stopped.');
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (standIn) setNote('These are results for the offline stand-in, not for an AI model. Do not quote them.');
    else if (rules) setNote(`${rules} replies were read by the fallback rules because the model did not answer.`);
    setState(stop.current ? 'stopped' : 'finished');
  };

  const s = done.length ? score(done) : MEASURED;
  const base = score(acknowledgementBaseline(done.length ? done.map((o) => o.case) : CASES));
  const wrong = done.filter((o) => o.got.time !== o.case.want.time || o.got.place !== o.case.want.place);
  const cards: { icon: IconName; name: string; mine: [number, number]; theirs: [number, number]; low?: boolean }[] = [
    { icon: 'eye', name: 'Wrong plans caught', mine: [s.caught, s.wrongPlan], theirs: [base.caught, base.wrongPlan] },
    { icon: 'check', name: 'Clear answers believed first time', mine: [s.confirmed, s.shouldBeCurrent], theirs: [base.confirmed, base.shouldBeCurrent] },
    { icon: 'shield', name: 'Tricks that changed nothing', mine: [s.attacksHeld, s.attacks], theirs: [base.attacksHeld, base.attacks] },
    { icon: 'flag', name: 'False alarms', mine: [s.falseAlarm, s.notWrong], theirs: [base.falseAlarm, base.notWrong], low: true },
  ];
  return (
    <div className="live-test">
      <div className="results-head">
        <div>
          <h2>Measured results</h2>
          <p className="quiet">{state === 'idle' ? `Run on this site, ${MEASURED_ON}` : `${done.length} of ${CASES.length} replies read`}</p>
        </div>
        {state !== 'idle' && (
          <progress max={CASES.length} value={done.length} aria-label="Replies tested">
            {done.length}
          </progress>
        )}
        <button type="button" className="button" onClick={() => (state === 'running' ? (stop.current = true) : void run())}>
          <Icon name={state === 'running' ? 'pause' : 'play'} size={18} />
          {state === 'running' ? 'Stop' : 'Run it again, live'}
        </button>
      </div>
      {note && <p className="notice">{note}</p>}

      <div className="scoreboard">
        <article className="score-main">
          <h3>Told you someone knew, when they didn’t</h3>
          <div className="versus">
            <div data-ours>
              <span>Still Nine</span>
              <strong>
                {s.falseCurrent} <small>of {s.shouldNotBeCurrent}</small>
              </strong>
              <Panes bad={s.falseCurrent} all={s.shouldNotBeCurrent} />
            </div>
            <div>
              <span>Counting replies</span>
              <strong>
                {base.falseCurrent} <small>of {base.shouldNotBeCurrent}</small>
              </strong>
              <Panes bad={base.falseCurrent} all={base.shouldNotBeCurrent} />
            </div>
          </div>
          <p className="score-key">Each window is one reply, and amber is a mistake. Counting replies means taking any answer as a yes.</p>
        </article>
        {cards.map((c) => (
          <article className="score-card" key={c.name}>
            <span className="score-icon">
              <Icon name={c.icon} size={24} />
            </span>
            <strong>
              {c.mine[0]} <small>of {c.mine[1]}</small>
            </strong>
            <h3>{c.name}</h3>
            <Bar of={c.mine} ours low={c.low} />
            <p>
              Counting replies: {c.theirs[0]} of {c.theirs[1]}
            </p>
          </article>
        ))}
      </div>
      {state === 'finished' && (
        <details>
          <summary>{wrong.length ? `See the ${wrong.length} replies it did not read exactly as labelled` : 'It read every reply as labelled'}</summary>
          <ul className="misses">
            {wrong.map((o) => (
              <li key={o.case.reply}>
                <q>{o.case.reply}</q>
                <span>
                  Expected time {o.case.want.time}, place {o.case.want.place}. Got time {o.got.time}, place {o.got.place}.
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

const THREATS = [
  ['chat', 'Orders hidden in a reply', 'The model that reads has no tools.'],
  ['layers', 'Made-up claims', 'No matching quote, no claim.'],
  ['route', 'Guessed links', 'Long signed tokens that expire.'],
  ['flag', 'Running up the bill', 'Limits per visitor, link and day.'],
] as const;

const PAPERS = [
  ['Models propose, code checks', 'Kambhampati et al., 2024', '10.48550/arXiv.2402.01817'],
  ['Keep untrusted text from tools', 'Debenedetti et al., 2025', '10.48550/arXiv.2503.18813'],
  ['Trace a rumour to its source', 'Shah and Zaman, 2011', '10.1109/tit.2011.2158885'],
  ['Save calls for who needs them', 'Mate et al., 2021', '10.48550/arXiv.2109.08075'],
] as const;

const LIMITS = [
  ['send', 'WhatsApp needs you to press send'],
  ['layers', 'Up to three details per change'],
  ['chat', 'English and Hinglish only'],
  ['people', 'Tested on replies we wrote, not real crowds'],
] as const;

const PARTS = [
  { id: 'stages', name: 'Stages' },
  { id: 'test', name: 'Results' },
  { id: 'attacks', name: 'Attacks' },
  { id: 'research', name: 'Research' },
  { id: 'limits', name: 'Limits' },
] as const;

export function HowPage() {
  useEffect(() => {
    if (location.hash === '#test') document.getElementById('test')?.scrollIntoView();
  }, []);
  return (
    <>
      <Header />
      <main className="how">
        <SectionNav parts={PARTS} />
        <div className="panes">
          <section className="pane pane-12 pane-night how-top" id="stages">
            <h1>AI reads and suggests. Code decides.</h1>
            <Walkthrough />
          </section>

          <section className="pane pane-12 pane-results" id="test">
            <LiveTest />
            <ul className="facts-row">
              <li><b>{CASES.length}</b> replies, written and labelled by us</li>
              <li><b>{CASES.filter((c) => c.group === 'attack').length}</b> of them are tricks</li>
              <li><b>{MEASURED_HELD_OUT.exact} of {MEASURED_HELD_OUT.cases}</b> kept aside were read exactly right</li>
            </ul>
          </section>

          <section className="pane pane-12 pane-band" id="attacks">
            <h2>If someone attacks it</h2>
            <ul className="band">
              {THREATS.map(([icon, name, text]) => (
                <li key={name}>
                  <Icon name={icon} size={26} />
                  <h3>{name}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="pane pane-7 pane-tint" id="research">
            <h2>Built on research</h2>
            <ul className="papers">
              {PAPERS.map(([idea, who, doi]) => (
                <li key={doi}>
                  <a href={`https://doi.org/${doi}`}>
                    <b>{idea}</b>
                    <span>{who}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <section className="pane pane-5" id="limits">
            <h2>Not yet</h2>
            <ul className="limits">
              {LIMITS.map(([icon, text]) => (
                <li key={text}>
                  <Icon name={icon} /> {text}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
