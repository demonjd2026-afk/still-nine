import type { ActionTool, FactKind, Status, Verdict } from '../core/types.ts';

/** What the organiser's page receives. Shared by the server and the browser. */
export interface PersonView {
  id: string;
  name: string;
  role: string;
  stake: 1 | 2 | 3;
  simulated: boolean;
  status: Status;
  facts: { key: string; label: string; verdict: Verdict; value: string | null; quote: string | null }[];
  tries: number;
  waiting: boolean;
  heardFrom: string | null;
  flagged: boolean;
  because: string;
  reached: boolean;
  /** True once they have connected Telegram, so the agent can reach them by itself. */
  telegram: boolean;
  thread: MessageView[];
}

export interface MessageView {
  id: string;
  from: 'agent' | 'person';
  text: string;
  at: number;
  tool?: ActionTool | 'announce';
  ownWords?: boolean;
  /** Which reader handled a reply, and which of its claims were thrown out. */
  readBy?: 'model' | 'rules';
  dropped?: string[];
  /** How an agent message travelled. */
  via?: 'telegram' | 'failed';
}

export type EventKind = 'connect' | 'start' | 'read' | 'thought' | 'act' | 'refused' | 'trace' | 'flag' | 'fallback' | 'call' | 'done';

export interface EventView {
  id: number;
  at: number;
  kind: EventKind;
  text: string;
  person: string | null;
  detail: string | null;
}

export interface RoomView {
  id: string;
  mode: 'demo' | 'live';
  phase: 'draft' | 'running' | 'done';
  title: string;
  facts: { key: string; label: string; kind: FactKind; oldValue: string; newValue: string }[];
  announcement: string;
  callBudget: number;
  callsUsed: number;
  startedAt: number | null;
  deadlineAt: number | null;
  finishedAt: number | null;
  serverNow: number;
  people: PersonView[];
  strays: { fact: string; value: string; holders: string[]; source: string | null; outside: string | null }[];
  events: EventView[];
  thinking: boolean;
  modelCalls: number;
  modelDown: string | null;
  telegramBot: string | null;
  /** True when rules are answering in place of an AI model. */
  standIn: boolean;
}

export interface RecipientView {
  title: string;
  name: string;
  phase: RoomView['phase'];
  thread: { from: 'agent' | 'person'; text: string; at: number }[];
  current: boolean;
  repliesLeft: number;
  telegramBot: string | null;
  telegram: boolean;
}
