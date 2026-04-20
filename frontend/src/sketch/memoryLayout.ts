/**
 * Maps (tool, args) -> a deterministic surface position on the soil.
 * Same call lands on the same spot across sessions — that's what makes
 * returning to the app feel like returning to a grown forest.
 */

export function canonicalArgsKey(tool: string, args: Record<string, unknown>): string {
  const sortedKeys = Object.keys(args).sort();
  const parts: string[] = [];
  for (const k of sortedKeys) {
    const v = args[k];
    const normalized = typeof v === "string" ? v.trim().toLowerCase() : v;
    parts.push(`${k}=${JSON.stringify(normalized)}`);
  }
  return `${tool}|${parts.join("&")}`;
}

/** 32-bit FNV-1a hash — fast and deterministic. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h;
}

/** Position on the soil for a given (tool, args). Stays clear of canvas edges. */
export function memoryPosition(
  tool: string,
  args: Record<string, unknown>,
  width: number,
  soilTopY: number,
  canvasHeight: number,
): { x: number; y: number; key: string } {
  const key = canonicalArgsKey(tool, args);
  const h = hash32(key);
  const marginX = 60;
  const usableX = width - marginX * 2;
  // X is spread across full soil width from the hash's upper bits.
  const x = marginX + ((h >>> 8) % 10000) / 10000 * usableX;
  // Y is placed in the lower half of the soil (keeps the surface band free
  // for tendrils and the breathing pool).
  const soilBand = canvasHeight - soilTopY;
  const usableY = soilBand * 0.55;
  const yOffset = (h % 10000) / 10000 * usableY + soilBand * 0.35;
  return { x, y: soilTopY + yOffset, key };
}
