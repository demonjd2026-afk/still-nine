import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/server/env.ts';
import { connectWebhook, incoming, sendTelegram, START, telegramOn, webhookSecret } from '../src/server/telegram.ts';

const env = { TELEGRAM_TOKEN: '123:secret', TELEGRAM_BOT: 'still_nine_bot' } as Env;
afterEach(() => vi.unstubAllGlobals());

describe('messages from Telegram', () => {
  it('reads private text', () => expect(incoming({ message: { chat: { id: 5, type: 'private' }, text: 'hi' } })).toEqual({ chat: '5', text: 'hi' }));
  it.each([
    ['a group', { message: { chat: { id: 5, type: 'group' }, text: 'hi' } }],
    ['a photo', { message: { chat: { id: 5, type: 'private' } } }],
    ['junk', 'x'],
    ['nothing', null],
  ])('ignores %s', (_, u) => expect(incoming(u)).toBeNull());
  it('takes only a full private link as a start', () => {
    expect(START.test(`/start ${'a'.repeat(40)}`)).toBe(true);
    expect(START.test('/start')).toBe(false);
    expect(START.test(`/start ${'a'.repeat(41)}`)).toBe(false);
  });
});

describe('messages to Telegram', () => {
  it('is off without both settings', () => {
    expect(telegramOn({ TELEGRAM_BOT: 'x' } as Env)).toBe(false);
    expect(telegramOn(env)).toBe(true);
  });
  it('never puts the token in an error', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 403 }));
    await expect(sendTelegram(env, '5', 'hi')).rejects.toThrow(/^Telegram sendMessage answered 403$/);
  });
  it('registers a secret that is not the token', async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}'));
    vi.stubGlobal('fetch', f);
    await connectWebhook(env, 'https://x.dev');
    const body = JSON.parse(f.mock.calls[0]![1].body as string);
    expect(body.secret_token).toBe(await webhookSecret(env));
    expect(body.secret_token).toMatch(/^[\w-]{20,}$/);
    expect(JSON.stringify(body)).not.toContain('123:secret');
  });
});
