import { DurableObject } from 'cloudflare:workers';
import type { ActionTool, Fact, FactBelief, PersonState, Plan, Stray } from '../core/types.ts';
import type { EventKind, MessageView, RecipientView, RoomView } from '../shared/view.ts';
import { afterCorrection, applyReply, applySilence, freshPerson } from '../core/belief.ts';
import { interpret, type FactFinding } from '../core/interpret.ts';
import { announcement, greet, template } from '../core/messages.ts';
import { decide, type Decision } from '../core/operator.ts';
import { callList, fallbackPlan, isClosed, nothingLeft, options, type Situation } from '../core/policy.ts';
import { MAX_REPLY, readReply } from '../core/reader.ts';
import { findStrays } from '../core/strays.ts';
import { CAST, DEMO_PLAN, scripted } from '../demo/cast.ts';
import { SiteModel } from './ai.ts';
import type { Env } from './env.ts';
import { sendTelegram, telegramOn } from './telegram.ts';
import { linkToken, randomToken, same } from './tokens.ts';

/** Demo time is squeezed: one night passes in four minutes. */
const PACE = {
  demo: { tick: 900, round: 6_500, silence: 13_000, trace: 9_000 },
  live: { tick: 5_000, round: 20_000, silence: 15 * 60_000, trace: 60_000 },
};
const DEMO_LENGTH = 4 * 60_000;
const KEEP_FOR = 24 * 3_600_000;
const READ_AT_ONCE = 6;
export const REPLIES_PER_PERSON = 12;

interface Meta {
  id: string;
  mode: 'demo' | 'live';
  phase: RoomView['phase'];
  plan: Plan;
  key: string;
  secret: string;
  length: number;
  startedAt: number | null;
  deadlineAt: number | null;
  finishedAt: number | null;
  callsUsed: number;
  lastDecision: number;
  round: number;
  modelCalls: number;
  modelDown: string | null;
}

type Extra = { because: string; reached: boolean; sent: number; chat: string | null };
type Person = PersonState & Extra;
type StoredMessage = MessageView & { person: string; read: number };

export interface NewRoom {
  plan: Plan;
  minutes: number;
  people: { name: string; role: string; stake: 1 | 2 | 3 }[];
}

/**
 * One change and the people it affects. The alarm drives everything, so the agent keeps going
 * with no browser open. Only the alarm changes what we believe, one step at a time: it loads state,
 * waits for a model, then loads again before writing, so a reply that lands meanwhile is never lost.
 */
