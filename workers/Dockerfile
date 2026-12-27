# Build from the repository root: docker build -f workers/Dockerfile .
FROM python:3.11-slim
WORKDIR /app

COPY api/pyproject.toml api/pyproject.toml
COPY api/app api/app
RUN pip install --no-cache-dir ./api "livekit>=1,<2" "websockets>=14,<16"

COPY workers workers

RUN useradd --system --no-create-home worker
USER worker
EXPOSE 8001
CMD ["python", "-m", "workers"]
