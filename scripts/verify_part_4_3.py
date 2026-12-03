"""Trace a controlled recorded chart decision through paper automation and voice grounding.

This disposable check keeps live provider, microphone, and Yahoo market checks separate.
"""

from contextlib import ExitStack, closing
from datetime import datetime, timedelta
from io import BytesIO
from pathlib import Path
import base64
import json
import os
import sqlite3
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from backend.main import app
from backend.observations import ObservationStore
from backend.voice import decision_summary


def chart_image() -> str:
    """Make a visible, valid controlled chart capture without claiming it is live data."""
    image = Image.new("RGB", (960, 540), "#101820")
    draw = ImageDraw.Draw(image)
    for index, colour in enumerate(("#4db6ac", "#ef5350", "#ffca28", "#42a5f5", "#ab47bc")):
        draw.line((0, 80 + index * 80, 960, 80 + index * 55), fill=colour, width=8)
    output = BytesIO()
    image.save(output, format="PNG")
    return "data:image/png;base64," + base64.b64encode(output.getvalue()).decode()


def record_fixture(path: Path) -> None:
    store = ObservationStore(path)
    fixture = (
        ("15:00:00", "15:01:00", 13), ("15:01:00", "15:02:00", 10),
        ("15:02:00", "15:03:00", 7), ("15:03:00", "15:04:00", 13),
        ("15:04:00", "15:05:00", 19), ("15:05:05", "15:05:05", 100),
        ("15:06:00", "15:07:00", 7), ("15:07:00", "15:08:00", 1),
        ("15:08:00", "15:09:00", 5), ("15:09:00", "15:10:00", 9),
    )
    for minute, (source, received, price) in enumerate(fixture):
        stamp = datetime.fromisoformat("2026-11-09T" + source + "+00:00")
        receipt = datetime.fromisoformat("2026-11-09T" + received + "+00:00")
        store.record({"id": "AAPL", "time": int(stamp.timestamp() * 1000),
                      "price": price, "day_volume": 1000 + minute}, receipt)


def payload(timestamp: str, step: int) -> dict:
    return {
        "symbol": "AAPL", "timeframe": "1m", "source": "recorded", "timestamp": timestamp,
        "short_window": 2, "long_window": 3, "order_size": 4,
        "replay": {"start": "2026-11-09T15:00:00Z", "end": "2026-11-09T15:11:00Z", "step": step},
    }


def provider(snapshot, questions, **_kwargs):
    if questions[0]["name"] == "review":
        verdict = "unsupported_signal" if snapshot["timestamp"][11:16] == "15:08" else "accept"
        return {"model": "controlled-reviewer", "answers": [
            {"name": "review", "type": "choice", "choice": verdict},
        ]}
    return {"model": "controlled-analyst", "answers": [
        {"name": "action", "type": "choice", "choice": "buy" if snapshot["crossover"] == "up" else "hold" if snapshot["shares"] else "wait"},
        {"name": "crossover", "type": "choice", "choice": snapshot["crossover"] or "none"},
        {"name": "evidence", "type": "choice", "choice": "sufficient"},
    ]}


def check() -> None:
    with TemporaryDirectory(prefix="ist402-part-4-3-") as directory:
        database = Path(directory) / "controlled.sqlite3"
        record_fixture(database)
        environment = {"IST402_OBSERVATIONS_DB": str(database), "IST402_YAHOO_LIVE": "0",
                       "IST402_TEST_MARKET_DATA": "1", "OPENAI_API_KEY": ""}
        capture = chart_image()
        with patch.dict(os.environ, environment, clear=False), \
             patch("backend.decisions.ask_decisions", side_effect=provider), TestClient(app) as client:
            enabled = client.post("/api/paper/automation/control", json={"enabled": True}).json()
            assert enabled["enabled"]
            snapshot = client.post("/api/decision-snapshots", json=payload("2026-11-09T15:04:00Z", 5)).json()
            assert snapshot["eligible"] and snapshot["crossover"] == "up", snapshot
            request = {"snapshot_id": snapshot["id"], "image_data": capture,
                       "chart_start": "2026-11-09T15:00:00Z", "chart_end": snapshot["timestamp"],
                       "generation": enabled["generation"]}
            approved = client.post("/api/paper/automation/analyze", json=request).json()
            assert approved["status"] == "queued" and approved["review"] == "accept", approved
            duplicate = client.post("/api/paper/automation/analyze", json=request).json()
            assert duplicate["id"] == approved["id"] and duplicate["status"] == "queued", duplicate
            advanced = client.post("/api/paper/replay-step", json={**payload("2026-11-09T15:04:00Z", 6)["replay"], "symbol": "AAPL"}).json()
            assert advanced["cash"] == 600 and advanced["shares"] == 4, advanced
            decision = client.get("/api/decisions/" + approved["decision_id"]).json()
            assert decision["image_data"] == capture and decision["snapshot"]["timestamp"] == snapshot["timestamp"]
            summary = decision_summary(database, approved["decision_id"])
            assert summary["paper_outcome"]["order_status"] == "filled", summary
            assert summary["paper_outcome"]["fill_price"] == "100", summary
            voice = client.post("/api/voice/sessions", json={"decision_id": approved["decision_id"],
                "sdp": "v=0\nm=audio 9 RTP/AVP 0"})
            assert voice.status_code == 503 and "API key" in voice.json()["detail"], voice.text
            veto_snapshot = client.post("/api/decision-snapshots", json=payload("2026-11-09T15:08:00Z", 9)).json()
            veto = client.post("/api/paper/automation/analyze", json={
                "snapshot_id": veto_snapshot["id"], "image_data": capture,
                "chart_start": "2026-11-09T15:00:00Z", "chart_end": veto_snapshot["timestamp"],
                "generation": enabled["generation"],
            }).json()
            assert veto["status"] == "ineligible" and veto["review"] == "unsupported_signal", veto
            stale_snapshot = client.post("/api/decision-snapshots", json=payload("2026-11-09T15:03:00Z", 10)).json()
            stale = client.post("/api/paper/automation/analyze", json={
                "snapshot_id": stale_snapshot["id"], "image_data": capture,
                "chart_start": "2026-11-09T15:00:00Z", "chart_end": stale_snapshot["timestamp"],
                "generation": enabled["generation"],
            }).json()
            assert stale["status"] == "stale", stale
            malformed_snapshot = client.post("/api/decision-snapshots", json=payload("2026-11-09T15:06:00Z", 7)).json()
            with patch("backend.decisions.ask_decisions", return_value={"model": "controlled", "answers": []}):
                malformed = client.post("/api/decisions", json={"snapshot_id": malformed_snapshot["id"]}).json()
            assert malformed["status"] == "malformed_answer" and not malformed["eligible"], malformed
            with closing(sqlite3.connect(database)) as db:
                cash = db.execute("SELECT cash FROM paper_account WHERE id=1").fetchone()[0]
                shares = db.execute("SELECT shares FROM paper_positions WHERE symbol='AAPL'").fetchone()[0]
                fills = db.execute("SELECT quantity, price FROM paper_fills").fetchall()
            assert (cash, shares, fills) == ("600", 4, [(4, "100")])
    print("PASS: recorded chart capture, approved replay fill, duplicate protection, reviewer skip, stale evidence, malformed provider, voice-key failure, and SQLite reconciliation")


