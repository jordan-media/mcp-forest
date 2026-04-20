import type p5 from "p5";
import { toolColor } from "./palette";

export type Branch = {
  // Start/end in local tree coords (root at 0,0, y grows upward).
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  depth: number;
  length: number;
  angle: number;
  swayPhase: number;
};

export type Tree = {
  toolName: string;
  x: number; // root x in canvas coords
  baseY: number; // root y (floor)
  color: [number, number, number];
  branches: Branch[];
  // Path from root to canopy tip — used to spawn pulses along the trunk.
  trunkPath: { x: number; y: number }[];
  callCount: number; // grows over time, thickens the trunk
};

export function buildTree(
  toolName: string,
  x: number,
  baseY: number,
  seed: number,
): Tree {
  const color = toolColor(toolName);
  const branches: Branch[] = [];
  const trunkPath: { x: number; y: number }[] = [{ x: 0, y: 0 }];

  // Deterministic-ish RNG seeded per tree so layout is stable per session.
  let s = seed;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  const grow = (
    x1: number,
    y1: number,
    angle: number,
    length: number,
    depth: number,
    isTrunk: boolean,
  ): void => {
    if (depth > 5 || length < 4) return;
    const x2 = x1 + Math.cos(angle) * length;
    const y2 = y1 + Math.sin(angle) * length;
    branches.push({
      x1,
      y1,
      x2,
      y2,
      depth,
      length,
      angle,
      swayPhase: rnd() * Math.PI * 2,
    });
    if (isTrunk) trunkPath.push({ x: x2, y: y2 });

    const nextLen = length * (0.68 + rnd() * 0.15);
    const spread = 0.35 + rnd() * 0.25;

    // Trunk continues up; two side branches at each node.
    grow(x2, y2, angle + spread, nextLen, depth + 1, false);
    grow(x2, y2, angle - spread, nextLen, depth + 1, false);
    if (depth < 4) {
      grow(x2, y2, angle + (rnd() - 0.5) * 0.15, nextLen * 1.02, depth + 1, isTrunk);
    }
  };

  // Start trunk pointing up (negative y in screen coords).
  grow(0, 0, -Math.PI / 2, 90, 0, true);

  return {
    toolName,
    x,
    baseY,
    color,
    branches,
    trunkPath,
    callCount: 0,
  };
}

export function drawTree(
  p: p5,
  tree: Tree,
  time: number,
  glow: number, // 0..1, brightens on recent activity
): void {
  const [r, g, b] = tree.color;
  p.push();
  p.translate(tree.x, tree.baseY);

  // Ground glow — a soft pool at the root.
  p.noStroke();
  for (let i = 4; i > 0; i--) {
    p.fill(r, g, b, 6 + glow * 10);
    p.ellipse(0, 0, 70 * i, 18 * i);
  }

  // Branches — depth controls thickness and brightness.
  for (const b of tree.branches) {
    const sway = Math.sin(time * 0.0006 + b.swayPhase) * (b.depth + 1) * 0.6;
    const x2 = b.x2 + sway;
    const y2 = b.y2;
    const thickness = Math.max(0.4, 5 - b.depth * 0.9) +
      Math.min(3, tree.callCount * 0.04);
    const alpha = 40 + (5 - b.depth) * 20 + glow * 80;
    p.stroke(r, g, b.depth === 0 ? b : b, alpha);
    // ^ tiny trick: p5 overloads stroke; here we explicitly pass RGB+alpha.
    p.stroke(r, g, b.depth === 0 ? 255 : 220, alpha);
    p.strokeWeight(thickness);
    p.line(b.x1, b.y1, x2, y2);

    // Leaf nodes glow as little points.
    if (b.depth >= 3) {
      p.noStroke();
      const glowAlpha = 60 + glow * 160;
      p.fill(r, g, 255, glowAlpha);
      p.ellipse(x2, y2, 3 + glow * 4, 3 + glow * 4);
    }
  }

  p.pop();
}

// Map a progress value (0..1) to a world-space point along the trunk path.
export function trunkPointAt(tree: Tree, progress: number): { x: number; y: number } {
  const path = tree.trunkPath;
  if (path.length === 0) return { x: tree.x, y: tree.baseY };
  const t = Math.max(0, Math.min(1, progress));
  const f = t * (path.length - 1);
  const i = Math.floor(f);
  const frac = f - i;
  const a = path[i];
  const bIdx = Math.min(path.length - 1, i + 1);
  const bPt = path[bIdx];
  return {
    x: tree.x + a.x + (bPt.x - a.x) * frac,
    y: tree.baseY + a.y + (bPt.y - a.y) * frac,
  };
}
