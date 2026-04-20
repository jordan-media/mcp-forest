import { useEffect } from "react";
import PromptPanel from "./components/PromptPanel";
import TracePanel from "./components/TracePanel";
import Forest from "./components/Forest";
import { connect } from "./ws";

export default function App() {
  useEffect(() => {
    connect();
  }, []);

  return (
    <div className="h-full flex flex-col">
      <header className="px-6 py-3 border-b border-slate-800 flex items-baseline gap-3">
        <h1 className="text-lg tracking-[0.3em] text-forest-glow font-light">
          MCP · FOREST
        </h1>
        <span className="text-xs text-slate-500">
          live visualization of the agent loop · phase 5
        </span>
      </header>
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        <PromptPanel />
        <Forest />
        <div className="w-full md:w-96 border-l border-slate-800 flex flex-col min-h-0">
          <TracePanel />
        </div>
      </div>
    </div>
  );
}