export class Room extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private thinking = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS person (id TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS message (id TEXT PRIMARY KEY, person TEXT, sender TEXT, text TEXT, at INTEGER, read INTEGER, extra TEXT);
      CREATE TABLE IF NOT EXISTS event (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER, kind TEXT, text TEXT, person TEXT, detail TEXT);
      CREATE TABLE IF NOT EXISTS upcoming (id TEXT PRIMARY KEY, person TEXT, text TEXT, due INTEGER);
    `);
  }

  // ---- requests -------------------------------------------------------------------------

  async create(id: string, live: NewRoom | null): Promise<{ key: string }> {
    if (this.meta()) throw new Error('room exists');
    const plan = live?.plan ?? DEMO_PLAN;
    const key = randomToken();
    this.saveMeta({
      id, plan, key,
      mode: live ? 'live' : 'demo',
      phase: 'draft',
      secret: randomToken(32),
      length: live ? live.minutes * 60_000 : DEMO_LENGTH,
      startedAt: null, deadlineAt: null, finishedAt: null,
      callsUsed: 0, lastDecision: 0, round: 0, modelCalls: 0, modelDown: null,
    });
    (live?.people ?? CAST).forEach((p, i) => this.savePerson(this.newPerson(`p${String(i + 1).padStart(2, '0')}`, p, !live, plan)));
    await this.ctx.storage.setAlarm(Date.now() + KEEP_FOR);
    return { key };
  }

  /** The organiser approved the first message. Nothing is sent before this. */
  async start(key: string): Promise<boolean> {
    const meta = this.owned(key);
    if (!meta) return false;
    if (meta.phase !== 'draft') return true;
    const now = Date.now();
    this.saveMeta({ ...meta, phase: 'running', startedAt: now, deadlineAt: now + meta.length, lastDecision: now });
    this.log('start', 'You approved the announcement. It went to everyone.');
    for (const p of this.people()) this.send(p, 'announce', announcement(meta.plan), false);
    this.push();
    await this.ctx.storage.setAlarm(now + PACE[meta.mode].tick);
    return true;
  }

  /** Adds a real person to a room and returns their private link token. */
  async join(key: string, name: string): Promise<{ person: string; token: string } | null> {
    const meta = this.owned(key);
    const people = this.people();
    if (!meta || meta.phase === 'done' || people.length >= 40) return null;
    const id = `p${String(people.length + 1).padStart(2, '0')}`;
    const p = this.newPerson(id, { name, role: 'Joined from the link', stake: 1 }, false, meta.plan);
    this.savePerson(p);
    if (meta.phase === 'running') this.send(p, 'announce', announcement(meta.plan), false);
    this.push();
    return { person: id, token: await linkToken(meta.secret, id) };
  }

  async links(key: string): Promise<{ person: string; token: string }[] | null> {
    const meta = this.owned(key);
    if (!meta) return null;
    return Promise.all(this.people().filter((p) => !p.simulated).map(async (p) => ({ person: p.id, token: await linkToken(meta.secret, p.id) })));
  }

  /** The organiser reports a finished phone call. */
  reached(key: string, person: string): boolean {
    const p = this.owned(key) && this.person(person);
    if (!p || p.status !== 'handed') return false;
    this.savePerson({ ...p, reached: true, because: 'You called them.' });
    this.log('call', `You reached ${p.name}.`, p.id);
    this.push();
    return true;
  }

  async recipient(token: string): Promise<RecipientView | null> {
    const meta = this.meta();
    const p = await this.byToken(token);
    if (!meta || !p) return null;
    const thread = this.messages(p.id);
    return {
      title: meta.plan.title,
      name: p.name,
      phase: meta.phase,
      thread: thread.map(({ from, text, at }) => ({ from, text, at })),
      current: p.status === 'current',
      repliesLeft: Math.max(0, REPLIES_PER_PERSON - thread.filter((m) => m.from === 'person').length),
      telegramBot: telegramOn(this.env) ? this.env.TELEGRAM_BOT! : null,
      telegram: p.chat !== null,
    };
  }

  async reply(token: string, text: string): Promise<'ok' | 'gone' | 'full'> {
    const meta = this.meta();
    const p = await this.byToken(token);
    if (!meta || !p || meta.phase !== 'running') return 'gone';
    if (this.messages(p.id).filter((m) => m.from === 'person').length >= REPLIES_PER_PERSON) return 'full';
    this.receive(p.id, text);
    this.push();
    await this.wake();
    return 'ok';
  }

  /** Someone pressed Start in Telegram. From now on the agent reaches them there. */
  async linkTelegram(token: string, chat: string): Promise<boolean> {
    const p = await this.byToken(token);
    if (!p) return false;
    const first = p.chat !== chat;
    this.savePerson({ ...p, chat });
    // Only the latest message is worth repeating. Older ones they have already seen on the page.
    const latest = this.messages(p.id).findLast((m) => m.from === 'agent');
    if (latest) this.markSent(latest, undefined);
    if (first) this.log('connect', `${p.name} connected Telegram. The agent can write to them directly.`, p.id);
    this.push();
    await this.wake();
    return true;
  }

  // ---- live updates ---------------------------------------------------------------------

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a websocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    if (this.ctx.getWebSockets().length >= 20) return new Response('Too many viewers', { status: 429 });
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ ok: false });
    return new Response(null, { status: 101, webSocket: client });
  }

  /** The first message must be the organiser's key. Anything else closes the socket. */
  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if ((ws.deserializeAttachment() as { ok: boolean }).ok) return;
    if (typeof message !== 'string' || message.length > 200 || !this.owned(message)) return ws.close(4001, 'Not your room');
    ws.serializeAttachment({ ok: true });
    ws.send(JSON.stringify(this.view()));
  }

  override webSocketClose(ws: WebSocket): void {
    ws.close();
  }

  private push(): void {
    const sockets = this.ctx.getWebSockets().filter((ws) => (ws.deserializeAttachment() as { ok: boolean }).ok);
    if (!sockets.length) return;
    const body = JSON.stringify(this.view());
    for (const ws of sockets) {
      try {
        ws.send(body);
      } catch {
        ws.close();
      }
    }
  }

  // ---- the agent's clock ----------------------------------------------------------------

  override async alarm(): Promise<void> {
    const meta = this.meta();
    if (!meta) return;
    if (meta.phase !== 'running') {
      // Draft and finished rooms are only woken to be deleted.
      this.ctx.getWebSockets().forEach((ws) => ws.close(4000, 'Room expired'));
      await this.ctx.storage.deleteAll();
      return;
    }
    // Book the next wake-up first, so a crash part-way cannot stop the agent.
    await this.ctx.storage.setAlarm(Date.now() + 30_000);
    try {
      await this.step(meta);
    } catch (e) {
      console.error(JSON.stringify({ at: 'step', room: meta.id, error: e instanceof Error ? e.message : String(e) }));
    }
    const after = this.meta()!;
    await this.ctx.storage.setAlarm(Date.now() + (after.phase === 'done' ? KEEP_FOR : PACE[meta.mode].tick));
  }

  private async step(meta: Meta): Promise<void> {
    const now = Date.now();
    await this.deliverOutside();
    this.deliverUpcoming(now);
    const unread = this.unread();
    if (unread.length) await this.read(unread.slice(0, READ_AT_ONCE), meta);
    this.noticeSilence(meta);
    if (this.finishIfDone()) return;
    if (meta.mode === 'demo') await this.answerGuests();
    const fresh = this.meta()!;
    if (Date.now() >= fresh.deadlineAt!) return this.closeOut();
    // An answer about where a rumour came from changes who to help first, so give it a moment to arrive.
    const tracing = this.people().some((p) => !isClosed(p) && p.lastTool === 'trace' && p.awaitingSince !== null && Date.now() - p.awaitingSince < PACE[meta.mode].trace);
    if (!tracing && !this.unread().length && Date.now() - fresh.lastDecision >= PACE[meta.mode].round) await this.act();
    this.finishIfDone();
  }

  private async read(batch: StoredMessage[], meta: Meta): Promise<void> {
    this.push();
    const model = this.model();
    const readings = await Promise.all(batch.map((m) => readReply(m.text, meta.plan.facts, model)));
    batch.forEach((m, i) => {
      const reading = readings[i]!;
      const p = this.person(m.person)!;
      const seen = interpret(reading, m.text, meta.plan.facts);
      const wasCurrent = p.status === 'current';
      const next: Person = { ...p, ...applyReply(p, seen.findings), heardFrom: seen.heardFrom ?? p.heardFrom };
      if (next.status === 'current' && !wasCurrent) next.currentIn = this.meta()!.round;
      next.because = reasonFor(next, seen.findings, meta.plan);
      if (reading.failed && next.status === 'unclear') next.because = 'The model could not read this, so it stays open.';
      if (seen.saysPlanChanged && !p.flagged) {
        next.flagged = true;
        this.log('flag', `${p.name} says the plan changed again. Only you can change it, so the agent kept going.`, p.id, m.text);
      }
      this.savePerson(next);
      this.sql.exec('UPDATE message SET read = 1, extra = ? WHERE id = ?', JSON.stringify({ readBy: reading.readBy, dropped: seen.dropped.map((d) => d.because) }), m.id);
      if (next.status !== p.status) this.log('read', readLine(next, wasCurrent), p.id, m.text);
      if (next.status === 'current' && !wasCurrent) {
        this.passOn(next);
        if (next.chat) this.ctx.waitUntil(sendTelegram(this.env, next.chat, 'Thank you. You have the new plan, so there is nothing more to do.').catch(() => {}));
      }
    });
    const failed = readings.find((r) => r.failed)?.failed ?? null;
    this.saveMeta({ ...this.meta()!, modelDown: failed });
    this.push();
  }

  /**
   * A visitor who joins the demo is the only one really waiting, so the agent takes them on their own
   * instead of after thirty others. Same model, same rules, a list of one.
   */
  private async answerGuests(): Promise<void> {
    for (const p of this.people()) {
      if (p.simulated || isClosed(p) || !p.replies || p.awaitingSince !== null) continue;
      const before = { ...this.situation(), people: [p] };
      if (!options(p, before).length) continue;
      const run = await decide(before, this.model());
      // The model may offer nothing. Then the rules answer, so the guest is never left waiting.
      const chosen = run.decisions.length ? run.decisions : fallbackPlan(before).slice(0, 1).map((x) => ({ ...x, by: 'rules' as const, ownWords: false }));
      for (const d of chosen) this.carryOut(d, before);
      this.push();
    }
  }

  private async act(): Promise<void> {
    const before = this.situation();
    if (nothingLeft(before)) return this.closeOut('Messages are not getting through.');
    this.thinking = true;
    this.push();
    const known = new Set(this.kv<string[]>('knownStrays') ?? []);
    for (const x of before.strays) {
      const id = `${x.fact}:${x.value}:${x.source ?? x.outside ?? ''}`;
      if (known.has(id)) continue;
      known.add(id);
      this.log('trace', this.strayLine(x), x.source);
    }
    this.setKv('knownStrays', [...known]);
    const run = await decide(before, this.model()).finally(() => (this.thinking = false));

    // Replies may have arrived while the model was thinking. Drop actions they made pointless.
    const meta = this.meta()!;
    for (const thought of run.thoughts) this.log('thought', this.named(thought));
    for (const r of run.refused) this.log('refused', `Refused: ${r.tool} for ${this.person(r.person)?.name ?? 'an unknown person'}.`, r.person, r.reason);
    if (run.failed) this.log('fallback', 'The model did not answer, so the built-in rules chose this round.', null, run.failed);
    for (const d of run.decisions) this.carryOut(d, before);
    this.saveMeta({ ...this.meta()!, lastDecision: Date.now(), round: meta.round + 1, modelDown: run.failed ?? meta.modelDown });
    this.push();
  }

  /** The model knows people only by code. The organiser knows them by name. */
  private named(text: string): string {
    return text.replace(/\bp\d{2}\b/g, (id) => this.person(id)?.name ?? id);
  }

  private carryOut(choice: Decision, before: Situation): void {
    const d = { ...choice, why: this.named(choice.why) };
    const p = this.person(d.person)!;
    const was = before.people.find((x) => x.id === d.person)!;
    if (isClosed(p) || p.replies !== was.replies) return;
    const meta = this.meta()!;
    if (d.tool === 'call') {
      this.savePerson({ ...p, status: 'handed', awaitingSince: null, lastTool: 'call', because: d.why });
      this.saveMeta({ ...meta, callsUsed: meta.callsUsed + 1 });
      this.log('call', `Please call ${p.name}.`, p.id, d.why);
      return;
    }
    const stray = before.strays.find((x) => x.holders.includes(p.id));
    const body = d.message ?? template(d.tool, meta.plan, p, stray);
    const facts = d.tool === 'correct' || d.tool === 'resend' ? Object.fromEntries(Object.entries(p.facts).map(([k, f]) => [k, { ...f, p: afterCorrection(f.p) }])) : p.facts;
    this.send({ ...p, facts, tries: p.tries + 1, lastTool: d.tool, traced: p.traced || d.tool === 'trace' }, d.tool, greet(p, body), d.ownWords);
    const verb = { ask: 'Asked', correct: 'Corrected', resend: 'Wrote again to', trace: 'Asked for the source:' }[d.tool];
    this.log('act', `${verb} ${p.name}.`, p.id, d.why);
  }

  private noticeSilence(meta: Meta): void {
    const cutoff = Date.now() - PACE[meta.mode].silence;
    for (const p of this.people()) {
      if (isClosed(p) || p.awaitingSince === null || p.awaitingSince > cutoff) continue;
      this.savePerson({ ...p, ...applySilence(p), because: p.replies ? 'They stopped answering.' : 'No reply yet.' });
    }
  }

  private finishIfDone(): boolean {
    if (this.meta()!.phase === 'done') return true;
    if (!this.people().every(isClosed)) return false;
    this.finish();
    return true;
  }

  /** Time is up. Whoever is left goes on the phone list, worst risk first. */
  private closeOut(because = 'Time ran out before they confirmed.'): void {
    for (const id of callList(this.situation())) {
      const p = this.person(id)!;
      this.savePerson({ ...p, status: 'handed', awaitingSince: null, because });
      this.log('call', `Please call ${p.name}.`, id, because);
    }
    this.finish();
  }

  private finish(): void {
    const people = this.people();
    const calls = people.filter((p) => p.status === 'handed').length;
    this.sql.exec('DELETE FROM upcoming');
    this.saveMeta({ ...this.meta()!, phase: 'done', finishedAt: Date.now() });
    this.log('done', calls ? `${people.length - calls} of ${people.length} have the new plan. ${calls} need a call from you.` : `All ${people.length} have the new plan.`);
    this.push();
  }

  /** Runs the clock now, but only in a running room: elsewhere the alarm means deletion. */
  private async wake(): Promise<void> {
    if (this.meta()?.phase === 'running') await this.ctx.storage.setAlarm(Date.now() + 50);
  }

  // ---- Telegram -------------------------------------------------------------------------

  /** Sends whatever has not gone out yet. A message is marked only after Telegram accepts it. */
  private async deliverOutside(): Promise<void> {
    if (!telegramOn(this.env)) return;
    const waiting = this.people().filter((p) => p.chat).flatMap((p) => {
      const m = this.messages(p.id).findLast((x) => x.from === 'agent');
      return m && !m.via ? [{ p, m }] : [];
    });
    if (!waiting.length) return;
    await Promise.all(
      waiting.map(async ({ p, m }) => {
        const sent = await sendTelegram(this.env, p.chat!, m.text).then(
          () => true,
          (e: unknown) => {
            console.warn(JSON.stringify({ at: 'telegram', error: e instanceof Error ? e.message : 'failed' }));
            return false;
          },
        );
        this.markSent(m, sent ? 'telegram' : 'failed');
        if (!sent) this.log('flag', `Telegram refused a message to ${p.name}. Send them their link instead.`, p.id);
      }),
    );
    this.push();
  }

  private markSent(m: StoredMessage, via: MessageView['via']): void {
    this.sql.exec('UPDATE message SET extra = ? WHERE id = ?', JSON.stringify({ tool: m.tool, ownWords: m.ownWords, via }), m.id);
  }

  // ---- demo people ----------------------------------------------------------------------

  private script(p: Person, cue: ActionTool | 'announce'): void {
    if (!p.simulated || cue === 'call') return;
    const i = Number(p.id.slice(1)) - 1;
    const text = scripted(CAST[i]!, cue);
    if (text === null) return;
    const delay = cue === 'announce' ? 1_500 + ((i * 7) % 30) * 260 : 1_800 + ((i * 5) % 9) * 350;
    this.sql.exec('INSERT OR REPLACE INTO upcoming VALUES (?, ?, ?, ?)', p.id, p.id, text, Date.now() + delay);
  }

  /** People who were misled by someone hear it from them once they have been put right. */
  private passOn(source: Person): void {
    if (!source.simulated) return;
    CAST.forEach((c, i) => {
      if (c.hearsBackFrom !== source.name) return;
      const p = this.person(`p${String(i + 1).padStart(2, '0')}`)!;
      if (isClosed(p)) return;
      this.sql.exec('INSERT OR REPLACE INTO upcoming VALUES (?, ?, ?, ?)', p.id, p.id, `${source.name.split(' ')[0]} just told us. 8:30, Block C.`, Date.now() + 1_500 + (i % 4) * 700);
    });
  }

  private deliverUpcoming(now: number): void {
    const due = this.sql.exec<{ id: string; person: string; text: string }>('SELECT id, person, text FROM upcoming WHERE due <= ? ORDER BY due', now).toArray();
    for (const d of due) {
      this.sql.exec('DELETE FROM upcoming WHERE id = ?', d.id);
      if (!isClosed(this.person(d.person)!)) this.receive(d.person, d.text);
    }
  }

  // ---- storage --------------------------------------------------------------------------

  private send(p: Person, tool: ActionTool | 'announce', text: string, ownWords: boolean): void {
    // The id is the person and their message number, so a repeated step cannot send twice.
    const id = `${p.id}-out-${p.sent}`;
    this.sql.exec('INSERT OR IGNORE INTO message VALUES (?, ?, ?, ?, ?, 1, ?)', id, p.id, 'agent', text, Date.now(), JSON.stringify({ tool, ownWords }));
    this.savePerson({ ...p, awaitingSince: Date.now(), sent: p.sent + 1 });
    this.script(p, tool);
  }

  private receive(person: string, text: string): void {
    this.sql.exec('INSERT INTO message VALUES (?, ?, ?, ?, ?, 0, ?)', `${person}-in-${randomToken(6)}`, person, 'person', text.slice(0, MAX_REPLY), Date.now(), '{}');
  }

  private unread(): StoredMessage[] {
    return this.rows('WHERE read = 0 ORDER BY at');
  }

  private messages(person: string): StoredMessage[] {
    return this.rows('WHERE person = ? ORDER BY at, rowid', person);
  }

  private rows(where: string, ...args: string[]): StoredMessage[] {
    return this.sql
      .exec<{ id: string; person: string; sender: 'agent' | 'person'; text: string; at: number; read: number; extra: string }>(`SELECT * FROM message ${where}`, ...args)
      .toArray()
      .map(({ sender, extra, ...m }) => ({ ...m, from: sender, ...(JSON.parse(extra) as object) }));
  }

  private log(kind: EventKind, text: string, person: string | null = null, detail: string | null = null): void {
    this.sql.exec('INSERT INTO event (at, kind, text, person, detail) VALUES (?, ?, ?, ?, ?)', Date.now(), kind, text, person, detail);
  }

  private kv<T>(k: string): T | null {
    const row = this.sql.exec<{ v: string }>('SELECT v FROM kv WHERE k = ?', k).toArray()[0];
    return row ? (JSON.parse(row.v) as T) : null;
  }

  private setKv(k: string, v: unknown): void {
    this.sql.exec('INSERT OR REPLACE INTO kv VALUES (?, ?)', k, JSON.stringify(v));
  }

  private meta = () => this.kv<Meta>('meta');
  private saveMeta = (m: Meta) => this.setKv('meta', m);

  private people(): Person[] {
    return this.sql.exec<{ v: string }>('SELECT v FROM person ORDER BY id').toArray().map((r) => JSON.parse(r.v) as Person);
  }

  private person(id: string): Person | null {
    const row = this.sql.exec<{ v: string }>('SELECT v FROM person WHERE id = ?', id).toArray()[0];
    return row ? (JSON.parse(row.v) as Person) : null;
  }

  private savePerson(p: Person): void {
    this.sql.exec('INSERT OR REPLACE INTO person VALUES (?, ?)', p.id, JSON.stringify(p));
  }

  private newPerson(id: string, p: { name: string; role: string; stake: 1 | 2 | 3 }, simulated: boolean, plan: Plan): Person {
    return { ...freshPerson({ id, name: p.name, role: p.role, stake: p.stake, simulated }, plan.facts), because: 'No reply yet.', reached: false, sent: 0, chat: null };
  }

  private owned(key: string): Meta | null {
    const meta = this.meta();
    return meta && same(meta.key, key) ? meta : null;
  }

  private async byToken(token: string): Promise<Person | null> {
    const meta = this.meta();
    if (!meta) return null;
    let match: string | null = null;
    for (const p of this.people()) if (!p.simulated && same(await linkToken(meta.secret, p.id), token)) match = p.id;
    return match ? this.person(match) : null;
  }

  private model(): SiteModel {
    return new SiteModel(this.env, () => this.saveMeta({ ...this.meta()!, modelCalls: this.meta()!.modelCalls + 1 }));
  }

  private situation(): Situation {
    const meta = this.meta()!;
    const people = this.people();
    const left = Math.max(0, meta.deadlineAt! - Date.now());
    return { plan: meta.plan, people, strays: findStrays(people, meta.plan.facts), callsUsed: meta.callsUsed, round: meta.round, roundsLeft: Math.floor(left / PACE[meta.mode].silence) };
  }

  private strayLine(x: Stray): string {
    const who = x.source ? `It started with ${this.person(x.source)?.name}.` : x.outside ? `One of them names ${x.outside}, which is not on your list.` : 'Nobody announced it, so the agent is looking for the source.';
    return `${x.holders.length} people say ${x.value}. ${who}`;
  }

  private view(): RoomView {
    const meta = this.meta()!;
    const people = this.people();
    const threads = Map.groupBy(this.rows('ORDER BY at, rowid'), (m) => m.person);
    return {
      id: meta.id, mode: meta.mode, phase: meta.phase, title: meta.plan.title, facts: meta.plan.facts,
      announcement: announcement(meta.plan),
      callBudget: meta.plan.callBudget, callsUsed: meta.callsUsed,
      startedAt: meta.startedAt, deadlineAt: meta.deadlineAt, finishedAt: meta.finishedAt, serverNow: Date.now(),
      people: people.map((p) => ({
        id: p.id, name: p.name, role: p.role, stake: p.stake, simulated: p.simulated, status: p.status,
        facts: meta.plan.facts.map((f) => ({ key: f.key, label: f.label, verdict: p.facts[f.key]!.verdict, value: shown(f, p.facts[f.key]!), quote: p.facts[f.key]!.quote })),
        tries: p.tries, waiting: p.awaitingSince !== null, heardFrom: p.heardFrom, flagged: p.flagged, because: p.because, reached: p.reached, telegram: p.chat !== null,
        thread: (threads.get(p.id) ?? []).map(({ person: _p, read: _r, ...m }) => m),
      })),
      strays: findStrays(people, meta.plan.facts),
      events: this.sql.exec('SELECT * FROM event ORDER BY id DESC LIMIT 120').toArray().reverse() as unknown as RoomView['events'],
      thinking: this.thinking, modelCalls: meta.modelCalls, modelDown: meta.modelDown,
      telegramBot: telegramOn(this.env) ? this.env.TELEGRAM_BOT! : null, standIn: Boolean(this.env.STAND_IN),
    };
  }
}

/** Why someone has the status they have, from everything they have said and not only the last reply. */
function reasonFor(p: Person, latest: FactFinding[], plan: Plan): string {
  if (p.status === 'current') return 'They stated every changed detail correctly.';
  for (const f of plan.facts) {
    const verdict = p.facts[f.key]!.verdict;
    const label = f.label.toLowerCase();
    if (verdict === 'other') return `They have a ${label} nobody announced.`;
    if (verdict === 'old') return `They still have the old ${label}.`;
  }
  return latest.find((f) => p.facts[f.fact]!.verdict === 'unknown')?.because ?? p.because;
}

/** The plan's own spelling where there is one, so "block c" is shown as "Block C". */
function shown(f: Fact, b: FactBelief): string | null {
  if (f.kind === 'time' || !b.value) return b.value;
  return b.verdict === 'new' ? f.newValue : b.verdict === 'old' ? f.oldValue : b.value.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

function readLine(p: Person, wasCurrent: boolean): string {
  if (wasCurrent) return `${p.name} had the new plan, then said something else. Open again.`;
  switch (p.status) {
    case 'current':
      return `${p.name} has the new plan.`;
    case 'outdated':
      return `${p.name} is still on the wrong plan.`;
    default:
      return `${p.name} replied, but it doesn't show what they believe.`;
  }
}
