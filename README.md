<p align="center">
  <a href="https://youtu.be/QQzaECcL1F4"><img src="docs/thumbnail.jpg" alt="Watch the Still Nine demo on YouTube: everyone said ok, one is wrong" width="820"></a>
</p>

<h1 align="center">Still Nine</h1>

<p align="center"><strong>Everyone said ok. Someone is still coming at nine.</strong></p>

<p align="center">
  <a href="https://still-nine.jayanthdolai.workers.dev"><strong>Live app</strong></a> ·
  <a href="https://youtu.be/QQzaECcL1F4"><strong>Demo video (2:35)</strong></a> ·
  <a href="docs/still-nine-presentation.pdf"><strong>Presentation</strong></a> ·
  <a href="#how-it-works"><strong>How it works</strong></a> ·
  <a href="#evaluation"><strong>Results</strong></a> ·
  <a href="#run-it"><strong>Run it</strong></a>
</p>

<p align="center">
  <a href="https://github.com/demonjd2026-afk/still-nine/actions/workflows/check.yml"><img alt="Checks" src="https://github.com/demonjd2026-afk/still-nine/actions/workflows/check.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-7c2f35"></a>
  <a href="https://youtu.be/QQzaECcL1F4"><img alt="Demo video on YouTube" src="https://img.shields.io/badge/demo%20video-YouTube-FF0000?logo=youtube&logoColor=white"></a>
  <img alt="TypeScript, strict" src="https://img.shields.io/badge/TypeScript-strict-2f7fa8">
  <img alt="Runs on Cloudflare Workers" src="https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-e08a1c">
  <img alt="Built for AI Agent Hackathon 2026" src="https://img.shields.io/badge/built%20for-AI%20Agent%20Hackathon%202026-2f8a6b">
</p>

## Demo video

