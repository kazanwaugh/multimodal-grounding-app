import asyncio
import json
import os
from collections.abc import AsyncIterator
from time import perf_counter
from typing import Annotated, Literal

import httpx
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .audio import transcribe
from .media_processor import MAX_AUDIO_BYTES, MAX_IMAGE_BYTES, audio_upload, prepare_image
from .multimodal_engine import live_stream, offline_stream

app = FastAPI(title="Venue Lens")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGIN", "http://localhost:3000").split(","),
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"])
capacity = asyncio.Semaphore(2)


def frame(kind: str, payload: dict) -> str:
    return f"event: {kind}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


async def read_limited(file: UploadFile, limit: int) -> bytes:
    try:
        data = await file.read(limit + 1)
        if len(data) > limit:
            raise HTTPException(413, "Media file exceeds the upload limit")
        return data
    finally:
        await file.close()


@app.get("/health")
async def health():
    return {"status": "ready", "local_audio": bool(os.getenv("VOSK_MODEL_PATH")),
            "live_configured": bool(os.getenv("OPENAI_API_KEY"))}


@app.post("/analyze")
async def analyze(
    image: Annotated[UploadFile, File()],
    audio: Annotated[UploadFile | None, File()] = None,
    query: Annotated[str, Form(max_length=1000)] = "",
    mode: Annotated[Literal["demo", "live"], Form()] = "demo",
):
    if not audio and not query.strip():
        raise HTTPException(422, "Record audio, upload audio, or enter a text query")
    image_bytes = await read_limited(image, MAX_IMAGE_BYTES)
    audio_bytes = await read_limited(audio, MAX_AUDIO_BYTES) if audio else None
    key = os.getenv("OPENAI_API_KEY", "")
    if mode == "live" and not key:
        raise HTTPException(503, "Live mode needs an OpenAI API key. Demo mode runs without one.")

    async def events() -> AsyncIterator[str]:
        start = perf_counter()
        yield frame("status", {"phase": "Preparing image"})
        try:
            async with asyncio.timeout(85), capacity, httpx.AsyncClient(timeout=25, trust_env=False) as client:
                prepared = await asyncio.to_thread(prepare_image, image_bytes)
                transcript = ""
                audio_ms = None
                if audio_bytes is not None:
                    yield frame("status", {"phase": "Transcribing audio"})
                    audio_started = perf_counter()
                    transcript = await transcribe(mode == "demo", audio_upload(audio_bytes), client, key)
                    if not transcript and not query.strip():
                        raise ValueError("No speech was recognized. Try again or type your request.")
                    audio_ms = round((perf_counter() - audio_started) * 1000)
                    yield frame("transcript", {"text": transcript})
                intent = "\n".join(part for part in (query.strip(), transcript) if part)
                yield frame("status", {"phase": "Locating regions"})
                ttft_ms = None
                generator = offline_stream(prepared, intent) if mode == "demo" else live_stream(prepared, intent, client, key)
                async for kind, data in generator:
                    if kind == "text" and ttft_ms is None:
                        ttft_ms = round((perf_counter() - start) * 1000)
                        yield frame("telemetry", {"transcription_ms": audio_ms, "ttft_ms": ttft_ms, "total_ms": None})
                    yield frame(kind, data)
                yield frame("telemetry", {"transcription_ms": audio_ms, "ttft_ms": ttft_ms,
                                          "total_ms": round((perf_counter() - start) * 1000)})
                yield frame("done", {})
        except ValueError as exc:
            yield frame("error", {"message": str(exc)})
        except (httpx.HTTPError, TimeoutError, KeyError, RuntimeError):
            yield frame("error", {"message": "Analysis could not finish. Check the selected mode and try again."})

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
