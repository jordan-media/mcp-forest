from __future__ import annotations

import asyncio
import json
import os
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from . import __version__
from .events import bus


# Transport switch. Default is stdio — the MCP server runs as a real
# subprocess and we speak MCP over its stdin/stdout. Set MCP_FOREST_TRANSPORT=inproc
# to fall back to the in-process variant (useful for debugging).
_TRANSPORT = os.environ.get("MCP_FOREST_TRANSPORT", "stdio").lower()
if _TRANSPORT == "inproc":
    from .agent import run as agent_run  # type: ignore

    async def _agent_shutdown() -> None:
        return None
else:
    from .agent_stdio import run as agent_run  # type: ignore
    from .agent_stdio import shutdown as _agent_shutdown  # type: ignore


app = FastAPI(title="MCP Forest", version=__version__)


@app.on_event("shutdown")
async def _on_shutdown() -> None:
    await _agent_shutdown()


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5273"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    prompt: str


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "version": __version__,
        "transport": _TRANSPORT,
    }


@app.get("/history")
def history(limit: int = 500) -> list[dict[str, Any]]:
    return bus.history(limit=limit)


async def _drive_agent(prompt: str) -> None:
    """Run the agent and publish each yielded event onto the bus."""
    try:
        async for ev in agent_run(prompt):
            await bus.publish(ev)
    except Exception as e:  # noqa: BLE001
        await bus.publish({"kind": "error", "where": "agent", "message": str(e)})


@app.post("/chat")
async def chat(req: ChatRequest) -> dict:
    asyncio.create_task(_drive_agent(req.prompt))
    return {"accepted": True}


# Temporary: during Phase 6 tuning we want a clean canvas on every load.
# Flip this to True to restore history replay on WebSocket connect.
REPLAY_HISTORY_ON_CONNECT = False


@app.websocket("/ws")
async def ws(websocket: WebSocket) -> None:
    await websocket.accept()
    queue = await bus.subscribe()
    try:
        if REPLAY_HISTORY_ON_CONNECT:
            for ev in bus.history(limit=100):
                await websocket.send_text(json.dumps(ev))

        while True:
            ev = await queue.get()
            await websocket.send_text(json.dumps(ev, default=str))
    except WebSocketDisconnect:
        pass
    finally:
        await bus.unsubscribe(queue)
