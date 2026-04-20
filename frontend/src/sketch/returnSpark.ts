import type p5 from "p5";
import type { HexCell, HexGrid } from "./hexgrid";

/**
 * A traveling spark that walks a hex path from a mother tree's root to
 * a memory position. Lights each cell it crosses (hex heat -> 1).
 * Fires after `tool_result` and hands off to a memory-tree sprout when
 * it arrives.
 */

export type ReturnSpark = {
  tree: { x: number; baseY: number; color: [number, number, number] };
  path: HexCell[];
  progress: number; // 0..path.length
  speed: number; // cells per ms
  onArrive: () => void;
  done: boolean;
};

export function newReturnSpark(
  tree: { x: number; baseY: number; color: [number, number, number] },
  path: HexCell[],
  onArrive: () => void,
): ReturnSpark {
  return {
    tree,
    path,
    progress: 0,
    speed: 0.012,
    onArrive,
    done: path.length === 0,
  };
}

export function updateReturnSpark(
  s: ReturnSpark,
  _grid: HexGrid,
  dt: number,
): void {
  if (s.done) return;
  s.progress += dt * s.speed;
  const floor = Math.floor(s.progress);
  const idx = Math.min(s.path.length - 1, floor);
  // Heat every cell up to the current index.
  for (let i = 0; i <= idx; i++) s.path[i].heat = 1;
  if (s.progress >= s.path.length - 1) {
    s.done = true;
    s.onArrive();
  }
}

export function drawReturnSpark(p: p5, s: ReturnSpark): void {
  if (s.path.length === 0) return;
  const floor = Math.floor(s.progress);
  const frac = s.progress - floor;
  const a = s.path[Math.min(s.path.length - 1, floor)];
  const b = s.path[Math.min(s.path.length - 1, floor + 1)];
  const x = a.cx + (b.cx - a.cx) * frac;
  const y = a.cy + (b.cy - a.cy) * frac;

  const [r, g, bb] = s.tree.color;
  p.noStroke();
  for (let k = 4; k > 0; k--) {
    p.fill(r, g, bb, 40);
    p.ellipse(x, y, 8 * k, 8 * k);
  }
  p.fill(255, 255, 255, 240);
  p.ellipse(x, y, 4, 4);
}
