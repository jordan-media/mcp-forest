"""MCP server exposing mcp-forest's toy tools.

Uses FastMCP (high-level decorator API). The server can be run as a
standalone stdio process (for MCP inspector / external clients) or imported
and used in-process by the agent module.
"""

from __future__ import annotations

import os
from dataclasses import asdict

from mcp.server.fastmcp import FastMCP

from . import tools


DB_PATH = os.environ.get("MCP_FOREST_DB", "./forest.sqlite")

mcp = FastMCP("mcp-forest")


@mcp.tool(description="Roll dice. sides: faces per die (2-1000). count: number of dice (1-100).")
def roll_dice(sides: int = 6, count: int = 1) -> dict:
    return asdict(tools.roll_dice(sides=sides, count=count))


@mcp.tool(
    description=(
        "Look up current weather for a city from the local weather fixture. "
        "Only returns real data for supported cities. If the city is unknown, "
        "the response has available=false — do NOT fabricate weather in that case."
    )
)
def get_weather(city: str) -> dict:
    return tools.get_weather(city)


@mcp.tool(description="Fetch a curated quote. Optional topic filter: curiosity, craft, learning, art, code, nature.")
def fetch_quote(topic: str | None = None) -> dict:
    return tools.fetch_quote(topic)


def main() -> None:
    """Entrypoint for running as a stdio MCP server."""
    mcp.run()


if __name__ == "__main__":
    main()
