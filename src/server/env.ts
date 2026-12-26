import type { Room } from './room.ts';
import type { Meter } from './meter.ts';

export interface Env {
  AI: Ai;
  ASSETS: Fetcher;
  ROOM: DurableObjectNamespace<Room>;
  METER: DurableObjectNamespace<Meter>;
  /** Comma-separated model ids, tried in order. */
  READER_MODELS: string;
  OPERATOR_MODELS: string;
  /** Model calls allowed per day across the whole site. */
  DAILY_MODEL_CALLS: string;
}

export const meterOf = (env: Env) => env.METER.get(env.METER.idFromName('site'));
