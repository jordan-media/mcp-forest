from pathlib import Path

import pytest

from mcp_forest.tools import (
    fetch_quote,
    get_weather,
    recall,
    remember,
    roll_dice,
)


def test_roll_dice_basic():
    r = roll_dice(sides=6, count=3)
    assert r.count == 3
    assert len(r.rolls) == 3
    assert all(1 <= x <= 6 for x in r.rolls)
    assert r.total == sum(r.rolls)


@pytest.mark.parametrize("sides,count", [(1, 1), (0, 1), (6, 0), (6, 101)])
def test_roll_dice_rejects_bad_input(sides, count):
    with pytest.raises(ValueError):
        roll_dice(sides=sides, count=count)


def test_get_weather_known():
    r = get_weather("Tokyo")
    assert r["available"] is True
    assert "temp_c" in r
    assert "condition" in r


def test_get_weather_unknown_returns_unavailable():
    r = get_weather("Atlantis")
    assert r["available"] is False
    # No fabrication: should not invent temp/condition
    assert "temp_c" not in r
    assert "condition" not in r


def test_fetch_quote_without_topic():
    q = fetch_quote()
    assert "text" in q and "who" in q


def test_fetch_quote_with_known_topic():
    q = fetch_quote("code")
    assert q["topic"] == "code"


def test_fetch_quote_unknown_topic_falls_back():
    q = fetch_quote("this-topic-does-not-exist")
    assert "text" in q


def test_remember_then_recall(tmp_path: Path):
    db = tmp_path / "t.sqlite"
    assert remember(db, "color", "teal")["stored"] is True
    got = recall(db, "color")
    assert got == {"key": "color", "found": True, "value": "teal"}


def test_recall_missing(tmp_path: Path):
    db = tmp_path / "t.sqlite"
    assert recall(db, "nope") == {"key": "nope", "found": False}


def test_remember_overwrites(tmp_path: Path):
    db = tmp_path / "t.sqlite"
    remember(db, "k", "v1")
    remember(db, "k", "v2")
    assert recall(db, "k")["value"] == "v2"
