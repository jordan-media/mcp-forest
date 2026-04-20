import { create } from "zustand";
import type { Event } from "./types";

type Status = "connecting" | "open" | "closed";

type State = {
  events: Event[];
  status: Status;
  lastError: string | null;
  append: (e: Event) => void;
  setStatus: (s: Status) => void;
  setError: (m: string | null) => void;
  clear: () => void;
};

// Keep a generous cap so old events drop out eventually. The canvas can
// maintain its own derived state in later phases.
const MAX_EVENTS = 2000;

export const useEvents = create<State>((set) => ({
  events: [],
  status: "connecting",
  lastError: null,
  append: (e) =>
    set((s) => {
      // Dedupe on id (WebSocket replay + live overlap).
      if (s.events.some((x) => x.id === e.id)) return s;
      const next = [...s.events, e].sort((a, b) => a.id - b.id);
      if (next.length > MAX_EVENTS) next.splice(0, next.length - MAX_EVENTS);
      return { events: next };
    }),
  setStatus: (status) => set({ status }),
  setError: (lastError) => set({ lastError }),
  clear: () => set({ events: [] }),
}));
