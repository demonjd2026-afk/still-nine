/**
 * Runs the whole app with no Cloudflare account and no language model.
 * The stand-in below is a handful of rules, good enough to develop the interface and test the server.
 * The deployed site never uses this file.
 */
import app, { Meter as SiteMeter, Room as SiteRoom } from '../src/server/worker.ts';
import type { Env } from '../src/server/env.ts';
import { LiteralReader } from '../test/fakes.ts';
import { toFact } from '../src/core/drafter.ts';
import type { Fact } from '../src/core/types.ts';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function pickActions(digest: string) {
  const traced = new Set<string>();
  const strays = [...digest.matchAll(/held by ([^;]+); source: (\S+)/g)].map((m) => ({ holders: m[1]!.split(', '), source: m[2]! }));
  const actions = [];
  for (const m of digest.matchAll(/^(p\d+) (\w+) .*\| allowed: (.*)$/gm)) {
    const [, person, , allowed] = m as unknown as [string, string, string, string];
    const tools = [...allowed.matchAll(/(\w+)\(/g)].map((x) => x[1]!);
    const stray = strays.find((s) => s.holders.includes(person));
    if (stray?.source === 'unknown') {
      if (tools.includes('trace') && traced.size < 2) {
        traced.add(person);
        actions.push({ tool: 'trace', person, why: 'Several people share a time nobody announced.' });
      }
      continue;
    }
    if (stray && stray.source !== person && digest.includes(`${stray.source} outdated`)) continue;
    actions.push({ tool: tools[0]!, person, why: 'Best expected gain for this person.' });
  }
  return { thought: 'Known errors first, then the people who only said ok.', actions: actions.slice(0, 8), done: false };
}

/** The reader's instructions list each fact with its new and old value. The stand-in works from those. */
function factsIn(system: string): Fact[] {
  return [...system.matchAll(/"(\w+)" \(([^,]+), for example "([^"]+)" or "([^"]+)"\)/g)].map(([, , label, now, was], i) => toFact(label!, was!, now!, i));
}

const standIn = {
  async run(_model: string, input: { messages: { content: string }[] }) {
    const [system, user] = input.messages.map((m) => m.content) as [string, string];
    await pause(250);
    if (system.startsWith('You are Still Nine')) return { response: JSON.stringify(user.includes('What happened') ? { actions: [], done: true } : pickActions(user)) };
    if (system.startsWith('You turn')) return { response: '{}' };
    return { response: await new LiteralReader(factsIn(system)).complete({ role: 'reader', system, user, maxTokens: 0 }) };
  },
};

const offline = (env: Env): Env => ({ ...env, AI: standIn as unknown as Ai });

export class Room extends SiteRoom {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, offline(env));
  }
}
export class Meter extends SiteMeter {}
export default { fetch: (request, env) => app.fetch(request, offline(env)) } satisfies ExportedHandler<Env>;