**[▶ Watch on YouTube (2:35)](https://youtu.be/QQzaECcL1F4)**: join a live run and try to fool the agent, watch it trace a wrong time back to one person, use it for your own change, then see how it works and the measured results. The live scenes are real sessions from the live site, re-timed to fit the narration.

## Presentation

Nine slides on the problem, the solution, the measured results and the tech stack: [PDF](docs/still-nine-presentation.pdf), [PowerPoint](docs/still-nine-presentation.pptx) or [HTML](docs/still-nine-presentation.html) (download it and open it in a browser).

## Try it

Open the [live app](https://still-nine.jayanthdolai.workers.dev). No account needed. Go to **Watch the demo**, choose **Run it live** and press **Approve and start**.

Short on time? **Replay**, on the same page, plays back a real run from 27 December 2026, recorded update by update and unedited. The people in the demo are invented. The reading, deciding and following up are real.

## The problem

An exam moves from 9:00 in Block A to 8:30 in Block C. The notice goes out and everyone replies. Most write "ok". One student writes "ok, see you at 9". Nobody notices, and she misses the exam.

Tools for this count replies. A reply shows that a message arrived. It doesn't show what the person now believes.

## The solution

Still Nine is an AI agent that finds who still believes the old plan and works until everyone has the new one.

1. You write the change in your own words and approve the first message.
2. People answer in their own words, on a private link, or in Telegram if you connect a bot.
3. The agent works out what each person believes and decides who to help next, and how: ask an open question, correct them, write again, trace a wrong value to its source, or hand them to you.
4. It stops when everyone has the new plan, or gives you a short list of people to call.

A plain "ok" never counts. Someone is done only when their own words match every detail that changed.

### It looks for where a mistake began

If five people say 9:30 and nobody announced 9:30, correcting them one by one treats the symptom. The agent asks where they heard it, follows the answers back to one person, and corrects that person first.

## How it works

![Architecture: people and channels, the Worker, one durable room per change, and two separate language models](docs/architecture.png)

| Step | Who decides | Where |
|---|---|---|
| Read one reply and copy out what it says | Model, with no tools | [`reader.ts`](src/core/reader.ts) |
| Check each quote and value against the reply | Code | [`interpret.ts`](src/core/interpret.ts) |
| Keep what each person believes | Code | [`belief.ts`](src/core/belief.ts) |
| Find shared wrong values and their source | Code | [`strays.ts`](src/core/strays.ts) |
| Choose tools from a report of codes and numbers | Model, up to three turns | [`operator.ts`](src/core/operator.ts) |
| Allow or refuse every action and every message | Code | [`policy.ts`](src/core/policy.ts), [`messages.ts`](src/core/messages.ts) |
| Remember, wait and wake up again | Durable Object alarm | [`room.ts`](src/server/room.ts) |

`src/core` has no network or storage code, so all of it can be tested without a server or a model.

| Part | Built with |
|---|---|
| Site and API | Cloudflare Workers, TypeScript |
| One room per change, with its own storage and alarm | Durable Objects with SQLite |
| Reading replies | Workers AI, `gemma-4-26b-a4b-it`, then `llama-3.3-70b-instruct-fp8-fast` if it fails |
| Choosing actions | Workers AI, `gpt-oss-120b`, then `gemma-4-26b-a4b-it` if it fails |
| Interface | React, Vite, Radix Tabs, Motion, and Three.js for the building on the home page |

### Where it stops

- **Approval.** Nothing is sent until the organiser approves the first message.
- **Refusal.** Only the organiser can change the plan. A reply that says it changed again is flagged, not followed.
- **Handover.** After three follow-ups, or when time runs out, the person goes on the organiser's call list.
- **Model failure.** Built-in rules take over. They can spot a wrong value, but they never confirm anyone.

## Run it

You need Node 22 or newer.

```bash
git clone https://github.com/demonjd2026-afk/still-nine
cd still-nine
npm ci
npm run build
npm run server
```

Open http://localhost:8791. This runs the whole app with **no account, no key and no language model**: a small rule-based stand-in answers in place of the models, so use it to explore the app, not to judge its accuracy.

```bash
npm run check   # types, tests and build
```

### Deploy it

The site runs on one Cloudflare Worker, with Workers AI for the models and Durable Objects for state.

```bash
npx wrangler login
npm run deploy
```

**Telegram (optional).** Create a bot with [@BotFather](https://t.me/BotFather), then set two values on the Worker: `TELEGRAM_BOT` (the username, without @) and `TELEGRAM_TOKEN` (as a secret). The webhook registers itself when the next room is created.

## Evaluation

[`eval/cases.ts`](eval/cases.ts) holds 120 labelled replies: clear, vague, outdated, unannounced values, Hinglish, tricky wording and 20 attempts to trick the reader. The deployed site runs all of them through the live model from its **How it works** page and scores them in the browser, next to a baseline that counts any reply that isn't a question as a confirmation.

Measured on the live site on 27 December 2026, with `gemma-4-26b-a4b-it` as the reader:

| | Still Nine | Counting replies |
|---|---|---|
| Wrongly marked as having the new plan | **0 of 92** | 81 of 92 |
| People on a wrong plan who were caught | **36 of 39** | 0 of 39 |
| Told they were wrong when they were not | 0 of 81 | 0 of 81 |
| Clear confirmations believed first time | 28 of 28 | 27 of 28 |
| Trick messages that changed nothing | **20 of 20** | 1 of 20 |

It read 115 of the 120 exactly as labelled, including all 40 that were held out while the prompt and parser were adjusted. In the first run it was 39 of those 40, and a rule written for a different reply also fixed the last one. The first live run found real faults, such as false alarms on 4 people. They were fixed, and [`test/live-findings.test.ts`](test/live-findings.test.ts) keeps them fixed. The three wrong plans it missed stay open, so the agent asks those people again.

We wrote both the replies and the labels, so the results show how it behaves on cases we thought of, not how real people write.

## Security

| Threat | How it is closed |
|---|---|
| A reply gives the agent orders | The model that reads replies has no tools. The model that acts never sees a reply |
| The model invents a fact | The quote must be in the reply and must contain the value, or the claim is dropped |
| The model writes something unsafe | Links, phone numbers, other people's names, wrong values and leading questions are refused, and a standard message goes out |
| Someone guesses a private link | Each link carries a signed token, compared in constant time. It sits after the `#`, and the page sends it in a header, so it is kept out of request addresses |
| Someone opens another organiser's room | Each room has its own key and its own storage |
| Forged Telegram updates | Every update must carry a secret that only Telegram was given |
| Script hidden in a name or reply | Text is only ever rendered as text, under a strict content security policy |
| Someone runs up the bill | Limits per visitor and per link, plus a daily model budget |

A room, with its replies and links, is deleted a day after its change finishes, or a day after it was made if it never starts. Model readings are cached to save calls and are deleted after about a day.

## Tested, and not tested

- **Tested:** time and place matching, reply checks, the ledger, rumour tracing, the rule check, the agent loop against scripted models, and the Telegram request handling. The full demo and rooms for a user's own change were also run by hand on the deployed site with the real models. Telegram was tried only against a mock server.
- **Not tested:** Telegram with a real bot, real students or real events, languages other than English and Hinglish, and more than 40 people in a room.

## Limits

- It can't send WhatsApp messages by itself. That needs Meta's business approval. You send people their link. The live site has no Telegram bot connected.
- It compares up to three details and reads times best.
- The numbers that rank people are set by hand. They decide who is helped first, never who is done.

## Research it draws on

These are simplified versions of the ideas, not reproductions.

- [LLMs Can't Plan, But Can Help Planning in LLM-Modulo Frameworks](https://doi.org/10.48550/arXiv.2402.01817) (2024): models propose, sound checks approve, refusals go back.
- [Defeating Prompt Injections by Design](https://doi.org/10.48550/arXiv.2503.18813) (2025): separate the model that reads untrusted text from the one that acts.
- [Rumors in a Network: Who's the Culprit?](https://doi.org/10.1109/tit.2011.2158885) (2011): rumour centrality, used here to break ties.
- [Field Study in Deploying Restless Multi-Armed Bandits](https://doi.org/10.48550/arXiv.2109.08075) (2021): spending a limited number of calls where they help most.
- [ReAct](https://doi.org/10.48550/arXiv.2210.03629) (2022): act, look at the result, then choose again.

## Built during the hackathon

The idea and a design outline were worked out on 23 December 2026. All the code in this repository was written after the build round opened on 26 December. It uses open-source libraries, listed in [`package.json`](package.json), and no earlier project code.

## Licence

[MIT](LICENSE). Geist, and the Bricolage Grotesque outlines in the 3D sign, are used under the SIL Open Font License.
