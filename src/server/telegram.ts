import { z } from 'zod';
import type { Env } from './env.ts';
import { sha256 } from './tokens.ts';

export const telegramOn = (env: Env) => Boolean(env.TELEGRAM_TOKEN && env.TELEGRAM_BOT);

/** The start parameter carries a room id and a private token, both of fixed length. */
export const START = /^\/start ([\w-]{16})([\w-]{24})$/;

const Update = z.object({
  message: z
    .object({ chat: z.object({ id: z.number(), type: z.string() }), text: z.string().optional() })
    .optional(),
});

export interface Incoming {
  chat: string;
  text: string;
}

/** Reads a private text message out of an update. Groups, edits, photos and everything else are ignored. */
export function incoming(update: unknown): Incoming | null {
  const m = Update.safeParse(update).data?.message;
  return m?.text && m.chat.type === 'private' ? { chat: String(m.chat.id), text: m.text } : null;
}

/** Telegram sends this back with every update, which proves the call came from Telegram. */
export const webhookSecret = (env: Env) => sha256(`webhook:${env.TELEGRAM_TOKEN}`);

async function call(env: Env, method: string, body: object): Promise<void> {
  const response = await fetch(`${env.TELEGRAM_API ?? 'https://api.telegram.org'}/bot${env.TELEGRAM_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  // Errors name the method only. The address holds the bot token, so it must never be logged.
  if (!response.ok) throw new Error(`Telegram ${method} answered ${response.status}`);
}

/** Plain text on purpose: no parse mode means nothing in a message can become a link or markup. */
export const sendTelegram = (env: Env, chat: string, text: string) =>
  call(env, 'sendMessage', { chat_id: Number(chat), text, link_preview_options: { is_disabled: true } });

export const connectWebhook = async (env: Env, origin: string) =>
  call(env, 'setWebhook', { url: `${origin}/api/telegram`, secret_token: await webhookSecret(env), allowed_updates: ['message'], max_connections: 20 });
