# MCP Forest — Build Plan

A React + TypeScript dashboard that visualizes a live agentic loop. Claude calls a Python MCP server, and every tool invocation animates as a pulse of light traveling through a bioluminescent forest. The forest persists and grows over time.

**Resume framing:** *React + TypeScript dashboard visualizing a live agentic loop — Claude API calls a Python MCP server, each tool invocation animates through a bioluminescent forest in real time. Demonstrates MCP protocol internals, agentic tool-use, prompt engineering, and streaming UI.*

---

## 1. Goals

**Primary (resume-driving):**
- Demonstrate ReactJS + TypeScript proficiency
- Demonstrate MCP protocol understanding (server-side, client-side, transport)
- Demonstrate agentic workflow with Claude API (tool choice, multi-turn loop)
- Demonstrate prompt engineering awareness (visible system prompt, hallucination guards)
- Demonstrate UI/UX aesthetic sense (teamLab-inspired generative visual)

**Secondary (learning):**
- Understand MCP internals end-to-end
- Practice streaming UI (WebSocket, event-driven React state)
- Practice generative/organic canvas animation

**Non-goals:**
- Production-grade auth, deploy, multi-user
- Supporting arbitrary external MCP servers (own server only, for scope)
- 3D (explicitly 2D canvas)

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Browser (React + TS + Vite + Tailwind)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │ PromptPanel  │  │ Forest (p5)  │  │ TracePanel       │   │
│  │ user input + │  │ canvas anim  │  │ tool choices,    │   │
│  │ system prompt│  │ of MCP loop  │  │ reasoning, logs  │   │
│  └──────┬───────┘  └──────▲───────┘  └────────▲─────────┘   │
│         │                 │                   │             │
│         │        WebSocket event stream       │             │
└─────────┼─────────────────┼───────────────────┼─────────────┘
          │                 │                   │
          ▼                 │                   │
┌─────────────────────────────────────────────────────────────┐
│  Backend (Python + FastAPI)                                 │
│                                                             │
│  POST /chat  ──► Agent loop ──► Claude API                  │
│                     │                                       │
│                     ▼                                       │
│              MCP client (in-process)                        │
│                     │                                       │
│                     ▼                                       │
│              MCP server (stdio or in-process)               │
│                │    │     │                                 │
│                ▼    ▼     ▼                                 │
│              tool  tool  tool    (roll_dice, get_weather…)  │
│                                                             │
│  All events ──► event bus ──► WebSocket ──► SQLite          │
└─────────────────────────────────────────────────────────────┘
```

**Key decision — transport:** Start with the MCP server in-process (Python imports both the server and a client, skipping stdio) to cut complexity. Swap to stdio/subprocess in a later phase once the loop works, since stdio transport is a real part of the learning goal.

---

## 3. Tech Stack

**Frontend**
- React 18 + TypeScript + Vite
- Tailwind CSS (utility styling, dark theme)
- p5.js via ref-based React wrapper (keeps React idiomatic; `react-p5` is unmaintained)
- Zustand for event-stream state (simpler than Redux for this scope)
- Native `WebSocket` API (no extra lib needed)

**Backend**
- Python 3.11+
- `mcp` official Python SDK (server + client)
- `anthropic` SDK (Claude API)
- FastAPI + `uvicorn` (HTTP + WebSocket)
- SQLite via stdlib `sqlite3`
- `python-dotenv` for `ANTHROPIC_API_KEY`

**Model:** `claude-sonnet-4-6` by default (good tool-use, fast). Allow switching to Opus for richer traces.

---

## 4. Repo Layout

```
mcp-forest/
├── PLAN.md                 ← this file
├── README.md               ← setup + run instructions
├── .env.example
├── backend/
│   ├── pyproject.toml
│   ├── mcp_forest/
│   │   ├── __init__.py
│   │   ├── mcp_server.py   ← MCP server, defines tools
│   │   ├── tools.py        ← tool implementations (pure fns)
│   │   ├── agent.py        ← Claude loop, tool dispatch
│   │   ├── events.py       ← event bus + SQLite log
│   │   ├── api.py          ← FastAPI app, /chat + /ws
│   │   └── prompts.py      ← system prompt, anti-hallucination guards
│   └── tests/
│       └── test_tools.py
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── store.ts            ← Zustand event store
│       ├── ws.ts               ← WebSocket client
│       ├── types.ts            ← Event, Tool, TraceStep types
│       ├── components/
│       │   ├── PromptPanel.tsx
│       │   ├── Forest.tsx      ← p5 sketch in React
│       │   ├── TracePanel.tsx
│       │   └── Header.tsx
│       └── sketch/
│           ├── forest.ts       ← p5 sketch logic (trees, pulses)
│           ├── tree.ts         ← Tree class
│           └── pulse.ts        ← Pulse particle
└── scripts/
    └── seed_events.py      ← replay fake events for visual tuning
