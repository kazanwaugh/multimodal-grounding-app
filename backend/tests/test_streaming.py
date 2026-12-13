import json
from pathlib import Path

import httpx
import pytest
from pydantic import ValidationError

from src.main import app
from src.multimodal_engine import MixedStream
from src.schemas import GroundedBox

SAMPLE = Path(__file__).resolve().parents[2] / "frontend/public/venue-layout.png"


@pytest.mark.parametrize("coords", [(100, 200, 500, 600), (0, 0, 1000, 1000)])
def test_valid_normalized_boxes(coords):
    assert GroundedBox(label="Exit", box_2d=coords, severity="LOW").box_2d == coords


@pytest.mark.parametrize("coords", [(-1, 200, 500, 600), (100, 200, 1001, 600), (500, 200, 200, 600),
                                    (100, 200, 500, 200), (100, 200.5, 500, 600)])
def test_invalid_normalized_boxes(coords):
    with pytest.raises(ValidationError):
        GroundedBox(label="Exit", box_2d=coords, severity="LOW")


async def test_sse_text_boxes_and_timings():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        result = await client.post("/analyze", data={"query": "Show the exit", "mode": "demo"},
                                   files={"image": ("venue-layout.png", SAMPLE.read_bytes(), "image/png")})
    assert result.headers["content-type"].startswith("text/event-stream")
    frames = [frame for frame in result.text.strip().split("\n\n") if frame]
    events = [(first[7:], json.loads(second[6:])) for first, second in (f.split("\n", 1) for f in frames)]
    assert any(kind == "text" for kind, _ in events)
    boxes = [GroundedBox.model_validate(body) for kind, body in events if kind == "box"]
    assert len(boxes) == 1 and boxes[0].label == "Exit route"
    assert boxes[0].box_2d == (504, 708, 830, 903)
    assert any(kind == "telemetry" and body["total_ms"] is not None for kind, body in events)
    assert events[-1][0] == "done"


def test_model_tags_may_split_at_every_character():
    raw = 'Begin <box>{"label":"Exit","box_2d":[100,200,500,600],"severity":"LOW"}</box> done.'
    parser = MixedStream()
    events = [event for char in raw for event in parser.feed(char)] + list(parser.finish())
    assert "".join(event[1]["delta"] for event in events if event[0] == "text") == "Begin  done."
    assert [event[1]["label"] for event in events if event[0] == "box"] == ["Exit"]


def test_unfinished_and_invalid_annotations_never_become_boxes():
    parser = MixedStream()
    assert list(parser.feed("<box>{}</box>"))[0][0] == "notice"
    assert list(parser.feed("<box>{")) == []
    assert list(parser.finish())[0][0] == "notice"


async def test_audio_only_request_streams_transcript_and_uses_the_voice_intent(monkeypatch):
    async def recognized(local, upload, client, key):
        assert local
        assert upload[0] == "recording.webm"
        return "Highlight the cable crossing"

    monkeypatch.setattr("src.main.transcribe", recognized)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/analyze", data={"mode": "demo"}, files={
            "image": ("venue-layout.png", SAMPLE.read_bytes(), "image/png"),
            "audio": ("browser-audio", b"\x1a\x45\xdf\xa3mock-recording", "audio/webm"),
        })
    assert "event: transcript" in response.text
    assert "Highlight the cable crossing" in response.text
    assert '"label": "Cable crossing"' in response.text
    assert '"label": "Exit route"' not in response.text
    assert "event: done" in response.text
