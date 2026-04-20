"""Event bus + SQLite log.

The bus is a simple in-process fan-out: each subscriber gets its own
asyncio.Queue, and every `publish()` writes to SQLite (so the forest can
rehydrate) and pushes to every queue.

Event shape matches the `Event` type documented in PLAN.md §5. The only
field the bus assigns is the monotonic `id` (from SQLite rowid).
"""

from __future__ import annotations

import asyncio
import json
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, AsyncIterator


_DB_ENV = "MCP_FOREST_DB"


def _db_path() -> str:
    return os.environ.get(_DB_ENV, "./forest.sqlite")


def _init_db(path: str) -> None:
    with sqlite3.connect(path) as conn:
        conn.execute(
            "CREATE TABLE IF NOT EXISTS events ("
            "  id INTEGER PRIMARY KEY AUTOINCREMENT,"
            "  t REAL NOT NULL,"
            "  kind TEXT NOT NULL,"
            "  payload TEXT NOT NULL"
            ")"
        )


class EventBus:
    def __init__(self, db_path: str | None = None) -> None:
        self.db_path = db_path or _db_path()
        _init_db(self.db_path)
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()
        self._lock = asyncio.Lock()

    async def publish(self, event: dict[str, Any]) -> dict[str, Any]:
        """Persist + fan out. Returns the event enriched with `id`."""
        kind = event.get("kind", "unknown")
        t = float(event.get("t") or time.time())
        # Everything else becomes the payload.
        payload = {k: v for k, v in event.items() if k not in ("id", "t", "kind")}
        payload_json = json.dumps(payload, default=str)

        # SQLite writes are cheap and we want monotonic ids; keep it synchronous.
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.execute(
                "INSERT INTO events(t, kind, payload) VALUES(?, ?, ?)",
                (t, kind, payload_json),
            )
            new_id = cur.lastrowid

        out = {"id": new_id, "t": t, "kind": kind, **payload}
        async with self._lock:
            subs = list(self._subscribers)
        for q in subs:
            # Drop on full queue rather than block the producer — UI can resync.
            try:
                q.put_nowait(out)
            except asyncio.QueueFull:
                pass
        return out

    @contextmanager
    def _subscription(self) -> Any:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=1024)
        # contextmanager can't be async; use tiny sync register + async drain separately.
        try:
            yield q
        finally:
            pass

    async def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=1024)
        async with self._lock:
            self._subscribers.add(q)
        return q

    async def unsubscribe(self, q: asyncio.Queue[dict[str, Any]]) -> None:
        async with self._lock:
            self._subscribers.discard(q)

    def history(self, limit: int = 500) -> list[dict[str, Any]]:
        with sqlite3.connect(self.db_path) as conn:
            rows = conn.execute(
                "SELECT id, t, kind, payload FROM events ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        out: list[dict[str, Any]] = []
        for id_, t, kind, payload in reversed(rows):
            out.append({"id": id_, "t": t, "kind": kind, **json.loads(payload)})
        return out


# Module-level singleton for the API to share.
bus = EventBus()
