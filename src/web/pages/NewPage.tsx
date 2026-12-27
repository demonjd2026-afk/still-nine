import { useState, type FormEvent } from 'react';
import { api, roomHref } from '../api.ts';
import { useAction } from '../hooks.ts';
import { go } from '../router.tsx';
import { Footer, Header } from '../parts/Frame.tsx';
import { Icon } from '../parts/Icon.tsx';
import { toFact } from '../../core/drafter.ts';
import { announcement } from '../../core/messages.ts';
import { firstName, plural } from '../words.ts';

interface Row {
  label: string;
  oldValue: string;
  newValue: string;
}

const EXAMPLE = "Tomorrow's physics practical has moved from 9:00 AM to 8:30 AM, and from Block A to Block C.";

const SAMPLE = { title: 'Physics practical', callBudget: 0, facts: [toFact('Time', '9:00 AM', '8:30 AM', 0), toFact('Place', 'Block A', 'Block C', 1)] };

const TODO = [
  ['Write the change', 'As you would tell people'],
  ['Check the details', 'Old and new, side by side'],
  ['Add the people', 'One name on each line'],
  ['Approve and share', 'Send each person their link'],
] as const;

/** One person per line: name, then an optional role. A star or two raises the stake. */
export function parsePeople(text: string) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const stars = (line.match(/\*/g) ?? []).length;
      const [name = '', ...role] = line.replace(/\*/g, '').split(',').map((s) => s.trim());
      return { name, role: role.join(', ').slice(0, 24), stake: Math.min(3, 1 + stars) as 1 | 2 | 3 };
    });
}

