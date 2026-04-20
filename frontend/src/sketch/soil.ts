import type p5 from "p5";

/**
 * The soil IS the brain.
 *
 * Rendered as the foreground. Organic mossy surface with low-frequency
 * breathing, flecks of living moss, and a palette of deep greens and
 * luminous moss-light.
 *
 * The soil's top edge is at `topY`; below that is the brain. Above is
 * the sky region where the mother trees live.
 */

export type Soil = {
  topY: number; // y coord of the soil surface
  width: number;
  height: number;
  flecks: Fleck[];
  pulses: SoilPulse[];
};

/**
 * A localized burst on the soil surface. Spawned by events like
 * `user_prompt`. Has a bright core and an expanding ring; both fade.
 */
export type SoilPulse = {
  x: number; // surface x
  age: number; // ms
  lifeMs: number;
  intensity: number; // 0..1 seed intensity
  color?: [number, number, number]; // optional tint override
  ringReach?: number; // max ripple radius in px
};

type Fleck = {
  x: number;
  y: number; // relative to topY (positive = deeper into soil)
  size: number;
  hue: number; // 0..1 biases between moss-green and luminous-teal
  phase: number;
};

export function buildSoil(width: number, height: number): Soil {
  const topY = Math.floor(height * 0.62);
  const soilDepth = height - topY;

  const flecks: Fleck[] = [];
  // Sprinkle moss flecks across the soil surface.
  const count = Math.floor((width * soilDepth) / 900);
  for (let i = 0; i < count; i++) {
    flecks.push({
      x: Math.random() * width,
      y: Math.random() * soilDepth,
      size: 1 + Math.random() * 2.4,
      hue: Math.random(),
      phase: Math.random() * Math.PI * 2,
    });
  }

  return { topY, width, height, flecks, pulses: [] };
}

/** Spawn a soil pulse at a surface x. Returns the pulse so callers can
 *  track it (e.g. to later emit a tendril from its position). */
export function spawnSoilPulse(
  soil: Soil,
  x: number,
  intensity = 1,
  opts: { color?: [number, number, number]; lifeMs?: number; ringReach?: number } = {},
): SoilPulse {
  const pulse: SoilPulse = {
    x: Math.max(30, Math.min(soil.width - 30, x)),
    age: 0,
    lifeMs: opts.lifeMs ?? 2400,
    intensity,
    color: opts.color,
    ringReach: opts.ringReach,
  };
  soil.pulses.push(pulse);
  return pulse;
}

/**
 * Draws the soil. `breath` is a 0..1 slow oscillation (soil always breathes).
 * `activity` is a 0..1 transient: rises during prompts/tool use, decays to 0.
 */
export function drawSoil(
  p: p5,
  soil: Soil,
  now: number,
  activity: number,
  dt: number,
): void {
  const { topY, width, height } = soil;
  const breath = 0.5 + 0.5 * Math.sin(now * 0.00045);

  // Base gradient: deep rich earth up top, darker at bottom, with a
  // faint luminous band right at the surface.
  p.noStroke();
  for (let y = topY; y < height; y += 2) {
    const t = (y - topY) / (height - topY); // 0 at surface, 1 at bottom
    // Base earth color: mossy, deep, slightly blue-green.
    const r = 10 + (1 - t) * 14 + activity * 10;
    const g = 22 + (1 - t) * 36 + activity * 28;
    const b = 18 + (1 - t) * 22 + activity * 14;
    p.fill(r, g, b);
    p.rect(0, y, width, 2);
  }

  // Luminous surface band — the moss is alive at the top.
  for (let i = 0; i < 6; i++) {
    const alpha = 14 + activity * 40 + breath * 8;
    p.fill(60, 170, 130, alpha - i * 2);
    p.rect(0, topY - i * 2, width, 2 + i);
  }

  // Moss flecks: small glowing points that slowly shimmer.
  for (const f of soil.flecks) {
    const life =
      0.35 +
      0.25 * Math.sin(now * 0.0015 + f.phase) +
      activity * 0.4 * (1 - f.y / (height - topY));
    const alpha = Math.max(0, 40 + life * 140);
    // Hue blends between olive-moss and luminous teal.
    const r = 70 + f.hue * 40;
    const g = 150 + (1 - f.hue) * 80;
    const bCh = 90 + f.hue * 80;
    p.fill(r, g, bCh, alpha);
    p.ellipse(f.x, topY + f.y, f.size, f.size);
  }

  // A soft pool of light on the surface tied to breath + activity.
  const poolAlpha = 4 + breath * 6 + activity * 40;
  for (let i = 8; i > 0; i--) {
    p.fill(90, 200, 160, poolAlpha - i * 0.4);
    p.ellipse(width / 2, topY, width * 0.9 * (i / 8), 20 * (i / 8));
  }

  // Soil pulses (brain-spark where intent lands).
  for (let i = soil.pulses.length - 1; i >= 0; i--) {
    const sp = soil.pulses[i];
    sp.age += dt;
    const t = sp.age / sp.lifeMs;
    if (t >= 1) {
      soil.pulses.splice(i, 1);
      continue;
    }

    // Color tint: normal = mossy teal; error = red fizz.
    const tint: [number, number, number] = sp.color ?? [160, 240, 200];
    const ringTint: [number, number, number] = sp.color ?? [120, 220, 180];
    const bloomTint: [number, number, number] = sp.color ?? [70, 200, 150];

    // Bright core at surface — fades fast.
    const coreAlpha = 220 * (1 - t) * sp.intensity;
    for (let r = 5; r > 0; r--) {
      p.fill(tint[0], tint[1], tint[2], coreAlpha / (r * 1.3));
      p.ellipse(sp.x, topY, 12 * r, 4 * r);
    }
    // Expanding ellipse ripple along the surface.
    const ringRadius = 10 + t * (sp.ringReach ?? 180);
    const ringAlpha = 180 * (1 - t) * sp.intensity;
    p.noFill();
    p.stroke(ringTint[0], ringTint[1], ringTint[2], ringAlpha);
    p.strokeWeight(1.2);
    p.ellipse(sp.x, topY, ringRadius * 2, ringRadius * 0.6);
    p.noStroke();

    // Subsurface bloom — makes the moss underneath glow briefly.
    const bloomAlpha = 70 * (1 - t) * sp.intensity;
    for (let r = 6; r > 0; r--) {
      p.fill(bloomTint[0], bloomTint[1], bloomTint[2], bloomAlpha / (r * 1.5));
      p.ellipse(sp.x, topY + 10, 80 * r * (0.4 + t * 0.6), 30 * r);
    }
  }
}
