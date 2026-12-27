import type { RecipientView } from '../shared/view.ts';
import type { DraftPlan } from '../core/drafter.ts';
import type { Verdict } from '../core/types.ts';

/** The link leads nowhere, so asking again will not help. */
export class Gone extends Error {}

async function call<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      ...rest,
      ...(json === undefined ? {} : { method: 'POST', body: JSON.stringify(json), headers: { 'Content-Type': 'application/json', ...rest.headers } }),
    });
  } catch {
    throw new Error("Can't reach Still Nine. Check your connection and try again.");
  }
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (response.status === 404) throw new Gone(body.error ?? 'This was not found.');
  if (!response.ok) throw new Error(body.error ?? 'Something broke on our side. Try again.');
  return body;
}

export interface RoomRef {
  id: string;
  key: string;
}

export interface NewRoomInput {
  title: string;
  facts: { label: string; oldValue: string; newValue: string }[];
  callBudget: number;
  minutes: number;
  people: { name: string; role: string; stake: 1 | 2 | 3 }[];
}

export interface EvalAnswer {
  got: { time: Verdict; place: Verdict };
  readBy: 'model' | 'rules';
  standIn: boolean;
  failed: string | null;
}

const key = (r: RoomRef) => ({ 'X-Room-Key': r.key });

export const api = {
  demo: () => call<RoomRef>('rooms', { json: { demo: true } }),
  create: (input: NewRoomInput) => call<RoomRef>('rooms', { json: input }),
  draft: (message: string) => call<DraftPlan>('draft', { json: { message } }),
  start: (r: RoomRef) => call(`rooms/${r.id}/start`, { json: {}, headers: key(r) }),
  join: (r: RoomRef, name: string) => call<{ person: string; token: string }>(`rooms/${r.id}/join`, { json: { name }, headers: key(r) }),
  links: (r: RoomRef) => call<{ person: string; token: string }[]>(`rooms/${r.id}/links`, { headers: key(r) }),
  reached: (r: RoomRef, person: string) => call(`rooms/${r.id}/reached`, { json: { person }, headers: key(r) }),
  recipient: (room: string, token: string) => call<RecipientView>(`r/${room}`, { headers: { 'X-Reply-Token': token } }),
  reply: (room: string, token: string, text: string) => call(`r/${room}`, { json: { text }, headers: { 'X-Reply-Token': token } }),
  evaluate: (i: number) => call<EvalAnswer>(`eval/${i}`),
};

/** Room keys and private tokens live after the #, which browsers leave out of the page request. */
export const roomHref = (r: RoomRef, kind: 'room' | 'run' = 'room') => `/${kind}#${r.id}.${r.key}`;
export const replyHref = (room: string, token: string) => `${location.origin}/reply#${room}.${token}`;

/** Opens the bot with the private token already filled in. Both parts have a fixed length, so they need no separator. */
export const telegramHref = (bot: string, room: string, token: string) => `https://t.me/${bot}?start=${room}${token}`;

export function fromHash(): [string, string] | null {
  const m = /^#([\w-]+)\.([\w-]+)$/.exec(location.hash);
  return m ? [m[1]!, m[2]!] : null;
}
