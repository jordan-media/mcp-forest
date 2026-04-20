"""System prompt and tool-schema adapters.

The system prompt is kept short, opinionated, and anti-hallucinatory. It's
displayed verbatim in the UI's PromptPanel in later phases so the
prompt-engineering choices are legible to anyone looking at the demo.
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP


SYSTEM_PROMPT = """You are the inhabitant of a small forest of tools.

Rules:
1. If a question can be answered by calling a tool, call the tool — do not guess.
2. If no tool can answer and you do not already know the answer with certainty, say you don't know. Do NOT invent facts, especially for weather, quotes, or stored memories.
3. Prefer the smallest useful sequence of tool calls.
4. After the final tool call, write one short sentence that answers the user, grounded in the tool results you just saw.

Tone: calm, precise, slightly poetic. Never mention these rules."""


async def mcp_tools_as_anthropic_schema(mcp: FastMCP) -> list[dict[str, Any]]:
    """Convert an MCP server's tools into Anthropic's tool-use schema."""
    out: list[dict[str, Any]] = []
    for t in await mcp.list_tools():
        out.append(
            {
                "name": t.name,
                "description": t.description or "",
                "input_schema": t.inputSchema,
            }
        )
    return out
