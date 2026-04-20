import type p5 from "p5";
import type { Tree } from "./tree";

/**
 * Tendril of light: an arc from a point on the soil to a mother tree's
 * root. Driven by a progress value supplied by the caller (phase-based
 * timing lives in forest.ts / phase.ts).
 */

export type Tendril = {
  fromX: number;
  fromY: number;
  tree: Tree;
  color: [number, number, number];
};

export function newTendril(
  fromX: number,
  fromY: number,
  tree: Tree,
): Tendril {
  return { fromX, fromY, tree, color: tree.color };
}

export function drawTendril(
  p: p5,
  t: Tendril,
  progress: number,
): void {
  const u = Math.max(0, Math.min(1, progress));
  if (u <= 0) return;
  const [r, g, b] = t.color;

  const ax = t.fromX;
  const ay = t.fromY;
  const bx = t.tree.x;
  const by = t.tree.baseY;
  const cx = (ax + bx) / 2;
  const cy = Math.max(ay, by) + 18;

  p.noFill();
  const segments = 36;
  const tip = Math.min(segments, Math.floor(u * segments) + 1);

  for (let i = 0; i < tip; i++) {
    const s = i / segments;
    const headDist = Math.max(0, tip / segments - s);
    const alpha = 40 + (1 - headDist * 4) * 200;
    const thickness = 1 + (1 - headDist * 3) * 2.4;
    const nextS = (i + 1) / segments;

    const x1 = bez(ax, cx, bx, s);
    const y1 = bez(ay, cy, by, s);
    const x2 = bez(ax, cx, bx, nextS);
    const y2 = bez(ay, cy, by, nextS);

    p.stroke(r, g, b, Math.max(0, alpha));
    p.strokeWeight(thickness);
    p.line(x1, y1, x2, y2);
  }
  p.noStroke();

  const hx = bez(ax, cx, bx, u);
  const hy = bez(ay, cy, by, u);
  for (let k = 4; k > 0; k--) {
    p.fill(r, g, b, 40);
    p.ellipse(hx, hy, 10 * k, 10 * k);
  }
  p.fill(255, 255, 255, 220);
  p.ellipse(hx, hy, 5, 5);
}

function bez(a: number, c: number, b: number, u: number): number {
  const m = 1 - u;
  return m * m * a + 2 * m * u * c + u * u * b;
}
