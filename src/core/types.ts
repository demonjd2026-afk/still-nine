export type FactKind = 'time' | 'text';

/** One thing that changed. `oldValue` and `newValue` are the organiser's words. */
export interface Fact {
  key: string;
  label: string;
  kind: FactKind;
  oldValue: string;
  newValue: string;
}

export interface Plan {
  title: string;
  facts: Fact[];
  /** Phone calls the organiser is willing to make. */
  callBudget: number;
}

/** What a person's words say about one fact, compared with the plan. */
export type Verdict = 'new' | 'old' | 'other' | 'unknown';

export type Stance = 'states' | 'asks' | 'denies';

export interface Claim {
  fact: string;
  value: string;
  quote: string;
  stance: Stance;
}

/** What a reader extracted from one reply. Untrusted until `interpret` has checked it. */
export interface Reading {
  claims: Claim[];
  heardFrom: { name: string; quote: string } | null;
  saysPlanChanged: boolean;
  readBy: 'model' | 'rules';
}

export interface FactBelief {
  verdict: Verdict;
  /** Canonical value they hold, such as "9:30" or "block b". Null while unknown. */
  value: string | null;
  quote: string | null;
  /** Probability of holding the new, the old, or some other value. */
  p: { new: number; old: number; other: number };
}

export type Status = 'waiting' | 'silent' | 'unclear' | 'outdated' | 'current' | 'handed';

export interface PersonState {
  id: string;
  name: string;
  role: string;
  /** How much goes wrong if this person has the old plan: 1 (one seat) to 3 (many people). */
  stake: 1 | 2 | 3;
  simulated: boolean;
  status: Status;
  facts: Record<string, FactBelief>;
  heardFrom: string | null;
  /** Follow-ups sent since the announcement. */
  tries: number;
  replies: number;
  awaitingSince: number | null;
  silentRounds: number;
  lastTool: ActionTool | null;
  /** Already asked where a shared wrong value came from. */
  traced: boolean;
  /** Round in which they became current. */
  currentIn: number | null;
  /** Set when a reply says the plan changed again. Only the organiser can act on it. */
  flagged: boolean;
}

export type ActionTool = 'ask' | 'correct' | 'trace' | 'resend' | 'call';

export interface Action {
  tool: ActionTool;
  person: string;
  /** The model's wording, if it offered any. Code decides whether it may be sent. */
  message?: string;
  why: string;
}

/** A wrong value that nobody announced, held by two or more people. */
export interface Stray {
  fact: string;
  value: string;
  holders: string[];
  /** Person id of the most likely origin, or null while unknown. */
  source: string | null;
  /** A source named in replies who is not on the list. */
  outside: string | null;
}
