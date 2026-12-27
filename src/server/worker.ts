import { z } from 'zod';
import { draftPlan, toFact } from '../core/drafter.ts';
import { interpret } from '../core/interpret.ts';
import { MAX_REPLY, readReply } from '../core/reader.ts';
import { CASES, EVAL_FACTS } from '../../eval/cases.ts';
import { SiteModel } from './ai.ts';
import { meterOf, type Env } from './env.ts';
import type { Metered } from './meter.ts';
import { connectWebhook, incoming, sendTelegram, START, telegramOn, webhookSecret } from './telegram.ts';
import { randomToken, same, sha256 } from './tokens.ts';

export { Room } from './room.ts';
export { Meter } from './meter.ts';

const Name = z.string().trim().min(1).max(40).regex(/^[\p{L}\p{M}\p{N} .'’-]+$/u, 'Use letters and numbers only.');
const Value = z.string().trim().min(1).max(60);
const NewRoom = z.object({
  title: z.string().trim().min(1).max(60),
  facts: z.array(z.object({ label: Name, oldValue: Value, newValue: Value })).min(1).max(3),
  callBudget: z.number().int().min(0).max(10),
  minutes: z.number().int().min(10).max(24 * 60),
  people: z.array(z.object({ name: Name, role: z.string().trim().max(24).default(''), stake: z.union([z.literal(1), z.literal(2), z.literal(3)]) })).min(1).max(40),
});

const SECURITY = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const problem = (message: string, status: number) => json({ error: message }, status);

async function body<T>(request: Request, shape: z.ZodType<T>): Promise<T | Response> {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return problem('Send JSON.', 415);
  const text = await request.text();
  if (text.length > 12_000) return problem('That is too long.', 413);
  try {
    const parsed = shape.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : problem(parsed.error.issues[0]?.message ?? 'Check the form.', 400);
  } catch {
    return problem('That is not valid JSON.', 400);
  }
}

async function overLimit(request: Request, env: Env, kind: Metered): Promise<Response | null> {
  // The address is hashed, so the meter never stores it.
  const who = await sha256(`${request.headers.get('CF-Connecting-IP') ?? 'local'}|${new Date().toISOString().slice(0, 10)}`);
  return (await meterOf(env).allow(who, kind)) ? null : problem('Too many requests from here. Try again in an hour.', 429);
}

/** Points the bot at this site the first time a room is made here. */
async function connectBot(env: Env, origin: string): Promise<void> {
  if (!telegramOn(env)) return;
  const mark = `webhook:${await webhookSecret(env)}:${origin}`;
  const meter = meterOf(env);
  if (await meter.isDone(mark)) return;
  await connectWebhook(env, origin);
  await meter.markDone(mark);
}

const HELLO = "Hello. I'm Still Nine, an AI agent. I'll check that you have the latest plan. The organiser can see what you write here, and it is deleted within a day.";
const NO_ROOM = 'I only work from a private link. Ask the person who invited you to send it again.';

/** A message from Telegram. Always answers 200, because anything else makes Telegram send it again. */
async function fromTelegram(request: Request, env: Env): Promise<Response> {
  if (!telegramOn(env) || !same(request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '', await webhookSecret(env))) return problem('Not found.', 404);
  const m = incoming(await request.json().catch(() => null));
  if (!m) return json({ ok: true });
  const meter = meterOf(env);
  if (!(await meter.allow(await sha256(`telegram:${m.chat}`), 'reply'))) return json({ ok: true });
  const say = (text: string) => sendTelegram(env, m.chat, text).catch(() => {});
  const room = (id: string) => env.ROOM.get(env.ROOM.idFromName(id));

  const start = START.exec(m.text.trim());
  if (start) {
    const [, id, token] = start as unknown as [string, string, string];
    if (!(await room(id).recipient(token))) await say(NO_ROOM);
    else {
      await say(HELLO);
      await meter.linkChat(m.chat, id, token);
      await room(id).linkTelegram(token, m.chat);
    }
    return json({ ok: true });
  }
  const linked = await meter.chat(m.chat);
  if (!linked) await say(NO_ROOM);
  else if ((await room(linked.room).reply(linked.token, m.text.slice(0, MAX_REPLY))) !== 'ok') await say('This one is finished, so replies are closed.');
  return json({ ok: true });
}

async function api(request: Request, env: Env, path: string[]): Promise<Response> {
  const [area, id, action] = path;
  const post = request.method === 'POST';
  // Browsers always send Origin on cross-site posts and sockets, so other sites cannot act as you.
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return problem('Wrong origin.', 403);
  const room = (roomId: string) => env.ROOM.get(env.ROOM.idFromName(roomId));

  if (area === 'telegram' && post) return fromTelegram(request, env);

  if (area === 'draft' && post) {
    const input = await body(request, z.object({ message: z.string().trim().min(8).max(600) }));
    if (input instanceof Response) return input;
    const limited = await overLimit(request, env, 'draft');
    if (limited) return limited;
    const draft = await draftPlan(input.message, new SiteModel(env)).catch(() => null);
    return draft ? json(draft) : problem('That message does not give an old and a new value. Fill in the details below.', 422);
  }

  if (area === 'rooms' && !id && post) {
    const input = await body(request, z.union([z.object({ demo: z.literal(true) }), NewRoom]));
    if (input instanceof Response) return input;
    const limited = await overLimit(request, env, 'room');
    if (limited) return limited;
    await connectBot(env, new URL(request.url).origin).catch((e: unknown) => console.error(JSON.stringify({ at: 'webhook', error: String(e) })));
    const roomId = randomToken(12);
    if ('demo' in input) return json({ id: roomId, ...(await room(roomId).create(roomId, null)) }, 201);
    const facts = input.facts.map((f, i) => toFact(f.label, f.oldValue, f.newValue, i));
    if (new Set(facts.map((f) => f.key)).size !== facts.length) return problem('Give each fact a different name.', 400);
    if (facts.some((f) => f.oldValue.toLowerCase() === f.newValue.toLowerCase())) return problem('The old and new values are the same.', 400);
    const plan = { title: input.title, facts, callBudget: input.callBudget };
    return json({ id: roomId, ...(await room(roomId).create(roomId, { plan, minutes: input.minutes, people: input.people })) }, 201);
  }

  if (area === 'rooms' && id && /^[\w-]{16}$/.test(id)) {
    const key = request.headers.get('X-Room-Key') ?? '';
    if (action === 'live') return room(id).fetch(request);
    if (action === 'start' && post) return (await room(id).start(key)) ? json({ ok: true }) : problem('Not your room.', 403);
    if (action === 'links') {
      const links = await room(id).links(key);
      return links ? json(links) : problem('Not your room.', 403);
    }
    if (action === 'join' && post) {
      const input = await body(request, z.object({ name: Name }));
      if (input instanceof Response) return input;
      const joined = await room(id).join(key, input.name);
      return joined ? json(joined, 201) : problem('This room cannot take anyone else.', 409);
    }
    if (action === 'reached' && post) {
      const input = await body(request, z.object({ person: z.string().max(8) }));
      if (input instanceof Response) return input;
      return (await room(id).reached(key, input.person)) ? json({ ok: true }) : problem('They are not on your call list.', 409);
    }
  }

  if (area === 'r') {
    // The token comes in a header, because addresses are written to request logs.
    const token = request.headers.get('X-Reply-Token') ?? '';
    if (!id || !/^[\w-]{16}$/.test(id) || !/^[\w-]{24}$/.test(token)) return problem('This link is not valid. Open it again from the message you were sent.', 404);
    if (post) {
      const input = await body(request, z.object({ text: z.string().trim().min(1).max(MAX_REPLY) }));
      if (input instanceof Response) return input;
      const limited = await overLimit(request, env, 'reply');
      if (limited) return limited;
      const result = await room(id).reply(token, input.text);
      return result === 'ok' ? json({ ok: true }) : problem(result === 'full' ? 'You have sent the most replies this link allows.' : 'This link is no longer open.', 410);
    }
    const view = await room(id).recipient(token);
    return view ? json(view) : problem('This link is not valid, or it has expired.', 404);
  }

  // Runs one labelled case through the live reader. The input is fixed, so visitors can only repeat our own test.
  if (area === 'eval' && id) {
    const c = CASES[Number(id)];
    if (!c) return problem('No such case.', 404);
    const limited = await overLimit(request, env, 'eval');
    if (limited) return limited;
    const reading = await readReply(c.reply, EVAL_FACTS, new SiteModel(env));
    const seen = interpret(reading, c.reply, EVAL_FACTS);
    return json({ got: Object.fromEntries(seen.findings.map((f) => [f.fact, f.verdict])), readBy: reading.readBy, claims: reading.claims, dropped: seen.dropped.length, standIn: Boolean(env.STAND_IN), failed: reading.failed ?? null });
  }
  return problem('Not found.', 404);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) {
        const response = await api(request, env, url.pathname.slice(5).split('/').filter(Boolean));
        return response.status === 101 ? response : secured(response);
      }
      return secured(await env.ASSETS.fetch(request));
    } catch (e) {
      console.error(JSON.stringify({ at: 'worker', path: url.pathname.split('/').slice(0, 3).join('/'), error: e instanceof Error ? e.message : String(e) }));
      return secured(problem('Something broke on our side. Try again.', 500));
    }
  },
} satisfies ExportedHandler<Env>;

function secured(response: Response): Response {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY)) out.headers.set(k, v);
  return out;
}
