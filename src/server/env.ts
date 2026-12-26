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
  /** Set only by the offline build, so its pages can say that no AI model is running. */
  STAND_IN?: string;
  /** Bot username without the @. Telegram is off unless both this and the token are set. */
  TELEGRAM_BOT?: string;
  /** Secret. Set it in the Cloudflare dashboard, never in a file. */
  TELEGRAM_TOKEN?: string;
  /** Only changed in tests. */
  TELEGRAM_API?: string;
}

export const meterOf = (env: Env) => env.METER.get(env.METER.idFromName('site'));
