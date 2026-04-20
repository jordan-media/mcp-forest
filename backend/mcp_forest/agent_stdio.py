"""Agent loop that drives a real stdio-transport MCP server.

Unlike `agent.py` (which imports the `FastMCP` object directly), this
module spawns `python -m mcp_forest.mcp_server` as a subprocess and speaks
the MCP stdio transport. That makes the system a genuine MCP integration:
the server could just as well be written in a different language or live
in a different process, and the client wouldn't know the difference.

The subprocess and session are created on first use and held for the
lifetime of the FastAPI process; each user turn reuses them.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
import uuid
from contextlib import AsyncExitStack
from pathlib import Path
from typing import Any, AsyncIterator

from anthropic import Anthropic
from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.stdio import StdioServerParameters, stdio_client
from mcp.types import TextContent

from .prompts import SYSTEM_PROMPT


_ENV_LOADED = False


def _ensure_env() -> None:
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    root = Path(__file__).resolve().parents[2]
    load_dotenv(root / ".env")
    _ENV_LOADED = True


Event = dict[str, Any]
_event_seq = 0


def _ev(kind: str, **fields: Any) -> Event:
    global _event_seq
    _event_seq += 1
    return {"id": _event_seq, "t": time.time(), "kind": kind, **fields}


# --- MCP subprocess lifecycle ------------------------------------------

class _McpHolder:
    """Lazy singleton: spawn the MCP server subprocess on first use."""

    def __init__(self) -> None:
        self._stack: AsyncExitStack | None = None
        self._session: ClientSession | None = None
        self._tool_schemas: list[dict[str, Any]] | None = None
        self._lock = asyncio.Lock()

    async def ensure(self) -> ClientSession:
        async with self._lock:
            if self._session is not None:
                return self._session

            params = StdioServerParameters(
                command=sys.executable,
                args=["-m", "mcp_forest.mcp_server"],
                env=os.environ.copy(),
            )
            stack = AsyncExitStack()
            read, write = await stack.enter_async_context(stdio_client(params))
            session = await stack.enter_async_context(ClientSession(read, write))
            await session.initialize()

            self._stack = stack
            self._session = session
            return session

    async def tool_schemas(self) -> list[dict[str, Any]]:
        if self._tool_schemas is not None:
            return self._tool_schemas
        session = await self.ensure()
        listed = await session.list_tools()
        schemas = [
            {
                "name": t.name,
                "description": t.description or "",
                "input_schema": t.inputSchema,
            }
            for t in listed.tools
        ]
        self._tool_schemas = schemas
        return schemas

    async def call(self, name: str, arguments: dict[str, Any]) -> str:
        session = await self.ensure()
        result = await session.call_tool(name, arguments)
        parts: list[str] = []
        for block in result.content:
            if isinstance(block, TextContent):
                parts.append(block.text)
            else:
                parts.append(str(block))
        return "\n".join(parts)

    async def close(self) -> None:
        async with self._lock:
            if self._stack is not None:
                await self._stack.aclose()
                self._stack = None
                self._session = None
                self._tool_schemas = None


_mcp = _McpHolder()


async def shutdown() -> None:
    """Stop the MCP subprocess. Call from FastAPI's shutdown hook."""
    await _mcp.close()


# --- Agent loop --------------------------------------------------------

async def run(
    user_prompt: str,
    *,
    model: str | None = None,
    max_turns: int = 8,
) -> AsyncIterator[Event]:
    _ensure_env()
    model = model or os.environ.get("MCP_FOREST_MODEL", "claude-sonnet-4-6")
    client = Anthropic()
    tool_schemas = await _mcp.tool_schemas()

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

        for block in resp.content:
            if block.type == "text" and block.text:
                yield _ev("llm_text", text=block.text)

        if resp.stop_reason != "tool_use":
            yield _ev("turn_end", reason=resp.stop_reason or "stop")
            return

        tool_uses = [b for b in resp.content if b.type == "tool_use"]
        messages.append({"role": "assistant", "content": resp.content})

        tool_results: list[dict[str, Any]] = []
        for tu in tool_uses:
            call_id = tu.id or str(uuid.uuid4())
            yield _ev("tool_call", tool=tu.name, args=tu.input, callId=call_id)

            start = time.perf_counter()
            try:
                text = await _mcp.call(tu.name, dict(tu.input))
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


# --- CLI entrypoint ----------------------------------------------------

async def _cli(prompt: str) -> None:
    try:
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
    finally:
        await shutdown()


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: python -m mcp_forest.agent_stdio \"<prompt>\"")
        sys.exit(1)
    asyncio.run(_cli(" ".join(sys.argv[1:])))


if __name__ == "__main__":
    main()
