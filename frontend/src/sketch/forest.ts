import type p5 from "p5";
import { KNOWN_TOOLS, type Event } from "../types";
import { buildTree, drawTree, type Tree } from "./tree";
import { drawPulse, newPulse, type Pulse } from "./pulse";
import { drawTendril, newTendril, type Tendril } from "./tendril";
import {
  drawSparks,
  spawnCanopySparks,
  updateSparks,
  type Spark,
} from "./twinkle";
import {
  buildSoil,
  drawSoil,
  spawnSoilPulse,
  type Soil,
  type SoilPulse,
} from "./soil";
import {
  buildHexGrid,
  cellAt,
  decayHeat,
  drawHexGrid,
  pathBetween,
  type HexGrid,
} from "./hexgrid";
import { memoryPosition } from "./memoryLayout";
import {
  drawReturnSpark,
  newReturnSpark,
  updateReturnSpark,
  type ReturnSpark,
} from "./returnSpark";
import {
  buildMemoryTree,
  drawMemoryTree,
  onMemoryTreeReseen,
  type MemoryTree,
} from "./memoryTree";
import { canonicalArgsKey } from "./memoryLayout";
import type { ToolName } from "../types";
import { closePhase, isDone, isOpen, newPhase, progress, type Phase } from "./phase";

export type ForestHandle = {
  pushEvent: (ev: Event) => void;
  rehydrate: (events: Event[]) => void;
  flashPrompt: (text: string) => void;
  resize: (w: number, h: number) => void;
  destroy: () => void;
};

type Spore = { x: number; y: number; vx: number; vy: number; life: number };

/**
 * A thinking phase represents the interval between a user prompt and the
 * first tool_call (or llm_text if there's no tool). While open, the soil
 * glows continuously at the prompt's x position.
 */
type Thinking = {
  x: number;
  phase: Phase;
};

/**
 * A working phase represents one tool_call -> tool_result interval.
 * Drives the tendril, trunk pulse, and canopy twinkle.
 */
type Working = {
  callId: string;
  tool: string;
  args: Record<string, unknown>;
  tree: Tree;
  fromX: number; // soil x where the prompt landed
  phase: Phase;
  tendril: Tendril;
  pulse: Pulse;
  // After the working phase closes, we schedule the memory sprout.
  memorySprouted: boolean;
};

