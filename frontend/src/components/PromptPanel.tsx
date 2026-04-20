import { useState } from "react";
import { useEvents } from "../store";
import { forestBridge } from "../forestBridge";

const SUGGESTIONS = [
  "Roll 3d20 and tell me a quote about code.",
  "What is the weather in Tokyo?",
  "What is the weather in Atlantis?",
  "Give me a quote about nature.",
];

export default function PromptPanel() {
  const status = useEvents((s) => s.status);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (prompt: string) => {
    if (!prompt.trim() || sending) return;
    setSending(true);
    setErr(null);
    // Flash the soil synchronously so the visual starts before the network.
    forestBridge.flashPrompt(prompt);
    try {
      const res = await fetch("http://localhost:8000/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setText("");
    } catch (e) {
      setErr(String(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4 border-r border-slate-800 bg-forest-dim/40 w-full md:w-96">
      <div className="flex items-center justify-between">
        <h2 className="text-sm uppercase tracking-widest text-slate-500">
          prompt
        </h2>
        <span
          className={
            "text-[10px] font-mono uppercase tracking-wider " +
            (status === "open"
              ? "text-emerald-400"
              : status === "connecting"
                ? "text-amber-400"
                : "text-red-400")
          }
        >
          {status}
        </span>
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit(text);
          }
        }}
        placeholder="ask the forest…"
        rows={4}
        className="bg-forest-bg/80 border border-slate-800 rounded-lg p-3 text-sm resize-none focus:outline-none focus:border-forest-glow/60"
      />

      <button
        onClick={() => submit(text)}
        disabled={sending || !text.trim()}
        className="bg-forest-glow/20 border border-forest-glow/40 hover:bg-forest-glow/30 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg px-4 py-2 text-sm text-forest-glow transition"
      >
        {sending ? "sending…" : "send  ⌘↵"}
      </button>

      {err && <div className="text-xs text-red-400 font-mono">{err}</div>}

      <div className="mt-2">
        <div className="text-[10px] uppercase tracking-widest text-slate-500 mb-2">
          try
        </div>
        <div className="flex flex-col gap-1">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => submit(s)}
              disabled={sending}
              className="text-left text-xs text-slate-400 hover:text-forest-glow disabled:opacity-40 px-2 py-1 rounded border border-transparent hover:border-slate-800 transition"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
