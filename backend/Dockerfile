FROM python:3.11-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.10 /uv /usr/local/bin/uv
ENV UV_PYTHON_DOWNLOADS=never UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg curl unzip && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /opt/speech \
    && curl --fail --silent --show-error --retry 2 --max-time 90 https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip -o /tmp/vosk.zip \
    && unzip -q /tmp/vosk.zip -d /opt/speech && rm /tmp/vosk.zip
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project && useradd --system --uid 10001 lens
COPY backend/src ./src
COPY backend/tests ./tests
COPY frontend/public/venue-layout.png /frontend/public/venue-layout.png
ENV VOSK_MODEL_PATH=/opt/speech/vosk-model-small-en-us-0.15
USER lens
EXPOSE 8000
CMD ["uvicorn","src.main:app","--host","0.0.0.0","--port","8000"]
