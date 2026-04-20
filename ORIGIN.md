# Why MCP Forest

## The starting question

The project didn't begin with "build an MCP server." It began with a
smaller, more honest question: *can I build something that teaches me
something, and that someone would stop and look at?*

That question had two parts, and both mattered.

## The first root: learning by building

The Model Context Protocol is new enough that most write-ups are still
"here is the spec" rather than "here is what it feels like to use."
Reading a spec doesn't teach you the shape of a tool call; watching a
curl response doesn't teach you why the transport matters. The only
honest way to learn a protocol is to stand on both sides of it — write
a server, write a client, wire them together, and then break them. So
the first design constraint was **every moving piece must be written
by hand, not imported as a library magic trick.**

That's why the project has:

- A Python MCP server written with the official SDK, exposing real
  tools, running in its own subprocess.
- A Python client that speaks MCP over stdio and dispatches tool calls
  on Claude's behalf.
- A fully hand-rolled agent loop — not `agents.run()` from some SDK,
  but a visible `while` loop that reads `stop_reason`, handles
  `tool_use`, and passes `tool_result` back.
- A FastAPI backend that is a thin, legible shell around the agent.
- A React frontend that does not hide its plumbing.

Nothing is taken on faith. Every event crossing the wire can be
inspected, traced, and explained.

## The second root: teamLab

A few weeks before starting this I was at teamLab Borderless in Tokyo.
The thing that stuck wasn't any specific piece — it was the *posture*
of the work. teamLab installations share three properties:

1. **They are alive.** The visuals don't play; they run. Koi swim,
   flowers bloom, the room breathes.
2. **They respond to you.** Standing near a wall changes what the wall
   does. The viewer is part of the system.
3. **They accumulate.** The painting remembers every brushstroke the
   room has ever received. Returning to the piece, it is not the piece
   you left.

The second I walked out of that exhibit I started thinking: *what
software system deserves a visualization like that?* And the answer
was immediately obvious — an agentic loop. An agent, watching a
conversation, choosing tools, calling them, folding the results back
into a reply, remembering across sessions. That is already the shape
of a living, reactive, accumulating system. It just gets rendered as
JSON.

So the second constraint was **the visualization has to be alive,
reactive, and cumulative — not a dashboard, not a trace viewer.**

## The metaphor we landed on

The first draft was a crude one: a tree per tool, a pulse up the trunk
for each call. Mechanically correct, semantically empty. Every tool
call looked the same as every other tool call.

The revision was the one that actually earned the project its name.
Four distinct things are happening in a single MCP turn, and each
deserves its own visual language:

- **Thinking** — the LLM is reading context, choosing a tool.
- **Working** — the tool is doing something in the world.
- **Returning** — a fact re-enters the system.
- **Remembering** — the system keeps that fact across sessions.

The metaphor the design settled on:

- **The soil is the mind.** Mossy, luminous, foreground. The soil
  pulses when a prompt lands, glows continuously while Claude is
  thinking, and extends tendrils of light up into whichever tool tree
  has been chosen.
- **Mother trees are the tools.** Rooted in the soil, rendered in the
  mid-ground. Their trunks carry pulses; their canopies twinkle while
  the tool is doing its work.
- **Hex trails are the mycelium of memory.** Each returned result
  walks across the soil along a glowing hex path to its resting
  place. Trails accumulate and fade to a dim floor — they never fully
  disappear.
- **Saplings are memories.** Every unique `(tool, args)` call sprouts
  a small tree at a deterministic position. Re-asking the same thing
  doesn't make a new tree; the existing one brightens. Over time,
  the soil fills with saplings — the forest literally grows a memory
  of what it has been asked.

The mapping is not decorative. It is one-to-one with the MCP spec. A
viewer who knows nothing about MCP can still watch a turn happen and
correctly infer: *something arrived, the mind chose this tool, the
tool did its work, the result came back and was filed away.*

## The deeper invariant

The earliest version of the animation was driven by hardcoded
timings. A trunk pulse always took 450ms; a tendril always took
700ms. It looked fine but it was lying. The tool calls were actually
finishing in a millisecond. The soil was pulsing on a 650ms loop
regardless of whether the model was still thinking.

The insight that fixed it: **every animation should be anchored to a
real event interval, not a wall-clock guess.** A slow tool call makes
the trunk pulse long. A fast one makes it snap through the 250ms
readable floor. The soil glows for exactly as long as Claude takes to
pick a tool — no more, no less. Nothing is faking a duration.

That invariant is what earns the word *live*. Any other timing choice
would make the visualization decorative instead of diagnostic.

## What this project is, in one sentence

> A teamLab-grade visualization of a learning experiment: a
> hand-built Model Context Protocol agent whose behavior is not
> explained in a README — it is shown, in real time, as a living
> forest that remembers.

## What this project is not

It is not a product. It is not a framework. It is not a general-purpose
MCP monitoring tool. Other MCP servers could be plugged in with some
work, but the sapling metaphor is tuned to the specific shape of a
turn — it would degrade as a generic trace viewer.

It is, very specifically, one person's attempt to understand a new
protocol by rendering it at human scale.
