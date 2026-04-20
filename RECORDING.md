# Recording Plan — MCP Forest demo clip

Goal: a 30–45 second clip that communicates *MCP loop → live visualization → persistent memory* to someone scanning a résumé in ten seconds. Usable as a `.mov` on a portfolio site and a `.gif` in the README.

## Pre-flight

- [ ] Backend running with **stdio** transport (`curl http://localhost:8000/health` shows `"transport":"stdio"`).
- [ ] Frontend at http://localhost:5273 loading cleanly (soil + 3 mother trees + ambient moss; no stale saplings).
- [ ] **Wipe the event log for a clean start** (optional but recommended):
      `rm backend/forest.sqlite` — or just don't send prompts before recording.
- [ ] Quit or hide noisy apps (Slack, mail, notifications). Turn on Do Not Disturb.
- [ ] Browser window at a predictable size: **1440 × 900** looks good on most displays; full-screen the browser tab so chrome doesn't dominate.
- [ ] Set macOS menu-bar auto-hide if possible, or crop it out in post.

## The shot list (hit these moments in order)

**Beat 1 — empty forest (2s).** Show the clean canvas. Soil breathing, mother trees idle. This is the "before."

**Beat 2 — first prompt (8s).**
Type or click: *"Roll 3d20 and tell me a quote about code."*
The viewer should see:
- moss-spark lands in the soil
- two tendrils emerge (parallel tool calls)
- two trunks pulse, two canopies twinkle
- two return sparks walk two hex paths
- two saplings sprout in their deterministic positions

**Beat 3 — anti-hallucination demo (8s).**
Click: *"What is the weather in Atlantis?"*
- tendril hits `get_weather`
- canopy twinkle shuts instantly (no fabrication)
- model text on the right panel: "*Atlantis drifts beyond the reach of my instruments…*"
- a sapling still sprouts (memory of the failed lookup)

**Beat 4 — repetition brightens, not duplicates (6s).**
Re-send the roll prompt. Show that the same saplings *brighten* — no new trees. This is the persistence story.

**Beat 5 — final hold (2s).**
Static shot of the populated forest with ambient hex trails. This is the "after."

## Recording on macOS

Two good options:

1. **QuickTime → File → New Screen Recording** → crop to the browser window. Exports `.mov`. Simplest.
2. **`⌘ ⇧ 5`** built-in recorder, same idea, more control over crop.

For a `.gif` (README-friendly):

```bash
# Requires ffmpeg (brew install ffmpeg)
ffmpeg -i input.mov -vf "fps=18,scale=960:-1:flags=lanczos" -loop 0 docs/demo.gif
```

Target file size: < 8 MB. Drop fps to 15 or scale to 800 if it's too big.

## Copy for the cover letter / résumé link

> Live demo: https://github.com/<your-handle>/mcp-forest (README has a 30s clip)
>
> A React + TypeScript dashboard that visualizes a live MCP agent loop.
> Claude drives a Python MCP server over stdio transport; each tool call
> animates through a bioluminescent forest whose memory persists across
> sessions. Demonstrates MCP internals, agentic tool-use, prompt-
> engineering for hallucination reduction, and streaming UI.

## After recording — one commit

```bash
git add docs/demo.gif README.md
git commit -m "add demo clip"
```

## What NOT to show

- The trace panel full of JSON. It's fine to glimpse but don't linger — the forest is the story.
- The Vite dev banner, the browser devtools, or your API key.
- Multiple retries or waiting on Claude's latency. Record once, record clean.
