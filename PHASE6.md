# Phase 6 — The Living Soil

Replaces the earlier "up-then-down pulse" visual with a semantic redesign. The forest now renders the actual flow of an MCP turn: thought → tool → memory.

## Metaphor

- **The mossy soil in the foreground is the brain.** It pulses when thinking, glows when a prompt arrives, and sends tendrils of light up into the mother trees when it decides to use one. Organic, luminous, no hard edges.
- **Mother trees (mid-ground)** are the tools. Rooted in the soil. Their canopies *twinkle* when they are doing their work. For V1: `roll_dice`, `get_weather`, `fetch_quote`.
- **Memory trees (among/between the mother trees)** are past tool calls. Each one represents a unique `(tool, args)` pair. They start dim and brighten with age and repetition. They never disappear.
- **Hex mycelium trails on the soil surface** connect mother trees to their memory trees. Permanent, but decay toward a dim floor so recent paths read brighter.

Zones, foreground-to-background: **soil → trunks → canopies → sky haze**. The soil is in front because the brain is what the viewer should encounter first.

## The flow of a single MCP turn

| Step | Event | Visual |
|---|---|---|
| 1 | `user_prompt` | Patch of moss brightens where the thought lands; a slow soft ripple crosses the soil |
| 2 | (model chooses a tool) | A tendril of light snakes from the glow-patch along the soil, up into the chosen mother tree's roots |
| 3 | `tool_call` | Pulse travels up the trunk into the canopy; canopy begins to **twinkle** (tool-specific flicker) |
| 4 | `tool_result` | Twinkle collapses into a single falling spark that returns down the trunk |
| 5 | (memory write) | Spark exits the root sideways along a hex trail to its memory tree's location; if a memory tree already exists for this `(tool, args)`, it **brightens**; otherwise a new dim sapling **sprouts** there |
| 6 | `llm_text` | The whole soil exhales a slow dim pulse — the brain synthesizing |
| 7 | `turn_end` | Brain glow decays back to ambient |

Errors: instead of a normal return, the spark fizzles at the root in red and the hex trail flashes once, then fades back to the floor.

## Layout

Landscape canvas, three conceptual layers drawn bottom-up:

```
 ───────── sky haze (soft gradient) ─────────
   canopy      canopy       canopy
     |            |            |          ← mother trees (3)
     |            |            |
  roots       roots        roots
 ~~~~~~~~~~ mossy soil (the brain) ~~~~~~~~~~
    . .  memory tree   . .  memory tree
  hex trail ─── hex trail ─── hex trail      ← memory layer lives on the soil
```

Mother trees are evenly spaced across the upper 60% of the canvas. Memory trees scatter across the lower 40% (the soil region), each linked to its mother by a hex trail. Memory trees are noticeably smaller than mother trees — the depth illusion comes from scale and brightness, not Z-order.

## Data model (client-side)

```ts
// A mother tree is one per MCP tool we expose.
type MotherTree = { tool: ToolName; x: number; y: number; ... };

// A memory tree is one per unique (tool, args) we've ever seen.
type MemoryTree = {
  id: string;              // hash of (tool, canonicalized args)
  tool: ToolName;
  args: Record<string, unknown>;
  x: number; y: number;    // location on the soil, derived deterministically from id
  callCount: number;       // times this exact call has been made
  lastSeenAt: number;      // ms since epoch; drives brightness decay
  trailHex: HexCell[];     // path from mother root to this tree (precomputed)
};

// A hex cell lights up when a pulse crosses it; decays toward a dim floor.
type HexCell = { q: number; r: number; heat: number /* 0..1, never below 0.15 */ };
```

Args canonicalization: sort keys, lowercase strings where safe, JSON-stringify, hash. This is what makes "weather in Tokyo" vs "weather in tokyo" land on the same memory.

Memory tree position: derived from the hash so the same call always sprouts in the same place across sessions. Persistence is what makes this matter.