export function createForest(
  p: p5,
  container: HTMLElement,
): ForestHandle {
  let width = container.clientWidth;
  let height = container.clientHeight;

  let trees: Tree[] = [];
  let soil: Soil = buildSoil(width, height);
  let hexGrid: HexGrid = buildHexGrid(width, soil.topY, height);
  let soilActivity = 0;
  let lastPromptPulse: SoilPulse | null = null;
  let lastOptimisticPromptAt = 0;

  let thinking: Thinking | null = null;
  const workings: Working[] = [];
  const returnSparks: ReturnSpark[] = [];
  const memoryTrees = new Map<string, MemoryTree>();
  const spores: Spore[] = [];
  const sparks: Spark[] = [];
  const seenEventIds = new Set<number>();

  const TOOL_ORDER = [...KNOWN_TOOLS];

  const promptX = (text: string): number => {
    const hash = [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
    return soil.width * (0.18 + (Math.abs(hash) % 1000) / 1000 * 0.64);
  };

  const layoutTrees = (): void => {
    const baseY = soil.topY;
    const margin = 140;
    const usable = width - margin * 2;
    const gap = TOOL_ORDER.length > 1 ? usable / (TOOL_ORDER.length - 1) : 0;
    trees = TOOL_ORDER.map((name, i) => {
      const x = margin + gap * i;
      const prev = trees.find((t) => t.toolName === name);
      const t = buildTree(name, x, baseY, 17 + i * 37);
      t.callCount = prev?.callCount ?? 0;
      return t;
    });
  };

  layoutTrees();

  for (let i = 0; i < 60; i++) {
    spores.push({
      x: Math.random() * width,
      y: Math.random() * soil.topY,
      vx: (Math.random() - 0.5) * 0.2,
      vy: -Math.random() * 0.15 - 0.05,
      life: Math.random(),
    });
  }

  let lastFrameT = performance.now();

  const findTree = (name: string): Tree | undefined =>
    trees.find((t) => t.toolName === name);

  const handleEvent = (ev: Event): void => {
    if (seenEventIds.has(ev.id)) return;
    seenEventIds.add(ev.id);
    const now = performance.now();

    if (ev.kind === "user_prompt") {
      const x = promptX(ev.text);
      const dedupe =
        lastOptimisticPromptAt > 0 &&
        now - lastOptimisticPromptAt < 800 &&
        lastPromptPulse &&
        Math.abs(lastPromptPulse.x - x) < 4;
      if (!dedupe) {
        lastPromptPulse = spawnSoilPulse(soil, x, 1);
        thinking = { x, phase: newPhase(now) };
      }
      soilActivity = 1;
    } else if (ev.kind === "tool_call") {
      const tree = findTree(ev.tool);
      if (!tree) return;
      tree.callCount += 1;

      // Close the thinking phase — the brain has decided.
      if (thinking && isOpen(thinking.phase)) closePhase(thinking.phase, now);

      const fromX = thinking?.x ?? lastPromptPulse?.x ?? soil.width / 2;
      const fromY = soil.topY;

      workings.push({
        callId: ev.callId,
        tool: ev.tool,
        args: ev.args,
        tree,
        fromX,
        phase: newPhase(now),
        tendril: newTendril(fromX, fromY, tree),
        pulse: newPulse(tree, ev.callId),
        memorySprouted: false,
      });
    } else if (ev.kind === "tool_result") {
      const w = workings.find((x) => x.callId === ev.callId);
      if (w) closePhase(w.phase, now);
    } else if (ev.kind === "error") {
      const maybeTool = ev.where.startsWith("tool:") ? ev.where.slice(5) : null;
      if (maybeTool) {
        const tree = findTree(maybeTool);
        if (tree) {
          spawnSoilPulse(soil, tree.x, 0.9, {
            lifeMs: 1400,
            color: [255, 90, 90],
            ringReach: 110,
          });
        }
      }
    } else if (ev.kind === "llm_text") {
      spawnSoilPulse(soil, soil.width / 2, 0.55, {
        lifeMs: 2600,
        ringReach: soil.width * 0.5,
      });
    }
  };

  const render = (): void => {
    const now = performance.now();
    const dt = now - lastFrameT;
    lastFrameT = now;

    // Sky.
    p.noStroke();
    for (let y = 0; y < soil.topY; y += 8) {
      const t = y / soil.topY;
      p.fill(5 + t * 6, 7 + t * 10, 13 + t * 22);
      p.rect(0, y, width, 8);
    }

    soilActivity = Math.max(0, soilActivity - dt * 0.0005);

    // While thinking is open, the soil glows continuously at the prompt x.
    if (thinking) {
      if (isOpen(thinking.phase)) {
        soilActivity = Math.max(soilActivity, 0.9);
      } else if (isDone(thinking.phase, now)) {
        thinking = null;
      }
    }

    // Spores.
    for (const s of spores) {
      s.x += s.vx;
      s.y += s.vy;
      s.life -= dt * 0.0002;
      if (s.y < 0 || s.life <= 0 || s.x < 0 || s.x > width) {
        s.x = Math.random() * width;
        s.y = soil.topY + Math.random() * 30;
        s.vx = (Math.random() - 0.5) * 0.2;
        s.vy = -Math.random() * 0.15 - 0.05;
        s.life = 1;
      }
      p.noStroke();
      p.fill(180, 220, 255, 60 * Math.max(0, s.life));
      p.ellipse(s.x, s.y, 2, 2);
    }

    // Mother trees. Glow derives from whether any working phase is open for this tool.
    for (const tree of trees) {
      const active = workings.some(
        (w) => w.tree === tree && (isOpen(w.phase) || !isDone(w.phase, now)),
      );
      const glow = active ? 0.9 : 0;
      drawTree(p, tree, now, glow);
    }

    // Soil (foreground).
    drawSoil(p, soil, now, soilActivity, dt);

    // Hex trails on the soil.
    decayHeat(hexGrid, dt);
    drawHexGrid(p, hexGrid);

    // Memory trees.
    for (const mt of memoryTrees.values()) {
      drawMemoryTree(p, mt, now);
    }

    // Working phases: tendril + pulse + twinkle + return spark on close.
    for (let i = workings.length - 1; i >= 0; i--) {
      const w = workings[i];
      const phaseDone = isDone(w.phase, now);
      const prog = progress(w.phase, now);

      // Tendril progress: 0..1 over the first ~30% of the phase.
      const tendrilProg = Math.min(1, prog / 0.3);
      drawTendril(p, w.tendril, tendrilProg);

      // Trunk pulse starts at 20% and runs through the phase.
      if (prog > 0.2) {
        const pulseProg = Math.min(1, (prog - 0.2) / 0.8);
        drawPulse(p, w.pulse, pulseProg);
      }

      // Canopy twinkle: emit while the phase is open and progress is
      // beyond the trunk-rise point (pulse at canopy).
      if (isOpen(w.phase) && prog > 0.4) {
        spawnCanopySparks(w.tree, 2, sparks);
      }

      // When phase is done, spawn the return spark once and schedule memory sprout.
      if (phaseDone && !w.memorySprouted) {
        w.memorySprouted = true;
        const mem = memoryPosition(w.tool, w.args, width, soil.topY, height);
        const start = cellAt(hexGrid, w.tree.x, w.tree.baseY);
        const end = cellAt(hexGrid, mem.x, mem.y);
        if (start && end) {
          const path = pathBetween(hexGrid, start, end);
          returnSparks.push(
            newReturnSpark(
              { x: w.tree.x, baseY: w.tree.baseY, color: w.tree.color },
              path,
              () => {
                const key = canonicalArgsKey(w.tool, w.args);
                const existing = memoryTrees.get(key);
                if (existing) {
                  onMemoryTreeReseen(existing, performance.now());
                } else {
                  memoryTrees.set(
                    key,
                    buildMemoryTree(key, w.tool as ToolName, mem.x, mem.y),
                  );
                }
              },
            ),
          );
        }
      }

      // GC once fully done AND the return spark has left the trunk.
      if (phaseDone && w.memorySprouted) {
        workings.splice(i, 1);
      }
    }

    updateSparks(sparks, dt);
    drawSparks(p, sparks);

    // Return sparks traverse the hex grid.
    for (let i = returnSparks.length - 1; i >= 0; i--) {
      const rs = returnSparks[i];
      updateReturnSpark(rs, hexGrid, dt);
      drawReturnSpark(p, rs);
      if (rs.done) returnSparks.splice(i, 1);
    }

    // Labels (foreground over soil).
    for (const tree of trees) {
      p.noStroke();
      p.fill(180, 220, 200, 110);
      p.textSize(10);
      p.textAlign(p.CENTER);
      p.text(tree.toolName, tree.x, tree.baseY + 22);
    }
  };

  p.setup = () => {
    const canvas = p.createCanvas(width, height);
    canvas.parent(container);
    p.frameRate(60);
  };
  p.draw = render;

  const rehydrate = (events: Event[]): void => {
    const now = performance.now();
    const nowWall = Date.now();
    const argsByCallId = new Map<string, { tool: string; args: Record<string, unknown> }>();
    for (const ev of events) {
      if (ev.kind === "tool_call") {
        seenEventIds.add(ev.id);
        argsByCallId.set(ev.callId, { tool: ev.tool, args: ev.args });
      } else if (ev.kind === "tool_result") {
        seenEventIds.add(ev.id);
        const info = argsByCallId.get(ev.callId);
        if (!info) continue;
        argsByCallId.delete(ev.callId);
        const key = canonicalArgsKey(info.tool, info.args);
        const existing = memoryTrees.get(key);
        const evWall = typeof ev.t === "number" ? ev.t * 1000 : nowWall;
        const perfLastSeen = now - Math.max(0, nowWall - evWall);
        if (existing) {
          existing.callCount += 1;
          existing.lastSeenAt = perfLastSeen;
        } else {
          const mem = memoryPosition(info.tool, info.args, width, soil.topY, height);
          const tree = buildMemoryTree(key, info.tool as ToolName, mem.x, mem.y);
          tree.sproutStartedAt = now - 10_000;
          tree.sproutDoneAt = now - 10_000;
          tree.lastSeenAt = perfLastSeen;
          memoryTrees.set(key, tree);
          const start = cellAt(hexGrid, tree.x, soil.topY);
          const end = cellAt(hexGrid, tree.x, tree.y);
          if (start && end) {
            for (const c of pathBetween(hexGrid, start, end)) {
              c.heat = Math.min(1, c.heat + 0.35);
            }
          }
        }
      } else {
        seenEventIds.add(ev.id);
      }
    }
  };

  const flashPrompt = (text: string): void => {
    const x = promptX(text);
    lastPromptPulse = spawnSoilPulse(soil, x, 1);
    soilActivity = 1;
    lastOptimisticPromptAt = performance.now();
    thinking = { x, phase: newPhase(performance.now()) };
  };

  return {
    pushEvent: handleEvent,
    rehydrate,
    flashPrompt,
    resize: (w, h) => {
      width = w;
      height = h;
      p.resizeCanvas(w, h);
      soil = buildSoil(w, h);
      hexGrid = buildHexGrid(w, soil.topY, h);
      layoutTrees();
    },
    destroy: () => {
      p.remove();
    },
  };
}
