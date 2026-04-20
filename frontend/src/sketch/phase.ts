/**
 * Phase: an interval between two MCP events.
 *
 * Every animation that wants to represent a real duration reads from a
 * Phase instead of a hardcoded ms constant. While the phase is open
 * (no `end` yet), progress eases asymptotically toward 0.95 — the
 * visual communicates "still happening" without ever completing.
 * When the end event arrives, progress closes the last 5% quickly.
 */

export const MIN_PHASE_MS = 250; // readable floor
const CLOSE_TIME_MS = 180; // how fast we snap from 0.95 to 1 after end arrives

export type Phase = {
  start: number; // perf.now() at phase start
  end: number | null; // perf.now() at phase end, or null while open
  endedAt: number | null; // for closing animation
};

export function newPhase(now: number): Phase {
  return { start: now, end: null, endedAt: null };
}

export function closePhase(ph: Phase, now: number): void {
  if (ph.end !== null) return;
  // Enforce the readable floor: if the true elapsed time was too fast
  // for a viewer to register, push the logical end out so the viewer
  // sees at least MIN_PHASE_MS of animation.
  const elapsed = now - ph.start;
  if (elapsed < MIN_PHASE_MS) {
    ph.end = ph.start + MIN_PHASE_MS;
  } else {
    ph.end = now;
  }
  ph.endedAt = now;
}

/** 0..1 progress, driven by real time, with asymptotic hold while open. */
export function progress(ph: Phase, now: number): number {
  if (ph.end === null) {
    // Open phase: ease toward 0.95 over a perceived duration of ~1s.
    const t = (now - ph.start) / 1000;
    return 0.95 * (1 - Math.exp(-t));
  }
  if (now < ph.end) {
    // Real interval hasn't finished yet (only possible when we extended
    // to meet the floor). Drive progress linearly to 0.95.
    const t = (now - ph.start) / (ph.end - ph.start);
    return 0.95 * t;
  }
  // Phase has closed. Snap the last 5% quickly.
  const sinceClose = now - ph.end;
  if (sinceClose >= CLOSE_TIME_MS) return 1;
  return 0.95 + 0.05 * (sinceClose / CLOSE_TIME_MS);
}

/** True if the phase has fully finished its closing animation. */
export function isDone(ph: Phase, now: number): boolean {
  return ph.end !== null && now >= ph.end + CLOSE_TIME_MS;
}

/** True while the phase is still waiting for its end event. */
export function isOpen(ph: Phase): boolean {
  return ph.end === null;
}
