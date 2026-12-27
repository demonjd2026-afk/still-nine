import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.ts';

const HOUR = 3_600_000;
const LIMITS = { room: 20, draft: 20, reply: 120, eval: 400 } as const;
const DAY = 24 * HOUR;
export type Metered = keyof typeof LIMITS;

/** One per site: rate limits, the daily model budget and the cache of past readings. */
export class Meter extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS hits (who TEXT, kind TEXT, hour INTEGER, n INTEGER, PRIMARY KEY (who, kind, hour));
      CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, calls INTEGER);
      CREATE TABLE IF NOT EXISTS chat (id TEXT PRIMARY KEY, room TEXT, token TEXT, at INTEGER);
      CREATE TABLE IF NOT EXISTS done (what TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, answer TEXT, at INTEGER);
    `);
  }

  /** Counts one request. Returns false once this visitor is over the hourly limit. */
  allow(who: string, kind: Metered): boolean {
    const hour = Math.floor(Date.now() / HOUR);
    this.sql.exec('DELETE FROM hits WHERE hour < ?', hour);
    const row = this.sql
      .exec<{ n: number }>('INSERT INTO hits VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1 RETURNING n', who, kind, hour)
      .one();
    return row.n <= LIMITS[kind];
  }

  /** Reserves one model call from today's budget. */
  spend(): boolean {
    const day = new Date().toISOString().slice(0, 10);
    const row = this.sql.exec<{ calls: number }>('INSERT INTO spend VALUES (?, 1) ON CONFLICT DO UPDATE SET calls = calls + 1 RETURNING calls', day).one();
    return row.calls <= Number(this.env.DAILY_MODEL_CALLS);
  }

  /** Remembers which conversation a Telegram chat belongs to. The newest link wins. */
  linkChat(chat: string, room: string, token: string): void {
    this.sql.exec('INSERT OR REPLACE INTO chat VALUES (?, ?, ?, ?)', chat, room, token, Date.now());
    this.sql.exec('DELETE FROM chat WHERE at < ?', Date.now() - 2 * DAY);
  }

  chat(chat: string): { room: string; token: string } | null {
    return this.sql.exec<{ room: string; token: string }>('SELECT room, token FROM chat WHERE id = ?', chat).toArray()[0] ?? null;
  }

  isDone(what: string): boolean {
    return this.sql.exec('SELECT 1 FROM done WHERE what = ?', what).toArray().length > 0;
  }

  markDone(what: string): void {
    this.sql.exec('INSERT OR IGNORE INTO done VALUES (?)', what);
  }

  /** An answer quotes the reply it was read from, so it is kept no longer than a day. */
  recall(key: string): string | null {
    return this.sql.exec<{ answer: string }>('SELECT answer FROM cache WHERE key = ? AND at > ?', key, Date.now() - DAY).toArray()[0]?.answer ?? null;
  }

  async remember(key: string, answer: string): Promise<void> {
    this.sql.exec('INSERT OR REPLACE INTO cache VALUES (?, ?, ?)', key, answer, Date.now());
    this.sql.exec('DELETE FROM cache WHERE key IN (SELECT key FROM cache ORDER BY at DESC LIMIT -1 OFFSET 5000)');
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }

  /** Clears old readings even when nobody visits. */
  override async alarm(): Promise<void> {
    this.sql.exec('DELETE FROM cache WHERE at <= ?', Date.now() - DAY);
    this.sql.exec('DELETE FROM chat WHERE at < ?', Date.now() - 2 * DAY);
    if (this.sql.exec('SELECT 1 FROM cache LIMIT 1').toArray().length) await this.ctx.storage.setAlarm(Date.now() + HOUR);
  }
}
