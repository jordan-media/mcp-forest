import type p5 from "p5";
import type { ToolName } from "../types";
import { toolColor } from "./palette";

/**
 * A small tree sprouted at a deterministic position on the soil,
 * representing one unique (tool, args) call. Starts dim; brightens with
 * repetition and decays slowly toward an ambient floor.
 */

export type MemoryTree = {
  key: string; // canonical (tool, args) key
  tool: ToolName;
  x: number;
  y: number;
  callCount: number;
  lastSeenAt: number; // ms (perf time when we last saw a call)
  sproutStartedAt: number; // for birth animation
  sproutDoneAt: number;
  seed: number;
  branches: MemBranch[];
};

type MemBranch = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  depth: number;
};

const MAX_HEIGHT = 62;
const BRIGHT_FLOOR = 0.18;

export function buildMemoryTree(
  key: string,
  tool: ToolName,
  x: number,
  y: number,
): MemoryTree {
  const seed = Math.floor(hashSeed(key));
  const branches = growBranches(seed);
  const now = performance.now();
  return {
    key,
    tool,
    x,
    y,
    callCount: 1,
    lastSeenAt: now,
    sproutStartedAt: now,
    sproutDoneAt: now + 900,
    seed,
    branches,
  };
}

export function onMemoryTreeReseen(t: MemoryTree, now: number): void {
  t.callCount += 1;
  t.lastSeenAt = now;
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h;
}

function growBranches(seed: number): MemBranch[] {
  // Saplings have a dominant vertical leader and a handful of short,
  // spindly lateral twigs. Not a fractal broccoli.
  let s = seed;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  const branches: MemBranch[] = [];

  // 1) Main leader — the vertical trunk. A few gentle segments to give
  // it a slight hand-drawn wobble rather than a ruler-straight line.
  const segments = 5;
  const segLen = MAX_HEIGHT / segments;
  let x = 0;
  let y = 0;
  let angle = -Math.PI / 2;
  const nodes: { x: number; y: number }[] = [{ x, y }];
  for (let i = 0; i < segments; i++) {
    angle += (rnd() - 0.5) * 0.12; // tiny sway per segment
    const nx = x + Math.cos(angle) * segLen;
    const ny = y + Math.sin(angle) * segLen;
    branches.push({ x1: x, y1: y, x2: nx, y2: ny, depth: 0 });
    x = nx;
    y = ny;
    nodes.push({ x, y });
  }

  // 2) Lateral twigs — sparse, short, off the upper-middle of the trunk.
  // Skip node 0 (the soil) and the tip (node `segments`).
  for (let i = 1; i < segments; i++) {
    // Not every node gets a twig; thins out near the top.
    const prob = i === segments - 1 ? 0.5 : i >= segments - 2 ? 0.7 : 0.5;
    if (rnd() > prob) continue;

    const side = rnd() < 0.5 ? -1 : 1;
    const twigAngle = angle + side * (0.9 + rnd() * 0.25); // nearly horizontal off the trunk
    const twigLen = segLen * (0.45 + rnd() * 0.35);
    const base = nodes[i];
    const tx = base.x + Math.cos(twigAngle) * twigLen;
    const ty = base.y + Math.sin(twigAngle) * twigLen;
    branches.push({ x1: base.x, y1: base.y, x2: tx, y2: ty, depth: 1 });

    // Optional sub-twig on bigger twigs, very small.
    if (rnd() < 0.35) {
      const subAngle = twigAngle + side * 0.4;
      const subLen = twigLen * 0.55;
      const sx = tx + Math.cos(subAngle) * subLen;
      const sy = ty + Math.sin(subAngle) * subLen;
      branches.push({ x1: tx, y1: ty, x2: sx, y2: sy, depth: 2 });
    }
  }

  return branches;
}

/**
 * Brightness given call count and recency. Returns 0..1.
 * - Each repeat raises a saturating brightness curve.
 * - Over time brightness decays toward a floor (so old trees dim).
 */
export function memoryBrightness(t: MemoryTree, now: number): number {
  const accrual = 1 - Math.exp(-t.callCount * 0.35); // 0..1 saturating
  const sinceLast = now - t.lastSeenAt; // ms
  const recency = Math.exp(-sinceLast / (1000 * 60 * 20)); // 20-min half-life-ish
  const combined = accrual * 0.65 + recency * 0.35;
  return BRIGHT_FLOOR + combined * (1 - BRIGHT_FLOOR);
}

export function drawMemoryTree(p: p5, t: MemoryTree, now: number): void {
  // Birth animation: scale from 0 up to full height.
  let growT = 1;
  if (now < t.sproutDoneAt) {
    const u = (now - t.sproutStartedAt) / (t.sproutDoneAt - t.sproutStartedAt);
    growT = Math.max(0, Math.min(1, u));
    // ease out
    growT = 1 - Math.pow(1 - growT, 2);
  }

  const bright = memoryBrightness(t, now) * growT;
  const [r, g, b] = toolColor(t.tool);

  p.push();
  p.translate(t.x, t.y);

  // Tiny ground glow — this tree's presence on the soil.
  p.noStroke();
  for (let k = 4; k > 0; k--) {
    p.fill(r, g, b, 8 + bright * 20);
    p.ellipse(0, 0, 18 * k, 6 * k);
  }

  // Branches — saplings: thin trunk, wispy twigs.
  for (const br of t.branches) {
    const x1 = br.x1;
    const y1 = br.y1 * growT;
    const x2 = br.x2;
    const y2 = br.y2 * growT;
    // Trunk (depth 0) slightly more solid; twigs noticeably thinner.
    const thickness =
      br.depth === 0 ? 1.1 : br.depth === 1 ? 0.7 : 0.5;
    const alpha = br.depth === 0 ? 70 + bright * 140 : 40 + bright * 110;
    p.stroke(r, g, b, alpha);
    p.strokeWeight(thickness);
    p.line(x1, y1, x2, y2);
  }

  // A single soft bud at the very tip of the leader — a sapling's growing top.
  const tip = t.branches[0] && t.branches.length > 0
    ? t.branches.find((b) => b.depth === 0 && !t.branches.some((o) => o !== b && o.depth === 0 && o.x1 === b.x2 && o.y1 === b.y2))
    : null;
  if (tip) {
    p.noStroke();
    p.fill(r, g, b, 90 + bright * 140);
    p.ellipse(tip.x2, tip.y2 * growT, 2.2, 2.2);
  }

  p.pop();
}
