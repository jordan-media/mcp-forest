# MCP Forest

> A React + TypeScript dashboard that visualizes a live agentic loop.
> Claude calls a Python MCP server (over real stdio transport), and every
> tool invocation animates as a pulse of light traveling through a
> bioluminescent forest whose shape persists and grows across sessions.

Built as a learning project / portfolio piece. Demonstrates MCP
protocol internals, agentic tool-use, prompt engineering for
hallucination reduction, and event-driven streaming UI.

![screenshot placeholder — add a gif here once recorded](./docs/screenshot.png)

## Why this exists

Most demos of the [Model Context Protocol](https://modelcontextprotocol.io/)
show a terminal printing JSON. That doesn't let you *see* the shape of
a turn — which tool was picked, how long the model was thinking, what
persisted. MCP Forest renders each phase of a turn as a distinct visual
beat, so the loop becomes legible at a glance.

## Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│  Browser  (React + TypeScript + Vite + Tailwind + p5.js)             │
│                                                                      │
│   PromptPanel  ──POST /chat──▶         Forest (p5 canvas)            │
│        │                                     ▲                       │
│        │                                     │                       │
│        │                ┌────── WebSocket ───┤                       │
│        │                │  event stream      │                       │
│        │                │                    │                       │
└────────┼────────────────┼────────────────────┼───────────────────────┘
         │                │                    │
         ▼                │                    │
┌──────────────────────────────────────────────────────────────────────┐
│  Backend  (FastAPI on :8000)                                         │
│                                                                      │
│   POST /chat  ──▶  agent_stdio.run()  ──▶  Anthropic (Claude) API    │
│                         │                                            │
│                         │ tool_use                                   │
│                         ▼                                            │
│                   MCP ClientSession                                  │
│                         │ stdio                                      │
│                         ▼                                            │
│   ╔═══════════════════════════════════════╗                          │
│   ║ subprocess: python -m mcp_forest.mcp_server  ║                   │
│   ║   FastMCP server (stdio transport)    ║                          │
│   ║   tools: roll_dice, get_weather,      ║                          │
│   ║          fetch_quote                  ║                          │
│   ╚═══════════════════════════════════════╝                          │
│                                                                      │
│   All events ──▶ EventBus ──▶ SQLite (persist) + WebSocket (live)   │
└──────────────────────────────────────────────────────────────────────┘
```

Every event crossing the bus drives a specific visual phase:

| Event | Visual |
|---|---|
| `user_prompt` | Moss-spark lands on the soil, continuous glow while Claude thinks |
| `tool_call` | Tendril of light arcs from soil-spark to the chosen mother tree's root |
| `tool_call → tool_result` (open phase) | Trunk pulse rises, canopy twinkles |
| `tool_result` | Return spark traverses a hex-mycelium trail across the soil |
| (return spark arrives) | A memory sapling sprouts — or, if this exact `(tool, args)` has been called before, the existing sapling brightens |
| `llm_text` | Wide soil exhale — the brain synthesizing |
| `error` | Red flash at the offending tree's root |

Every animation is **anchored to real event intervals**, not hardcoded
wall-clock durations, with a 250ms readable floor so sub-millisecond
tool calls still flash. A slow 3-second tool call makes the trunk pulse
take 3 seconds; a sub-ms one snaps through the floor.

## Hallucination reduction

Three techniques working together:

1. **Structured tool output carries an uncertainty signal.**
   `get_weather("Atlantis")` returns `{"available": false, "note": "..."}`
   instead of fabricating a temperature.
2. **System prompt forbids guessing.**
   Explicit rule: if no tool can answer, say "I don't know."
3. **Tool descriptions name the boundary.**
   `get_weather`'s description tells the model the fixture is the only
   source of truth for weather.

Demo: ask *"What is the weather in Atlantis?"* The model calls the
tool, sees `available: false`, and refuses to invent data.

## Project structure

```
mcp-forest/
├── PLAN.md                   design doc, phase-by-phase build order
├── PHASE6.md                 the semantic redesign that shipped last
├── backend/
│   └── mcp_forest/
│       ├── mcp_server.py     FastMCP server (stdio)
│       ├── tools.py          pure tool fns — trivially testable
│       ├── agent.py          in-process variant (reference)
│       ├── agent_stdio.py    real stdio-transport agent (default)
│       ├── prompts.py        system prompt + schema adapter
│       ├── events.py         event bus + SQLite persistence
│       └── api.py            FastAPI + WebSocket
└── frontend/
    └── src/
        ├── App.tsx
        ├── components/       PromptPanel, Forest (p5 host), TracePanel
        ├── sketch/           p5 modules (phase, pulse, tendril, tree,
        │                     soil, hexgrid, memoryTree, memoryLayout,
        │                     returnSpark, twinkle, palette)
        ├── store.ts          Zustand event store
        └── ws.ts             WebSocket client with reconnect
```

## Running locally

Requires **Python 3.11+** and **Node 20+**.

```bash
# 1. env
cp .env.example .env
# edit .env and paste a real ANTHROPIC_API_KEY

# 2. backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
uvicorn mcp_forest.api:app --reload --port 8000

# 3. frontend (new terminal)
cd frontend
npm install
npm run dev
```

Open http://localhost:5273.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | Required. From https://console.anthropic.com/ |
| `MCP_FOREST_MODEL` | `claude-sonnet-4-6` | Claude model id |
| `MCP_FOREST_TRANSPORT` | `stdio` | Set to `inproc` to use the in-process agent variant (debug) |
| `MCP_FOREST_DB` | `./forest.sqlite` | Path to the event log |

## Tests

```bash
cd backend
pytest -q
```

## License

MIT — see [LICENSE](./LICENSE).
