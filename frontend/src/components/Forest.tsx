import { useEffect, useRef } from "react";
import p5 from "p5";
import { createForest, type ForestHandle } from "../sketch/forest";
import { useEvents } from "../store";
import { forestBridge } from "../forestBridge";
import type { Event } from "../types";

// Temporary: during Phase 6 tuning we want a clean canvas on every load.
// Flip to true to restore silent memory-tree rehydration from /history.
const REHYDRATE_ON_LOAD = false;

export default function Forest() {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<ForestHandle | null>(null);
  const cursorRef = useRef<number>(0);

  // Mount p5 once. Dev-mode StrictMode double-mount is guarded by
  // destroying the previous handle in cleanup.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const instance = new p5((p) => {
      const handle = createForest(p, container);
      if (disposed) {
        handle.destroy();
        return;
      }
      handleRef.current = handle;
      forestBridge.set(handle);

      if (REHYDRATE_ON_LOAD) {
        fetch("http://localhost:8000/history?limit=1000")
          .then((r) => r.json())
          .then((events: Event[]) => {
            if (disposed || !handleRef.current) return;
            handleRef.current.rehydrate(events);
            const maxId = events.reduce((m, e) => Math.max(m, e.id), 0);
            if (maxId > cursorRef.current) cursorRef.current = maxId;
          })
          .catch(() => {
            /* offline or backend down — let live feed drive everything */
          });
      }
    });

    const ro = new ResizeObserver(() => {
      const h = handleRef.current;
      if (!h) return;
      h.resize(container.clientWidth, container.clientHeight);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      ro.disconnect();
      forestBridge.set(null);
      handleRef.current?.destroy();
      handleRef.current = null;
      instance.remove();
    };
  }, []);

  // Feed new events into the sketch. We track an id cursor to avoid
  // re-pushing events on every store update.
  const events = useEvents((s) => s.events);
  useEffect(() => {
    const handle = handleRef.current;
    if (!handle) return;
    for (const ev of events) {
      if (ev.id <= cursorRef.current) continue;
      handle.pushEvent(ev);
      cursorRef.current = ev.id;
    }
  }, [events]);

  return (
    <div
      ref={containerRef}
      className="flex-1 relative bg-forest-bg overflow-hidden"
    />
  );
}
