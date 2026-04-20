import type p5 from "p5";
import type { Tree } from "./tree";
import { trunkPointAt } from "./tree";

/**
 * A trunk pulse, purely driven by a progress value (0..1).
 *
 * The pulse is rendered at a trunk position matching progress. Progress
 * is computed by the caller from phase timing — this file does no timing
 * of its own. Values map as:
 *   0.0 – 0.45 : rising up the trunk
 *   0.45 – 0.55: burst at canopy (while tool is "working")
 *   0.55 – 1.0 : returning down the trunk
 */

export type Pulse = {
  callId: string;
  tree: Tree;
};

export function newPulse(tree: Tree, callId: string): Pulse {
  return { callId, tree };
}

/** Map phase progress (0..1) -> trunk y progress (0..1) + whether we're bursting. */
function trunkProgressFrom(phase: number): { y: number; bursting: boolean } {
  if (phase < 0.45) return { y: phase / 0.45, bursting: false };
  if (phase < 0.55) return { y: 1, bursting: true };
  return { y: 1 - (phase - 0.55) / 0.45, bursting: false };
}

export function drawPulse(p5i: p5, pulse: Pulse, phaseProgress: number): void {
  const { y, bursting } = trunkProgressFrom(phaseProgress);
  const [r, g, b] = pulse.tree.color;
  const pt = trunkPointAt(pulse.tree, y);

  p5i.noStroke();

  // Trailing spores behind the head.
  const segments = 6;
  for (let i = 0; i < segments; i++) {
    const t = y - (i / segments) * 0.08 * (phaseProgress > 0.55 ? -1 : 1);
    const tt = Math.max(0, Math.min(1, t));
    const pos = trunkPointAt(pulse.tree, tt);
    const alpha = (1 - i / segments) * 100;
    p5i.fill(r, g, b, alpha);
    p5i.ellipse(pos.x, pos.y, 7 - i * 0.6, 7 - i * 0.6);
  }

  // Bright head.
  const headBrightness = bursting ? 255 : 220;
  for (let i = 4; i > 0; i--) {
    p5i.fill(r, g, headBrightness, 40);
    p5i.ellipse(pt.x, pt.y, 10 * i, 10 * i);
  }
  p5i.fill(255, 255, 255, 240);
  p5i.ellipse(pt.x, pt.y, 6, 6);

  if (bursting) {
    const burstPhase = (phaseProgress - 0.45) / 0.1;
    const ringR = 10 + burstPhase * 55;
    p5i.noFill();
    p5i.stroke(r, g, b, 200 * (1 - burstPhase));
    p5i.strokeWeight(2);
    p5i.ellipse(pt.x, pt.y, ringR * 2, ringR * 2);
    p5i.noStroke();
  }
}
