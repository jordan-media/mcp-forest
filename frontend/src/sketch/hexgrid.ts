import type p5 from "p5";

/**
 * Flat-top hex grid laid over the soil region. Each cell has a
 * `heat` value (0..1) that rises when traversed and decays toward a
 * dim floor so trails accumulate visibly but never fully vanish.
 */

export const HEX_SIZE = 14; // center-to-corner radius
export const HEAT_FLOOR = 0.06;

export type HexCell = {
  q: number;
  r: number;
  cx: number; // canvas x
  cy: number; // canvas y
  heat: number;
};

export type HexGrid = {
  cells: HexCell[];
  // Key "q,r" -> cell for lookup.
  byKey: Map<string, HexCell>;
  size: number;
  width: number;
  height: number;
  top: number; // only cells with cy >= top are included (inside soil)
};

const key = (q: number, r: number) => `${q},${r}`;

export function buildHexGrid(width: number, soilTopY: number, canvasHeight: number): HexGrid {
  const size = HEX_SIZE;
  const horiz = size * Math.sqrt(3);
  const vert = size * 1.5;

  const cells: HexCell[] = [];
  const byKey = new Map<string, HexCell>();

  // Pad beyond the visible region so bordering cells don't have missing neighbors.
  const cols = Math.ceil(width / horiz) + 2;
  const rows = Math.ceil((canvasHeight - soilTopY) / vert) + 2;

  for (let r = 0; r < rows; r++) {
    for (let q = -1; q < cols; q++) {
      const cx = q * horiz + (r % 2 === 0 ? 0 : horiz / 2);
      const cy = soilTopY + r * vert;
      if (cy < soilTopY - size || cy > canvasHeight + size) continue;
      const cell: HexCell = { q, r, cx, cy, heat: HEAT_FLOOR };
      cells.push(cell);
      byKey.set(key(q, r), cell);
    }
  }

  return { cells, byKey, size, width, height: canvasHeight, top: soilTopY };
}

function axialDistance(aq: number, ar: number, bq: number, br: number): number {
  // Offset -> cube for distance.
  const a = offsetToCube(aq, ar);
  const b = offsetToCube(bq, br);
  return (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z)) / 2;
}

function offsetToCube(q: number, r: number): { x: number; y: number; z: number } {
  const x = q - (r - (r & 1)) / 2;
  const z = r;
  const y = -x - z;
  return { x, y, z };
}

/** Nearest cell to a world coordinate. */
export function cellAt(grid: HexGrid, x: number, y: number): HexCell | null {
  let best: HexCell | null = null;
  let bestD = Infinity;
  // Grid is small (<2000 cells typically); brute force is fine.
  for (const c of grid.cells) {
    const dx = c.cx - x;
    const dy = c.cy - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

/**
 * Straight-ish path between two cells via axial interpolation. Not a true
 * A* — we don't need it, the soil has no obstacles.
 */
export function pathBetween(grid: HexGrid, a: HexCell, b: HexCell): HexCell[] {
  const n = Math.max(1, Math.round(axialDistance(a.q, a.r, b.q, b.r)));
  const path: HexCell[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const lx = a.cx + (b.cx - a.cx) * t;
    const ly = a.cy + (b.cy - a.cy) * t;
    const c = cellAt(grid, lx, ly);
    if (c && (path.length === 0 || path[path.length - 1] !== c)) path.push(c);
  }
  return path;
}

export function decayHeat(grid: HexGrid, dt: number): void {
  const rate = 0.00008; // per ms
  for (const c of grid.cells) {
    if (c.heat > HEAT_FLOOR) {
      c.heat = Math.max(HEAT_FLOOR, c.heat - rate * dt);
    }
  }
}

export function drawHexGrid(p: p5, grid: HexGrid): void {
  // Only render cells whose heat is above ambient-plus-epsilon, plus
  // a very faint ambient layer for everything at the floor.
  p.noFill();
  p.strokeWeight(0.6);
  const size = grid.size;
  for (const c of grid.cells) {
    const h = c.heat;
    // Cell fill only for warmer cells (saves fill calls).
    if (h > HEAT_FLOOR + 0.02) {
      const glow = (h - HEAT_FLOOR) / (1 - HEAT_FLOOR);
      // Fill for hot cells.
      p.noStroke();
      p.fill(120, 220, 180, 45 * glow);
      drawHex(p, c.cx, c.cy, size * 0.92);
    }
    // Outline: effectively invisible at floor, stronger as heat rises.
    const warmth = h - HEAT_FLOOR;
    if (warmth > 0.03) {
      const outlineAlpha = warmth * 180;
      p.noFill();
      p.stroke(100, 200, 160, outlineAlpha);
      drawHex(p, c.cx, c.cy, size);
    }
  }
  p.noStroke();
}

function drawHex(p: p5, cx: number, cy: number, radius: number): void {
  p.beginShape();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6; // pointy-top when + PI/6; flat-top otherwise
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    p.vertex(x, y);
  }
  p.endShape(p.CLOSE);
}
