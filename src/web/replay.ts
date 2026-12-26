import type { EventView, PersonView, RoomView } from '../shared/view.ts';

/**
 * One real run from the live site, stored as what changed from one update to the next.
 * Nothing in it was edited, and no model is called when it plays.
 */
export interface Recording {
  recordedOn: string;
  startedAt: number;
  frames: { t: number; people: PersonView[]; events: EventView[]; rest: Partial<RoomView> }[];
}

export interface Chapter {
  at: number;
  name: string;
}

export interface Replay {
  recordedOn: string;
  length: number;
  startedAt: number;
  viewAt: (ms: number) => RoomView;
  chapters: Chapter[];
}

export function build(r: Recording): Replay {
  const views: { t: number; view: RoomView }[] = [];
  let view = { people: [] as PersonView[], events: [] as EventView[] } as unknown as RoomView;
  for (const f of r.frames) {
    const changed = new Map(f.people.map((p) => [p.id, p]));
    const people = view.people.length ? view.people.map((p) => changed.get(p.id) ?? p) : f.people;
    view = { ...view, ...f.rest, people, events: [...view.events, ...f.events], serverNow: r.startedAt + f.t };
    views.push({ t: f.t, view });
  }
  const last = views.at(-1)!;
  const events = last.view.events;
  const when = (find: (e: EventView) => boolean) => {
    const e = events.find(find);
    return e ? Math.max(0, e.at - r.startedAt) : null;
  };
  const source = events.find((e) => e.kind === 'trace' && /started with/.test(e.text));
  const chapters = [
    { at: 0, name: 'The change goes out' },
    { at: when((e) => e.kind === 'trace'), name: 'A time nobody announced' },
    { at: when((e) => e.kind === 'act'), name: 'The agent steps in' },
    { at: when((e) => e === source), name: 'The rumour is traced' },
    { at: when((e) => e.kind === 'act' && e.person === source?.person && /^Corrected/.test(e.text)), name: 'The source is put right' },
    { at: when((e) => e.kind === 'act' && /^Wrote again/.test(e.text)), name: 'Chasing the silent ones' },
    { at: when((e) => e.kind === 'call'), name: 'Two people for you to call' },
  ].filter((c): c is Chapter => c.at !== null).sort((a, b) => a.at - b.at);
  return {
    recordedOn: r.recordedOn,
    length: last.t,
    startedAt: r.startedAt,
    chapters,
    viewAt: (ms) => (views.findLast((v) => v.t <= ms) ?? views[0]!).view,
  };
}

let loading: Promise<Replay> | null = null;
export const loadReplay = () =>
  (loading ??= fetch('/replay.json')
    .then((r) => (r.ok ? (r.json() as Promise<Recording>) : Promise.reject(new Error('The replay did not load.'))))
    .then(build)
    .catch((e: unknown) => {
      loading = null;
      throw e;
    }));