## Persistence

The SQLite events table already records every tool call. On app load we:

1. Replay the last N events (already doing this via `/history`)
2. Aggregate them into the memory tree map on the client before rendering — so returning to the app after a week shows a forest that has grown
3. `lastSeenAt` drives a slow decay of tree brightness; re-asking a question re-brightens

No new backend schema needed in Phase 6. The forest's memory is derived state from the events log.

## Visual language per tool (twinkle vocabulary)

Each tool gets a distinct canopy animation during the "working" window (between `tool_call` and `tool_result`). These are cheap, short, and tool-specific so the viewer can identify what's happening without reading the trace:

- `roll_dice` — canopy flickers with small **numeric sparks** that flash and vanish
- `get_weather` — a **tiny cloud** condenses over the canopy for a beat, then dissipates
- `fetch_quote` — a **paper-leaf** unfurls on one branch, pauses, then drops as the spark returns

All are 2D, all use the tool's palette, all last ~300-600ms.

## Hex trails

- Cells live on the soil region only; grid is precomputed at layout time
- Each cell has a `heat` value that decays toward a floor of `0.15` so the path never fully disappears
- When a spark traverses a trail, each crossed cell's `heat` is set to `1.0`
- Trails accumulate: two paths that share cells share brightness naturally

Floor brightness of `0.15` is the "we've been here before" ambient — a conversation that's used 20 tools fills the soil with soft glow.

## Drop from V1

- `remember` and `recall` tools — the whole forest is memory now, so dedicated kv tools are redundant
- Backend: delete the two tool registrations from `mcp_server.py` and drop them from the MCP schema (the pure functions in `tools.py` can stay — harmless)
- System prompt: drop the "forest's long-term memory" lines so Claude doesn't try to call tools that aren't registered

## What this replaces in Phase 5

- The up-then-down trunk pulse as the primary visual — still happens but is now one beat in a 7-step sequence, not the whole story
- The "per call" callCount thickening of mother trees — replaced by memory-tree proliferation (richer and more spatial)
- The `llm_text` "bump every tree" ripple — replaced by the soil exhaling once

## Build order

Each step ends at a runnable, inspectable state. Keep Phase 5's trace panel open side-by-side while we tune.

1. **Backend: drop `remember` / `recall`** — shrink to 3 tools. Verify `/health` and a smoke chat still work.
2. **Soil layer** — render the mossy foreground: organic gradient, slow low-frequency noise, subtle moss speckle. No events wired yet. This is the "canvas of the brain."
3. **Soil pulse on `user_prompt`** — moss patch brightens; ripple propagates. Pure aesthetics.
4. **Tendril from soil to chosen mother tree on `tool_call`** — replaces the current "pulse appears at root" behavior.
5. **Canopy twinkle vocabulary** — implement the three tool-specific working animations.
6. **Spark return + hex trail** — after `tool_result`, spark exits the root sideways and lights hex cells along its path.
7. **Memory trees** — derive `(tool, args)` map from events, sprout trees on first sighting, brighten on repeat.
8. **Rehydration on load** — on mount, fetch `/history`, aggregate into the memory map, layout silently (no animation) so a returning user sees their accumulated forest.
9. **Polish pass** — palette/glow tuning, soil-exhale on `llm_text`, error-fizz on `error`, decay curves on hex floor and memory brightness.

Each step is 20–60 minutes of work.

## Definition of done

- Loading the app after a prior session shows the memory forest already grown
- A fresh prompt is legible as thought → tool → memory without reading the trace panel
- Re-asking the same question brightens an existing memory tree instead of making a new one
- Hex trails accumulate across a session and persist across reloads
- 30-second screen recording suitable for the resume portfolio link

## Non-goals for Phase 6

- Labels on memory trees (we might add hover-labels later)
- Interactive camera / pan / zoom
- Clustering or spatial logic beyond hashing args to a position
- Any 3D, any WebGL
