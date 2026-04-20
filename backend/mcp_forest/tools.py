"""Pure tool implementations. No MCP, no I/O concerns — just logic.

Kept pure so they're trivially testable and reusable from both the MCP
server and (later) an in-process agent dispatcher.
"""

from __future__ import annotations

import random
import sqlite3
from dataclasses import dataclass
from pathlib import Path


# roll_dice --------------------------------------------------------------

@dataclass
class DiceRoll:
    sides: int
    count: int
    rolls: list[int]
    total: int


def roll_dice(sides: int = 6, count: int = 1) -> DiceRoll:
    if sides < 2 or sides > 1000:
        raise ValueError("sides must be between 2 and 1000")
    if count < 1 or count > 100:
        raise ValueError("count must be between 1 and 100")
    rolls = [random.randint(1, sides) for _ in range(count)]
    return DiceRoll(sides=sides, count=count, rolls=rolls, total=sum(rolls))


# get_weather ------------------------------------------------------------

_WEATHER_FIXTURES: dict[str, dict] = {
    "tokyo": {"temp_c": 18, "condition": "overcast"},
    "vancouver": {"temp_c": 9, "condition": "light rain"},
    "san francisco": {"temp_c": 15, "condition": "fog"},
    "new york": {"temp_c": 12, "condition": "clear"},
    "reykjavik": {"temp_c": 3, "condition": "windy"},
}


def get_weather(city: str) -> dict:
    key = city.strip().lower()
    if key not in _WEATHER_FIXTURES:
        return {
            "city": city,
            "available": False,
            "note": "No weather data for this city. Tell the user you do not know.",
        }
    data = _WEATHER_FIXTURES[key]
    return {"city": city, "available": True, **data}


# fetch_quote ------------------------------------------------------------

_QUOTES: list[dict] = [
    {"topic": "curiosity", "text": "I have no special talent. I am only passionately curious.", "who": "Einstein"},
    {"topic": "craft", "text": "Perfection is achieved not when there is nothing more to add, but when there is nothing left to take away.", "who": "Saint-Exupéry"},
    {"topic": "learning", "text": "Live as if you were to die tomorrow. Learn as if you were to live forever.", "who": "Gandhi"},
    {"topic": "art", "text": "Art is the elimination of the unnecessary.", "who": "Picasso"},
    {"topic": "code", "text": "Simplicity is prerequisite for reliability.", "who": "Dijkstra"},
    {"topic": "nature", "text": "In every walk with nature one receives far more than he seeks.", "who": "Muir"},
]


def fetch_quote(topic: str | None = None) -> dict:
    pool = _QUOTES if not topic else [q for q in _QUOTES if q["topic"] == topic.lower()]
    if not pool:
        pool = _QUOTES
    return random.choice(pool)


# remember / recall ------------------------------------------------------

def _connect(db_path: str | Path) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path))
    conn.execute(
        "CREATE TABLE IF NOT EXISTS kv ("
        "  key TEXT PRIMARY KEY,"
        "  value TEXT NOT NULL,"
        "  updated_at REAL NOT NULL DEFAULT (strftime('%s','now'))"
        ")"
    )
    return conn


def remember(db_path: str | Path, key: str, value: str) -> dict:
    with _connect(db_path) as conn:
        conn.execute(
            "INSERT INTO kv(key, value) VALUES(?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value, "
            "updated_at=strftime('%s','now')",
            (key, value),
        )
    return {"key": key, "stored": True}


def recall(db_path: str | Path, key: str) -> dict:
    with _connect(db_path) as conn:
        row = conn.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
    if row is None:
        return {"key": key, "found": False}
    return {"key": key, "found": True, "value": row[0]}
