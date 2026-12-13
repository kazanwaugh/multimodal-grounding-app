# Venue Lens

Venue Lens streams a review of an uploaded image and a spoken or typed request. The example is a festival floor plan with a DJ booth, cable crossing, and exit route.

## Start both services with Docker

```bash
docker compose up --build
```

Open <http://localhost:3000>. Select **Load sample**, choose **Local venue map demo**, then record: “Find the stage and the cables and the exit.” Stop recording and click **Analyze media**. Hover over an annotation to see its normalized coordinates, then resize the browser and toggle the overlay.

The local mode uses a Vosk English model and FFmpeg for genuine audio transcription in Docker. Its visual detector finds nearby pixels of the three known marker colors and uses the transcript to select regions. This mode is for the original demo map. For general photographs or screenshots, choose **OpenAI vision and Whisper**. Add a credited API key to a root `.env` file before starting Compose. The app labels which grounding mode you choose.

If microphone access is unavailable, **Choose audio** accepts `frontend/public/sample-voice.webm`, a synthesized recording for a reproducible test.

The Docker build downloads the Vosk small English model (0.15) from its [publisher](https://alphacephei.com/vosk/models). The model runs offline after the image is built.

## Architecture

```mermaid
sequenceDiagram
    participant User
    participant Web as Next.js client
    participant API as FastAPI
    participant ASR as Whisper or local Vosk
    participant Vision as VLM or local detector
    User->>Web: Image and voice or text
    Web->>API: Multipart POST /analyze
    opt Audio attached
      API->>ASR: Validated audio and MIME
      ASR-->>API: Transcript
      API-->>Web: SSE transcript
    end
    API->>Vision: Resized image and combined intent
    loop Progressive output
      Vision-->>API: Text or grounding result
      API-->>Web: SSE text and box events
      Web-->>User: Analysis text and responsive overlay
    end
```

## Run the services separately

Start the backend from `backend/` using Python 3.11 or newer.

```bash
uv sync --locked
uv run --locked uvicorn src.main:app --port 8000
```

In another Terminal, open `frontend/`.

```bash
npm ci
npm run dev
```

Local audio outside Docker requires Linux, FFmpeg and the Vosk small English model. On a Mac, run Docker for local microphone transcription or use the typed query. Live mode works when the backend process has an OpenAI key. Next.js reads its public API URL when built.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| OPENAI_API_KEY | Empty | Server secret for live GPT-4o and Whisper calls. |
| OPENAI_VISION_MODEL | gpt-4o | Vision model name for live mode. |
| VOSK_MODEL_PATH | Set in Docker | Local speech model directory. |
| CORS_ORIGIN | http://localhost:3000 | Allowed web origins. Separate multiple values with commas. |
| FRONTEND_PORT / BACKEND_PORT | 3000 / 8000 | Compose ports exposed on the host. |
| NEXT_PUBLIC_API_URL | http://localhost:8000 | Browser-facing backend base URL. Compose derives this from BACKEND_PORT. |

## Grounding and streaming

FastAPI verifies and downsamples PNG/JPEG images in a worker thread. EXIF orientation is applied before RGB conversion and resizing. Audio is size-limited and sent with the correct container filename and MIME type. In live mode the model streams Markdown and normalized box tags. The parser stores incomplete tags until they close, validates ordered integers from 0 to 1000, and enforces buffer limits. Browser SSE parsing handles split chunks and decodes complete events only.

The React overlay uses the same image dimensions as CSS `object-fit: contain`. It calculates the scale as the smaller of the width and height ratios, centers the rendered image, and maps each coordinate into that rectangle. A ResizeObserver repeats the calculation when the stage changes size. Each box uses `[ymin, xmin, ymax, xmax]` order.

## Verification

```bash
docker compose exec backend python -m pytest -v
```

For frontend coordinate and SSE tests, run `npm test` from `frontend/`. These tests cover centered padding, portrait and landscape cases, and raw chunks split across SSE line endings.

See [ai_prompt_log.md](ai_prompt_log.md) for the initial prompt, draft excerpts and the coordinate, audio and streaming fixes.
