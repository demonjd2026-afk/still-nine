import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(public ctx: unknown, public env: unknown) {} } }));
const { Meter } = await import('../src/server/meter.ts');

const HOUR = 3_600_000;
let alarm: number | null;
let db: DatabaseSync;
let meter: InstanceType<typeof Meter>;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-27T00:00:00Z') });
  alarm = null;
  db = new DatabaseSync(':memory:');
  const exec = (sql: string, ...values: (string | number)[]) => {
    if (sql.includes('CREATE TABLE')) return void db.exec(sql);
    const rows = db.prepare(sql).all(...values);
    return { toArray: () => rows, one: () => rows[0] };
  };
  const storage = { sql: { exec }, getAlarm: async () => alarm, setAlarm: async (at: number) => void (alarm = at) };
  meter = new Meter({ storage } as never, { DAILY_MODEL_CALLS: '2' } as never);
});
afterEach(() => void vi.useRealTimers());

const kept = () => (db.prepare('SELECT COUNT(*) AS n FROM cache').get() as { n: number }).n;

test('a reading that quotes a reply is gone after a day, even if nobody visits', async () => {
  await meter.remember('a', '{"quote":"see you at 9"}');
  expect(meter.recall('a')).toContain('see you at 9');
  for (let hour = 1; hour <= 25; hour++) {
    vi.setSystemTime(alarm!);
    alarm = null;
    await meter.alarm();
    if (alarm === null) break;
  }
  expect(kept()).toBe(0);
  expect(Date.now()).toBeLessThanOrEqual(new Date('2026-12-28T01:00:00Z').getTime());
});

test('an old reading is never used, even before it is cleared', async () => {
  await meter.remember('a', 'x');
  vi.advanceTimersByTime(24 * HOUR);
  expect(meter.recall('a')).toBeNull();
});

test('the daily model budget stops at its limit', () => {
  expect([meter.spend(), meter.spend(), meter.spend()]).toEqual([true, true, false]);
});