export function NewPage() {
  const [message, setMessage] = useState('');
  const [title, setTitle] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [people, setPeople] = useState('');
  const [calls, setCalls] = useState(3);
  const [minutes, setMinutes] = useState(120);
  const list = parsePeople(people);

  const read = useAction(async () => {
    try {
      const d = await api.draft(message);
      setTitle(d.title);
      setRows(d.facts.map(({ label, oldValue, newValue }) => ({ label, oldValue, newValue })));
    } catch (e) {
      if (!rows.length) setRows([{ label: 'Time', oldValue: '', newValue: '' }]);
      throw e;
    }
  });
  const create = useAction(async () => {
    go(roomHref(await api.create({ title, facts: rows, callBudget: calls, minutes, people: list }), 'run'));
  });
  const edit = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const complete = title.trim() !== '' && rows.length > 0 && rows.every((r) => r.label.trim() && r.oldValue.trim() && r.newValue.trim());
  const ready = complete && list.length > 0 && list.length <= 40;
  const at = !complete ? (rows.length ? 1 : 0) : ready ? 3 : 2;
  const example = () => {
    setMessage(EXAMPLE);
    setTitle('Physics practical');
    setRows([
      { label: 'Time', oldValue: '9:00 AM', newValue: '8:30 AM' },
      { label: 'Place', oldValue: 'Block A', newValue: 'Block C' },
    ]);
    setPeople('Ananya Rao, Student\nFarida Khan, Invigilator *\nSuresh Babu, Lab keys **');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) create.go();
  };

  return (
    <>
      <Header />
      <main className="page new">
        <div className="new-top">
          <h1>What changed?</h1>
          <button type="button" className="button button-quiet" onClick={example}>
            <Icon name="pen" size={18} /> Fill in an example
          </button>
        </div>
        <ol className="todo">
          {TODO.map(([name, text], i) => (
            <li key={name} data-on={i <= at || undefined} aria-current={i === at ? 'step' : undefined}>
              <span>{i < at ? <Icon name="check" size={18} /> : i + 1}</span>
              <div>
                <b>{name}</b>
                <small>{text}</small>
              </div>
            </li>
          ))}
        </ol>
        <div className="new-body">
        <form onSubmit={submit}>
          <section className="card">
            <header>
              <h2><label htmlFor="message">Your message</label></h2>
              <p>The agent pulls out what changed. You check it next.</p>
            </header>
            <div className="field">
            <textarea id="message" rows={3} maxLength={600} value={message} placeholder={EXAMPLE} onChange={(e) => setMessage(e.target.value)} />
            <div className="row">
              <button type="button" className="button" disabled={read.busy || message.trim().length < 8} onClick={() => read.go()}>
                {read.busy ? 'Reading' : 'Read my message'}
              </button>
              {!rows.length && (
                <button type="button" className="button button-quiet" onClick={() => setRows([{ label: 'Time', oldValue: '', newValue: '' }])}>
                  Fill it in myself
                </button>
              )}
            </div>
            {read.error && <p className="error">{read.error}</p>}
            </div>
          </section>

          {rows.length > 0 && (
            <>
              <section className="card">
              <header>
                <h2>What changed</h2>
                <p>Up to three details. Everyone is checked against these.</p>
              </header>
              <div className="card-fields">
              <div className="field">
                <label htmlFor="title">What is it?</label>
                <input id="title" value={title} maxLength={60} placeholder="Physics practical" onChange={(e) => setTitle(e.target.value)} />
              </div>
              <fieldset className="facts">
                <legend>What is different now</legend>
                {rows.map((r, i) => (
                  <div className="fact" key={i}>
                    <label>
                      Detail
                      <input value={r.label} maxLength={24} onChange={(e) => edit(i, { label: e.target.value })} />
                    </label>
                    <label>
                      Was
                      <input value={r.oldValue} maxLength={60} placeholder="9:00 AM" onChange={(e) => edit(i, { oldValue: e.target.value })} />
                    </label>
                    <label>
                      Is now
                      <input value={r.newValue} maxLength={60} placeholder="8:30 AM" onChange={(e) => edit(i, { newValue: e.target.value })} />
                    </label>
                    {rows.length > 1 && (
                      <button type="button" className="link" onClick={() => setRows((x) => x.filter((_, k) => k !== i))}>
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                {rows.length < 3 && (
                  <button type="button" className="link" onClick={() => setRows((r) => [...r, { label: r.some((x) => x.label === 'Place') ? 'Day' : 'Place', oldValue: '', newValue: '' }])}>
                    Add another detail
                  </button>
                )}
              </fieldset>
              </div>
              </section>
              <section className="card">
              <header>
                <h2><label htmlFor="people">Who needs to know?</label></h2>
                <p id="people-help">
                  One name per line, up to 40. Add a comma and a role if you like. Put * after anyone others depend on, or ** if everything stops without them.
                </p>
              </header>
              <div className="field">
                <textarea id="people" rows={7} aria-describedby="people-help" value={people} placeholder={'Ananya Rao, Student\nFarida Khan, Invigilator *\nSuresh Babu, Lab keys **'} onChange={(e) => setPeople(e.target.value)} />
              </div>
              </section>
              <section className="card">
              <header>
                <h2>Limits</h2>
                <p>When time runs out, whoever is left goes on your call list.</p>
              </header>
              <div className="pair">
                <div className="field">
                  <label htmlFor="minutes">How long can it take?</label>
                  <select id="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                    <option value={30}>30 minutes</option>
                    <option value={120}>2 hours</option>
                    <option value={360}>6 hours</option>
                    <option value={720}>12 hours</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="calls">Calls you could make</label>
                  <input id="calls" type="number" min={0} max={10} value={calls} onChange={(e) => setCalls(Math.max(0, Math.min(10, Math.round(Number(e.target.value) || 0))))} />
                </div>
              </div>
              </section>
              <button className="button button-big" disabled={!ready || create.busy}>
                {create.busy ? 'Setting up' : 'See the announcement'}
              </button>
              {create.error && <p className="error">{create.error}</p>}
              <p className="fine">Each person gets a private link that you send on WhatsApp or anywhere else. They need no account. Everything is deleted a day after it finishes.</p>
            </>
          )}
        </form>
        <aside className="preview" aria-label="Preview">
          <h2>{complete ? 'What people will get' : 'An example of what people get'}</h2>
          <p className="bubble">{announcement(complete ? { title: title.trim(), callBudget: calls, facts: rows.map((r, i) => toFact(r.label, r.oldValue, r.newValue, i)) } : SAMPLE)}</p>
          {!complete && <p>Yours replaces this as you fill in the details.</p>}
          {list.length > 0 && (
            <>
              <p>{plural(list.length, 'person', 'people')}, each with a private link</p>
              <ul className="preview-people">
                {list.slice(0, 40).map((p, i) => (
                  <li key={i}>
                    <span>{firstName(p.name)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