def check_live_gates():
    """Exercise the live branch with a synthetic clock, isolated quotes and model replies."""
    now = datetime.fromisoformat("2026-11-09T15:05:02+00:00")

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return now.astimezone(tz)

    with TemporaryDirectory(prefix="ist402-live-gates-") as directory, ExitStack() as stack:
        path = Path(directory) / "observations.sqlite3"
        stack.enter_context(patch.dict(os.environ, IST402_OBSERVATIONS_DB=str(path),
                                       IST402_YAHOO_LIVE="0", IST402_TEST_MARKET_DATA="1"))
        for module in ("live_feed", "decisions", "automation", "paper"):
            stack.enter_context(patch("backend." + module + ".datetime", Clock))
        client = stack.enter_context(TestClient(app))
        feed = app.state.live_feed
        feed.started = now - timedelta(minutes=6)

        def quote(stamp, price, transport):
            source = {"id": "AAPL", "time": int(stamp.timestamp() * 1000),
                      "price": price, "transport": transport}
            return feed.store.record(source, stamp)[0]

        selection = payload("2026-11-09T15:04:00Z", 5)
        del selection["replay"]
        for minute, price in enumerate((13, 10, 7, 13, 19)):
            stamp = now.replace(minute=minute, second=45)
            quote(stamp, price, "websocket")
            quote(stamp + timedelta(seconds=1), 999, "http")
        feed.source_time_ms = int(stamp.timestamp() * 1000)
        for status, transport in (("disconnected", "websocket"), ("connected", "http")):
            feed.status, feed.transport = status, transport
            assert client.post("/api/decision-snapshots", json=selection).status_code == 409
        feed.transport = "websocket"
        snapshot = client.post("/api/decision-snapshots", json=selection).json()
        assert (snapshot["upstream_transport"], snapshot["close"], snapshot["short_sma"],
                snapshot["long_sma"], snapshot["crossover"]) == ("websocket", 19, 16, 13, "up")
        assert snapshot["source_time_ms"] == feed.source_time_ms
        generation = client.post("/api/paper/automation/control", json={"enabled": True}).json()["generation"]
        submission = {"generation": generation, "snapshot_id": snapshot["id"], "image_data": chart_image(),
                      "chart_start": snapshot["candles"][0]["timestamp"], "chart_end": snapshot["timestamp"]}
        with patch("backend.decisions.ask_decisions", side_effect=provider):
            attempt = client.post("/api/paper/automation/analyze", json=submission).json()
        assert attempt["status"] == "queued", attempt
        now += timedelta(seconds=1)
        quote(now, 50, "http")
        app.state.paper.process_live()
        assert decision_summary(path, attempt["decision_id"])["paper_outcome"]["order_status"] == "pending"
        now += timedelta(seconds=1)
        fill_id = quote(now, 100, "websocket")
        app.state.paper.process_live()
        summary = decision_summary(path, attempt["decision_id"])
        outcome = summary["paper_outcome"]
        assert (outcome["observation_id"], float(outcome["fill_price"]), float(outcome["cash_after_fill"]),
                outcome["shares_after_fill"]) == (fill_id, 100, 600, 4)
        reply = {"status": "completed", "output": [{"type": "message", "content": [
            {"type": "output_text", "text": "Four shares filled at $100, leaving $600."}]}]}
        with patch.dict(os.environ, OPENAI_API_KEY="controlled"), patch(
            "backend.chart_chat.urlopen", return_value=BytesIO(json.dumps(reply).encode())
        ) as model:
            chat = client.post("/api/chart-chat", json={"decision_id": attempt["decision_id"],
                               "message": "What filled?"}).json()
        assert chat["calls"][0]["result"] == summary
        sent = json.loads(model.call_args.args[0].data)
        assert json.loads(sent["input"][-2]["content"]) == summary
        assert decision_summary(path, attempt["decision_id"]) == summary
        feed.source_time_ms -= 180_000
        assert client.post("/api/decision-snapshots", json=selection).status_code == 409
    print("PASS: controlled live-input gates, WebSocket-only indicators and fill, direct chat request and read-only outcome")


if __name__ == "__main__":
    check()
    check_live_gates()