```

---

## 5. Event Schema

Every interesting moment emits an event, ordered by monotonic id. These drive both the UI and the SQLite log.

```ts
type Event =
  | { id: number; t: number; kind: "user_prompt"; text: string }
  | { id: number; t: number; kind: "llm_thinking"; text?: string }
  | { id: number; t: number; kind: "tool_call"; tool: string; args: object; callId: string }
  | { id: number; t: number; kind: "tool_result"; callId: string; result: unknown; ms: number }
  | { id: number; t: number; kind: "llm_text"; text: string }
  | { id: number; t: number; kind: "turn_end"; reason: "stop" | "tool_use" | "error" }
  | { id: number; t: number; kind: "error"; where: string; message: string };
```

The `callId` links `tool_call` ↔ `tool_result`, which is what drives the pulse round-trip in the forest.

---

## 6. Toy Tools (V1)

Chosen so each feels visually distinct and produces interesting traces.

1. **`roll_dice(sides: int, count: int)`** — returns list of ints. Fast, deterministic-ish.
2. **`get_weather(city: str)`** — mocked (no real API), returns `{temp_c, condition}`. Demonstrates "model should not fabricate; tool is source of truth."
3. **`fetch_quote(topic?: str)`** — returns a quote from a small hard-coded list. Narrative flavor.
4. **`remember(key: str, value: string)`** / **`recall(key: str)`** — tiny SQLite-backed memory. Pair of tools makes the agent loop more interesting.

Each tool is a tree in the forest. Each call is a pulse on that tree's trunk.

---

## 7. System Prompt & Hallucination Guards

Stored in `backend/mcp_forest/prompts.py`, displayed in the UI (PromptPanel) so the prompt-engineering angle is visible.

- Explicit instruction: "If you do not have a tool or data to answer, say so — do not invent."
- Tool descriptions include input/output examples.
- `get_weather` prompt clarifies that weather is ONLY available via the tool, never from training data.
- After each tool result, require the model to cite which call produced the answer (surfaces in TracePanel).

---

## 8. Visual Design — the Forest

**Canvas:** full-viewport, dark navy/black background, subtle noise texture.

**Trees (one per tool):**
- Trunk drawn with curved, hand-drawn L-system-ish branching
- Color palette per tool (cool blues/greens/teals/violets, bioluminescent)
- Idle: slow sway (Perlin noise on branch angle), faint ambient glow
- Trunk thickness = total call count (grows over time, persisted)
- Leaf density = recent call rate

**Pulse (per tool call):**
- On `tool_call`: a bright particle spawns at forest floor, travels up trunk to the canopy
- On `tool_result`: a softer return pulse travels back down, bursts at the root
- Particle color = tool color; latency (ms) = trail length

**Ambient layer:**
- Floating spores/fireflies drifting across canvas (teamLab flavor)
- On `llm_text`, soft ripples wash across the canvas
- On `error`, a red flicker at the affected tree

**Persistence:** on load, rehydrate from SQLite so trees already reflect historical usage.

---

## 9. Build Order (Phased, each phase runnable)

Each phase ends at a demoable state. I'll mark whether it depends on the Anthropic API key.

### Phase 0 — Scaffolding (no key needed)
- Create repo layout, `.gitignore`, `README`, `.env.example`
- Backend: `pyproject.toml`, minimal FastAPI `/health` endpoint
- Frontend: Vite + React + TS + Tailwind boilerplate, "Hello forest" page
- **Demo:** both servers run; frontend loads, hits backend `/health`.

### Phase 1 — Tools + MCP server (no key needed)
- Implement `tools.py` (pure functions)
- Wrap in `mcp_server.py` using the MCP Python SDK
- Unit-test tools
- **Demo:** MCP inspector (or a small script) calls each tool.

### Phase 2 — In-process agent loop (needs key)
- `agent.py`: takes a user prompt, sends to Claude with tool schemas, dispatches tool calls locally, returns final text
- CLI entrypoint to test without UI
- **Demo:** `python -m mcp_forest.agent "roll 3d6 and tell me a quote"` runs the full loop in terminal.

### Phase 3 — Event bus + WebSocket
- `events.py`: in-memory pub/sub + SQLite writer
- `api.py`: `POST /chat` triggers agent; `/ws` streams events
- **Demo:** `curl` POST triggers a loop; a second terminal with `websocat` sees the events stream.

### Phase 4 — Frontend wiring
- Zustand store, WebSocket client
- PromptPanel sends prompts, renders event list as plain text
- TracePanel shows tool calls + results
- **Demo:** type prompt, see agent events appear live in the browser (no forest yet).

### Phase 5 — The forest (the payoff)
- `sketch/forest.ts`: p5 canvas with N trees, idle sway, ambient spores
- Connect event store → sketch: `tool_call` spawns a pulse, `tool_result` returns it
- **Demo:** prompts cause visible pulses through the correct tree.

### Phase 6 — Polish
- Thickness/density react to historical counts (read from SQLite on load)
- Error flicker, ripples on `llm_text`
- Palette + glow tuning (this is where it earns the "whoa")
- Replay script to tune visuals without burning API calls
- **Demo:** the one you show off.

### Phase 7 — Stretch (for resume depth)
- Swap MCP transport to stdio/subprocess so it's a "real" MCP server
- Add one external MCP server (e.g., filesystem) as a second connection
- Record a 30s screen-capture for the resume/portfolio link

---

## 10. Prompt-Engineering Surface Area (visible in UI)

The JD calls out prompt engineering and hallucination reduction. To make this legible on the resume:

- System prompt is editable in the PromptPanel (with a "reset" button)
- TracePanel shows, per tool call: the model's stated reason (from a structured `<reason>` tag we ask for), the tool + args, the result, and a diff-style "how the final answer used this result"
- Toggle: "strict mode" adds anti-hallucination constraints; you can demo the difference live

---

## 11. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| p5 + React lifecycle bugs | ref-based wrapper, single `new p5()` in `useEffect`, cleanup on unmount |
| WebSocket reconnect churn | simple exponential backoff; events have ids so client can resume |
| API cost during visual tuning | `seed_events.py` replays canned events without calling Claude |
| MCP SDK API churn | pin versions; keep a thin adapter layer around the SDK |
| Scope creep into 3D / too many tools | hard-cap at 4 tools for V1; 2D only |

---

## 12. Definition of Done (V1)

- `README` has 3-command setup: install backend, install frontend, run
- All 4 tools work; agent completes a multi-tool prompt end-to-end
- Forest animates live during a session; persists across restarts
- Prompt + trace panels visible and useful
- 30-second screen recording suitable for portfolio
- Code is clean enough to link from resume without embarrassment

---

## 13. Open Questions (decide as we go)

- Multiple forests per session or one shared forest? → **one shared**, simpler and more teamLab-ish
- Should the user see raw JSON or only prose? → **both, toggle in TracePanel**
- Do we ship a hosted demo or just local? → **local first**; hosted is stretch
