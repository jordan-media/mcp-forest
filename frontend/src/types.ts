export type Event =
  | { id: number; t: number; kind: "user_prompt"; text: string }
  | { id: number; t: number; kind: "llm_text"; text: string }
  | { id: number; t: number; kind: "llm_thinking"; text?: string }
  | {
      id: number;
      t: number;
      kind: "tool_call";
      tool: string;
      args: Record<string, unknown>;
      callId: string;
    }
  | {
      id: number;
      t: number;
      kind: "tool_result";
      callId: string;
      result: string;
      ms: number;
    }
  | { id: number; t: number; kind: "turn_end"; reason: string }
  | { id: number; t: number; kind: "error"; where: string; message: string };

export type EventKind = Event["kind"];

export const KNOWN_TOOLS = ["roll_dice", "get_weather", "fetch_quote"] as const;
export type ToolName = (typeof KNOWN_TOOLS)[number];
