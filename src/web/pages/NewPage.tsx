import { useState, type FormEvent } from 'react';
import { api, roomHref } from '../api.ts';
import { useAction } from '../hooks.ts';
import { go } from '../router.tsx';
import { Footer, Header } from '../parts/Frame.tsx';
import { toFact } from '../../core/drafter.ts';
import { announcement } from '../../core/messages.ts';
import { firstName, plural } from '../words.ts';

interface Row {
  label: string;
  oldValue: string;
  newValue: string;
}

const EXAMPLE = "Tomorrow's physics practical has moved from 9:00 AM to 8:30 AM, and from Block A to Block C.";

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
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) create.go();
  };

  return (
    <>
      <Header />
      <main className="page new">
        <h1>What changed?</h1>
        <p className="lead">Write it the way you would tell people. You check the details before anything is sent.</p>
        <div className="new-body">
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="message">Your message</label>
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

          {rows.length > 0 && (
            <>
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
              <div className="field">
                <label htmlFor="people">Who needs to know?</label>
                <p className="quiet" id="people-help">
                  One name per line, up to 40. Add a comma and a role if you like. Put * after anyone others depend on, or ** if everything stops without them.
                </p>
                <textarea id="people" rows={7} aria-describedby="people-help" value={people} placeholder={'Ananya Rao, Student\nFarida Khan, Invigilator *\nSuresh Babu, Lab keys **'} onChange={(e) => setPeople(e.target.value)} />
              </div>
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
              <button className="button" disabled={!ready || create.busy}>
                {create.busy ? 'Setting up' : 'See the announcement'}
              </button>
              {create.error && <p className="error">{create.error}</p>}
              <p className="fine">Each person gets a private link that you send on WhatsApp or anywhere else. They need no account. Everything is deleted after a day.</p>
            </>
          )}
        </form>
        <aside className="preview" aria-label="Preview">
          <h2>{complete ? 'What people will get' : 'What people will get appears here'}</h2>
          {complete && <p className="bubble">{announcement({ title: title.trim(), callBudget: calls, facts: rows.map((r, i) => toFact(r.label, r.oldValue, r.newValue, i)) })}</p>}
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
