# AI generation and verification

## Initial prompt

> Build an event-layout review tool using Next.js with TypeScript and FastAPI. Accept an image and either a voice or text query. Transcribe recorded audio and return normalized labeled boxes plus Markdown text over SSE. Render responsive boxes over the image and include a sample festival floor plan, Docker Compose setup, and tests.

The first design used a fixed overlay container, parsed model markup one network chunk at a time, and used a fixed WAV upload name. The [draft excerpts](audit/initial_draft.txt) retain the three relevant portions.

## Finding 1 — Letterbox offset

If a tall image is centered in a wide frame, the image starts after the horizontal margin. Applying the box math to the frame shifts and stretches the annotation.

```diff
- x = containerWidth * xmin / 1000
+ image = contain(naturalWidth, naturalHeight, viewportWidth, viewportHeight)
+ x = image.x + image.width * xmin / 1000
```

`frontend/src/lib/geometry.ts` maps the normalized coordinates into the visible image rectangle. `GroundingCanvas.tsx` observes resizes and projects the SVG layer again. Tests pin all four coordinates for square, portrait and padded landscape stages.

## Finding 2 — Split markup and stream frames

A model can return half of a box tag in one delta and the rest in another. A regex run independently across both fragments loses the box.

```diff
- for match in tag_regex.finditer(fragment): publish(match)
+ for kind, body in parser.feed(fragment): publish(kind, body)
```

The backend accounts for partial opening and closing tags. The frontend independently buffers raw bytes and parses complete SSE frames. Both use bounded buffers. Tests split an entire tag or frame character by character.

## Finding 3 — Media container mismatch

A recorder can produce WebM/Opus or MP4 even if a prototype labels everything as WAV.

```diff
- ("recording.wav", raw, "audio/wav")
+ ("recording.webm", raw, "audio/webm")  # after checking the WebM header
```

`backend/src/media_processor.py` checks the header and builds the correct provider file tuple. In local mode, FFmpeg converts it to mono 16 kHz PCM before Vosk runs. Media sizes, decoded duration, concurrent jobs and execution time are bounded.
