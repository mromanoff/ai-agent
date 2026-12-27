# AI Agent from Scratch (TypeScript)

A minimal tool-calling AI agent built without an agent framework: an LLM loop, persistent memory, and a few tools, so every moving part stays visible.

> **Credit:** built while working through the Frontend Masters course *Build an AI Agent from Scratch*. The overall structure and the example tools follow the course; the hardening described below is my own addition.

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6) ![OpenAI](https://img.shields.io/badge/OpenAI-gpt--6--luna-412991) ![Zod](https://img.shields.io/badge/Zod-schemas-3068b7)

## How it works

```
user message ─▶ memory (lowdb) ─▶ LLM (gpt-6-luna + tool schemas)
                     ▲                         │
                     │            ┌────────────┴────────────┐
                     │       text answer               tool call
                     │            │                         │
                     │         print & stop        run tool ─▶ save result
                     └──────────────────────────────────────┘
```

1. The user message is appended to the conversation history in `db.json`.
2. The full history plus the tool definitions go to the model. Tool parameter schemas are written in **Zod** and converted with `zodFunction`.
3. If the model answers in text, the agent prints it and stops. If it calls a tool, the agent runs the tool, stores the result as a `tool` message, and loops.

## Tools

| Tool | What it does |
|---|---|
| `generate_image` | Creates an image from a prompt with `gpt-image-2.6-flare` and saves it to `images/` |
| `reddit` | Fetches the latest posts from r/aww |
| `dad_joke` | Fetches a random dad joke |

Adding a tool is a Zod schema, a description and an async function, registered in `src/tools/index.ts` and `src/toolRunner.ts`.

## My additions beyond the course

- **Iteration cap**: the loop stops after 20 steps instead of `while (true)`, so a confused model can't burn API credits indefinitely.
- **Error handling throughout**: clear messages for invalid API keys, rate limits and network failures.
- **Tool failures don't crash the agent**: an error is fed back to the model as the tool result, so it can recover or explain.
- **System prompt** with guardrails (for example, no celebrity names in image prompts) and today's date as context.
- **Tests** for the agent loop, tool runner and tools, using Vitest and a mocked OpenAI client.

## Run it

```bash
npm install
cp .env.example .env    # add OPENAI_API_KEY
npm start -- "tell me a dad joke"
npm start -- "show me the latest post on reddit"
```

Conversation history is kept in `db.json`; delete its contents to start fresh.

OpenAI may ask you to verify your organization before you can use its GPT Image models.

## Test it

```bash
npm test
npm run typecheck
```

The tests make no network calls and need no API key.

## Project structure

```
index.ts            CLI entry: reads the message, runs the agent
src/agent.ts        The agent loop
src/llm.ts          OpenAI call with tool schemas
src/memory.ts       Conversation history (lowdb)
src/toolRunner.ts   Dispatches tool calls
src/tools/          Tool definitions and implementations
src/ui.ts           Terminal spinner and message formatting
```

---

Built by [Michael Romanoff](https://github.com/mromanoff).
