import type p5 from "p5";
import type { Tree } from "./tree";

/**
 * Canopy twinkle — little sparks that shimmer in the upper branches
 * while a tool is "working." Generic for V1 (same look for every tool,
 * tinted by tool color).
 */

export type Spark = {
  tree: Tree;
  x: number; // canvas coords
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number; // ms
  size: number;
};

/** Collect the leaf tips of a tree (branches at depth >= 3). */
function canopyPoints(tree: Tree): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (const b of tree.branches) {
    if (b.depth >= 3) pts.push({ x: tree.x + b.x2, y: tree.baseY + b.y2 });
  }
  return pts;
}

export function spawnCanopySparks(
  tree: Tree,
  count: number,
  sparks: Spark[],
): void {
  const pts = canopyPoints(tree);
  if (pts.length === 0) return;
  for (let i = 0; i < count; i++) {
    const anchor = pts[Math.floor(Math.random() * pts.length)];
    sparks.push({
      tree,
      x: anchor.x + (Math.random() - 0.5) * 16,
      y: anchor.y + (Math.random() - 0.5) * 16,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -Math.random() * 0.4 - 0.1,
      age: 0,
      life: 240 + Math.random() * 260,
      size: 1.4 + Math.random() * 1.6,
    });
  }
}

export function updateSparks(sparks: Spark[], dt: number): void {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.age += dt;
    s.x += s.vx * dt * 0.06;
    s.y += s.vy * dt * 0.06;
    s.vy += 0.0008 * dt; // tiny gravity so they drift then fall
    if (s.age >= s.life) sparks.splice(i, 1);
  }
}

export function drawSparks(p: p5, sparks: Spark[]): void {
  p.noStroke();
  for (const s of sparks) {
    const t = s.age / s.life;
    const fade = 1 - t;
    const [r, g, b] = s.tree.color;
    // Halo.
    for (let k = 3; k > 0; k--) {
      p.fill(r, g, b, 30 * fade);
      p.ellipse(s.x, s.y, s.size * k * 2.2, s.size * k * 2.2);
    }
    // Core.
    p.fill(255, 255, 255, 220 * fade);
    p.ellipse(s.x, s.y, s.size, s.size);
  }
}
