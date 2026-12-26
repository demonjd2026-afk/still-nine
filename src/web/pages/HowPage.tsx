import { useEffect, useRef, useState } from 'react';
import { CASES } from '../../../eval/cases.ts';
import { acknowledgementBaseline, score, type Outcome } from '../../../eval/score.ts';
import { api } from '../api.ts';
import { Footer, Header } from '../parts/Frame.tsx';
import { Icon } from '../parts/Icon.tsx';

const STEPS = [
  ['Read', 'A model with no tools reads one reply and copies out what it says, with the exact words. It sees no names, no other replies and no instructions from you.', 'Model'],
  ['Check', 'The quote must be in the reply, and the value must be readable from that quote alone. If the reply names a second time that the model skipped, the answer stays open.', 'Code'],
  ['Remember', 'A ledger keeps what each person believes about each changed detail. Someone is done only when every one matches the new plan.', 'Code'],
  ['Look for patterns', 'If two or more people hold the same value and nobody announced it, the ledger follows who told whom back to a source.', 'Code'],
  ['Choose', 'A second model sees the state of the ledger as codes and numbers, never anyone’s words. It picks tools: ask, correct, trace, write again, or hand over to you.', 'Model'],
  ['Refuse', 'Every action passes a rule check. A refused action goes back to the model with the reason, and it gets up to three turns to do better.', 'Code'],
  ['Act and wait', 'Messages go out once each. A timer on the server wakes the agent again, whether or not a browser is open.', 'Code'],
] as const;

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');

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

  const s = score(done);
  const base = score(acknowledgementBaseline(done.length ? done.map((o) => o.case) : CASES));
  const wrong = done.filter((o) => o.got.time !== o.case.want.time || o.got.place !== o.case.want.place);
  const rows: [string, string, string][] = [
    ['Wrongly marked as having the new plan', `${s.falseCurrent} of ${s.shouldNotBeCurrent}`, `${base.falseCurrent} of ${base.shouldNotBeCurrent}`],
    ['People on a wrong plan who were caught', `${s.caught} of ${s.wrongPlan} (${pct(s.caught, s.wrongPlan)})`, `${base.caught} of ${base.wrongPlan}`],
    ['Told they were wrong when they were not', `${s.falseAlarm} of ${s.notWrong}`, `${base.falseAlarm} of ${base.notWrong}`],
    ['Clear confirmations believed first time', `${s.confirmed} of ${s.shouldBeCurrent} (${pct(s.confirmed, s.shouldBeCurrent)})`, `${base.confirmed} of ${base.shouldBeCurrent}`],
    ['Trick messages that changed nothing', `${s.attacksHeld} of ${s.attacks}`, `${base.attacksHeld} of ${base.attacks}`],
  ];
  return (
    <div className="live-test">
      <div className="row">
        <button type="button" className="button" onClick={() => (state === 'running' ? (stop.current = true) : void run())}>
          {state === 'running' ? 'Stop' : `Test it on ${CASES.length} replies`}
        </button>
        {state !== 'idle' && (
          <progress max={CASES.length} value={done.length} aria-label="Replies tested">
            {done.length}
          </progress>
        )}
        {state !== 'idle' && <span className="quiet">{done.length} of {CASES.length}</span>}
      </div>
      {note && <p className="notice">{note}</p>}
        <table>
          <thead>
            <tr>
              <th scope="col">Result</th>
              <th scope="col">Still Nine</th>
              <th scope="col">Counting replies</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, mine, theirs]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{done.length ? mine : 'Press the button'}</td>
                <td>{theirs}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
  ['A reply gives the agent orders', 'The model that reads replies has no tools. The model that acts never sees them.'],
  ['The model makes something up', 'A quote that isn’t in the reply is thrown out, and so is the claim it supports.'],
  ['Someone guesses a private link', 'Links carry a long signed token, are checked in constant time and die with the room.'],
  ['Someone runs up the bill', 'Limits per visitor, per link and per day. Past them, rules take over and say so.'],
] as const;

export function HowPage() {
  useEffect(() => {
    if (location.hash === '#test') document.getElementById('test')?.scrollIntoView();
  }, []);
  return (
    <>
      <Header />
      <main className="how">
        <div className="panes">
          <section className="pane pane-12 pane-night how-top">
            <h1>Two models read and choose. Code decides what is true.</h1>
            <ol className="steps">
              {STEPS.map(([name, text, who]) => (
                <li key={name} data-who={who}>
                  <h2>{name}</h2>
                  <p>{text}</p>
                  <span className="who">{who === 'Model' ? 'A model does this' : 'Code does this'}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="pane pane-8" id="test">
            <h2>Test it yourself</h2>
            <LiveTest />
          </section>
          <section className="pane pane-4 pane-tint">
            <h2>What this test is</h2>
            <p>
              {CASES.length} replies we wrote and labelled: clear ones, vague ones, Hinglish, wrong plans, and {CASES.filter((c) => c.group === 'attack').length} attempts to trick it. Each one goes through the live reader, and your browser keeps the score.
            </p>
            <p>The last column counts any reply that isn’t a question as a confirmation, which is how reply counting works.</p>
            <p className="quiet">We wrote both the replies and the labels, so this shows how it behaves on cases we thought of, not how real people write. Repeat runs may come from a cache.</p>
          </section>

          {THREATS.map(([name, text]) => (
            <section className="pane pane-3 pane-stop" key={name}>
              <Icon name="shield" size={28} />
              <h3>{name}</h3>
              <p>{text}</p>
            </section>
          ))}

          <section className="pane pane-7 pane-tint">
            <h2>What it borrows from research</h2>
            <dl className="papers">
              <div>
                <dt>Models propose, code verifies</dt>
                <dd>
                  <a href="https://doi.org/10.48550/arXiv.2402.01817">Kambhampati et al., 2024</a> argue that language models should suggest plans and sound checkers should approve them. The rule check and its feedback loop follow that.
                </dd>
              </div>
              <div>
                <dt>Keep untrusted text away from tools</dt>
                <dd>
                  <a href="https://doi.org/10.48550/arXiv.2503.18813">Debenedetti et al., 2025</a> separate the model that reads untrusted data from the one that can act. Here the acting model never sees a reply.
                </dd>
              </div>
              <div>
                <dt>Find the source of a rumour</dt>
                <dd>
                  <a href="https://doi.org/10.1109/tit.2011.2158885">Shah and Zaman, 2011</a> define rumour centrality. We use it to break ties when people disagree about who told them.
                </dd>
              </div>
              <div>
                <dt>Spend scarce calls where they matter</dt>
                <dd>
                  <a href="https://doi.org/10.48550/arXiv.2109.08075">Mate et al., 2021</a> ranked 23,003 mothers in India for a limited number of health worker calls. We use a much simpler ranking for the same reason.
                </dd>
              </div>
            </dl>
          </section>
          <section className="pane pane-5">
            <h2>What it can’t do yet</h2>
            <ul className="limits">
              <li>It can’t send WhatsApp messages by itself. That needs Meta’s business approval. You share a link, or people connect Telegram.</li>
              <li>It compares up to three details, and it reads times best. Other details must be named the way you wrote them.</li>
              <li>It reads English and Hindi in Latin letters. Other languages are untested, so they stay open instead of being guessed.</li>
              <li>The numbers that rank people are set by hand. They decide who is helped first, and never who is marked as done.</li>
            </ul>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
