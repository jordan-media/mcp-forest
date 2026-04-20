import { useEffect, useMemo, useRef } from "react";
import { useEvents } from "../store";
import type { Event } from "../types";

function Kind({ k }: { k: Event["kind"] }) {
  const color =
    k === "user_prompt"
      ? "text-slate-300"
      : k === "llm_text"
        ? "text-cyan-300"
        : k === "tool_call"
          ? "text-amber-300"
          : k === "tool_result"
            ? "text-emerald-300"
            : k === "error"
              ? "text-red-400"
              : "text-slate-500";
  return (
    <span className={`font-mono text-[10px] uppercase tracking-wider ${color}`}>
      {k}
    </span>
  );
}

function prettyResult(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return raw;
  }
}

function EventRow({ ev }: { ev: Event }) {
  switch (ev.kind) {
    case "user_prompt":
      return (
        <div className="border-l-2 border-slate-700 pl-3 py-1">
          <Kind k={ev.kind} />
          <div className="text-sm text-slate-300">{ev.text}</div>
        </div>
      );
    case "llm_text":
      return (
        <div className="border-l-2 border-cyan-700 pl-3 py-1">
          <Kind k={ev.kind} />
          <div className="text-sm text-slate-200 whitespace-pre-wrap">
            {ev.text}
          </div>
        </div>
      );
    case "tool_call":
      return (
        <div className="border-l-2 border-amber-700 pl-3 py-1">
          <Kind k={ev.kind} />
          <div className="font-mono text-xs text-amber-300">
            → {ev.tool}({JSON.stringify(ev.args)})
          </div>
        </div>
      );
    case "tool_result":
      return (
        <div className="border-l-2 border-emerald-700 pl-3 py-1">
          <Kind k={ev.kind} />
          <span className="font-mono text-[10px] text-slate-500 ml-2">
            {ev.ms}ms
          </span>
          <pre className="font-mono text-xs text-emerald-200 whitespace-pre-wrap mt-1">
            {prettyResult(ev.result)}
          </pre>
        </div>
      );
    case "error":
      return (
        <div className="border-l-2 border-red-700 pl-3 py-1">
          <Kind k={ev.kind} />
          <div className="text-xs text-red-300 font-mono">
            [{ev.where}] {ev.message}
          </div>
        </div>
      );
    case "turn_end":
      return (
        <div className="pl-3 py-1 text-[10px] font-mono text-slate-600">
          — turn end: {ev.reason} —
        </div>
      );
    default:
      return null;
  }
}

export default function TracePanel() {
  const events = useEvents((s) => s.events);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const programmaticScroll = useRef(false);

  // Show the tail; older events stay scrollable above.
  const tail = useMemo(() => events.slice(-250), [events]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    // Ignore our own programmatic scrollTop writes.
    if (programmaticScroll.current) {
      programmaticScroll.current = false;
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottom.current = distanceFromBottom < 40;
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (stickToBottom.current) {
      programmaticScroll.current = true;
      el.scrollTop = el.scrollHeight;
    }
  }, [tail.length]);

  return (
    <div className="flex-1 flex flex-col bg-forest-bg min-h-0">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <h2 className="text-sm uppercase tracking-widest text-slate-500">
          trace
        </h2>
        <span className="text-[10px] font-mono text-slate-600">
          {events.length} events
        </span>
      </div>
      <div
        ref={scroller}
        onScroll={onScroll}
        className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2"
      >
        {tail.length === 0 && (
          <div className="text-xs text-slate-600 italic">
            waiting for events…
          </div>
        )}
        {tail.map((ev) => (
          <EventRow key={ev.id} ev={ev} />
        ))}
      </div>
    </div>
  );
}
