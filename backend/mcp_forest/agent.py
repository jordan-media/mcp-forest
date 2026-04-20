"""Agent loop: Claude API ↔ in-process MCP server.

Design:
- `run()` is an async generator that yields `Event` dicts as the loop
  progresses. Phase 2 only prints events; Phase 3 will pipe them into
  the event bus + WebSocket.
- Tools are dispatched against an in-process `FastMCP` instance. We'll
  swap to stdio transport in Phase 7 (stretch).
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
import uuid
from pathlib import Path
from typing import Any, AsyncIterator

from anthropic import Anthropic
from dotenv import load_dotenv
from mcp.types import TextContent

from .mcp_server import mcp
from .prompts import SYSTEM_PROMPT, mcp_tools_as_anthropic_schema


_ENV_LOADED = False


def _ensure_env() -> None:
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    # Load .env from project root (two levels up from this file: backend/mcp_forest/agent.py).
    root = Path(__file__).resolve().parents[2]
    load_dotenv(root / ".env")
    _ENV_LOADED = True


Event = dict[str, Any]
_event_seq = 0


def _ev(kind: str, **fields: Any) -> Event:
    global _event_seq
    _event_seq += 1
    return {"id": _event_seq, "t": time.time(), "kind": kind, **fields}


def _tool_result_to_text(result: Any) -> str:
    """FastMCP.call_tool returns Sequence[ContentBlock] or a dict. Normalize to a string."""
    if isinstance(result, dict):
        return json.dumps(result)
    if isinstance(result, (list, tuple)):
        parts: list[str] = []
        for block in result:
            if isinstance(block, TextContent):
                parts.append(block.text)
            else:
                parts.append(str(block))
        return "\n".join(parts)
    return str(result)


async def run(user_prompt: str, *, model: str | None = None, max_turns: int = 8) -> AsyncIterator[Event]:
    """Drive a single user turn through Claude + MCP tools, yielding events."""
    _ensure_env()
    model = model or os.environ.get("MCP_FOREST_MODEL", "claude-sonnet-4-6")
    client = Anthropic()
    tool_schemas = await mcp_tools_as_anthropic_schema(mcp)

    yield _ev("user_prompt", text=user_prompt)

    messages: list[dict[str, Any]] = [{"role": "user", "content": user_prompt}]

    for _turn in range(max_turns):
        resp = client.messages.create(
            model=model,
            max_tokens=1024,
            system=SYSTEM_PROMPT,
            tools=tool_schemas,
            messages=messages,
        )

        # Emit any assistant text for this turn.
        for block in resp.content:
            if block.type == "text" and block.text:
                yield _ev("llm_text", text=block.text)

        # If the model isn't calling tools, we're done.
        if resp.stop_reason != "tool_use":
            yield _ev("turn_end", reason=resp.stop_reason or "stop")
            return

        # Collect tool_use blocks and dispatch each.
        tool_uses = [b for b in resp.content if b.type == "tool_use"]
        messages.append({"role": "assistant", "content": resp.content})

        tool_results: list[dict[str, Any]] = []
        for tu in tool_uses:
            call_id = tu.id or str(uuid.uuid4())
            yield _ev("tool_call", tool=tu.name, args=tu.input, callId=call_id)

            start = time.perf_counter()
            try:
                raw = await mcp.call_tool(tu.name, dict(tu.input))
                text = _tool_result_to_text(raw)
                ms = int((time.perf_counter() - start) * 1000)
                yield _ev("tool_result", callId=call_id, result=text, ms=ms)
                tool_results.append(
                    {"type": "tool_result", "tool_use_id": tu.id, "content": text}
                )
            except Exception as e:  # noqa: BLE001
                ms = int((time.perf_counter() - start) * 1000)
                yield _ev("error", where=f"tool:{tu.name}", message=str(e))
                tool_results.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": tu.id,
                        "content": f"Error: {e}",
                        "is_error": True,
                    }
                )

        messages.append({"role": "user", "content": tool_results})

    yield _ev("turn_end", reason="max_turns")


async def _cli(prompt: str) -> None:
    async for ev in run(prompt):
        kind = ev["kind"]
        if kind == "user_prompt":
            print(f"\033[90muser>\033[0m {ev['text']}")
        elif kind == "llm_text":
            print(f"\033[36mclaude>\033[0m {ev['text']}")
        elif kind == "tool_call":
            print(f"\033[33m  → {ev['tool']}({json.dumps(ev['args'])})\033[0m")
        elif kind == "tool_result":
            print(f"\033[32m  ← {ev['result']} ({ev['ms']}ms)\033[0m")
        elif kind == "error":
            print(f"\033[31m  ! {ev['where']}: {ev['message']}\033[0m")
        elif kind == "turn_end":
            print(f"\033[90m[end: {ev['reason']}]\033[0m")


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: python -m mcp_forest.agent \"<prompt>\"")
        sys.exit(1)
    asyncio.run(_cli(" ".join(sys.argv[1:])))


if __name__ == "__main__":
    main()
