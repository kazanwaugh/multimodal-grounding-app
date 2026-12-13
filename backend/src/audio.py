import asyncio
import json
import os
from functools import lru_cache
from threading import Lock

import httpx

model_lock = Lock()


@lru_cache(maxsize=1)
def speech_model(path: str):
    from vosk import Model, SetLogLevel

    SetLogLevel(-1)
    return Model(path)


def recognize(pcm: bytes, path: str) -> str:
    from vosk import KaldiRecognizer

    with model_lock:
        recognizer = KaldiRecognizer(speech_model(path), 16000)
    parts = []
    for start in range(0, len(pcm), 8000):
        if recognizer.AcceptWaveform(pcm[start:start + 8000]):
            parts.append(json.loads(recognizer.Result()).get("text", ""))
    parts.append(json.loads(recognizer.FinalResult()).get("text", ""))
    return " ".join(part for part in parts if part).strip()


async def transcribe(local: bool, upload, client: httpx.AsyncClient, key: str) -> str:
    if not local:
        response = await client.post(
            "https://api.openai.com/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {key}"}, data={"model": "whisper-1"},
            files={"file": upload},
        )
        response.raise_for_status()
        return str(response.json()["text"]).strip()
    path = os.getenv("VOSK_MODEL_PATH")
    if not path or not os.path.isdir(path):
        raise ValueError("Local voice recognition needs the Docker model. Start Docker Compose or use a typed query.")
    try:
        process = await asyncio.create_subprocess_exec(
            "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error",
            "-protocol_whitelist", "pipe", "-i", "pipe:0", "-t", "25", "-vn",
            "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1",
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
    except FileNotFoundError as exc:
        raise ValueError("FFmpeg is unavailable. Run the Docker backend for local audio.") from exc
    try:
        pcm, _ = await asyncio.wait_for(process.communicate(upload[1]), timeout=12)
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()
    if process.returncode or not pcm:
        raise ValueError("Audio decoding failed. Try recording again.")
    return await asyncio.to_thread(recognize, pcm, path)
