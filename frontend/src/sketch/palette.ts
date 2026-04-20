import { KNOWN_TOOLS, type ToolName } from "../types";

// Bioluminescent palette — one hue per tool. All colors live in HSB-ish
// ranges so we can modulate brightness/alpha consistently in the sketch.
export const TOOL_COLORS: Record<ToolName, [number, number, number]> = {
  roll_dice: [180, 230, 255], // cyan
  get_weather: [150, 255, 210], // mint green
  fetch_quote: [200, 170, 255], // violet
};

export function toolColor(name: string): [number, number, number] {
  if ((KNOWN_TOOLS as readonly string[]).includes(name)) {
    return TOOL_COLORS[name as ToolName];
  }
  // fallback: soft white
  return [200, 220, 255];
}
