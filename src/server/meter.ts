import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.ts';

const HOUR = 3_600_000;
const LIMITS = { room: 20, draft: 20, reply: 120, eval: 400 } as const;
export type Metered = keyof typeof LIMITS;

/** One per site: rate limits, the daily model budget and the cache of past readings. */
export class Meter extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS hits (who TEXT, kind TEXT, hour INTEGER, n INTEGER, PRIMARY KEY (who, kind, hour));
      CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, calls INTEGER);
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

  recall(key: string): string | null {
    return this.sql.exec<{ answer: string }>('SELECT answer FROM cache WHERE key = ?', key).toArray()[0]?.answer ?? null;
  }

  remember(key: string, answer: string): void {
    this.sql.exec('INSERT OR REPLACE INTO cache VALUES (?, ?, ?)', key, answer, Date.now());
    this.sql.exec('DELETE FROM cache WHERE key IN (SELECT key FROM cache ORDER BY at DESC LIMIT -1 OFFSET 5000)');
  }
}
