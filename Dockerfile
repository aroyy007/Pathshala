# One container: builds the React app, then serves it and the API from a single FastAPI process.
FROM node:22-slim AS web
WORKDIR /web
RUN corepack enable
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1 HF_HOME=/opt/hf EDUAPP_DATA_DIR=/data EDUAPP_SKIP_DOTENV=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
# CPU-only torch is ~200 MB instead of ~2 GB with CUDA libraries; the server has no GPU.
RUN pip install torch --index-url https://download.pytorch.org/whl/cpu \
 && pip install -r backend/requirements.txt
# Bake the embedding model into the image so the first student question does not wait for a 1.2 GB download.
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('Qwen/Qwen3-Embedding-0.6B', cache_folder='/data/models')" \
 && mkdir -p /opt/models && mv /data/models /opt/models/hub
COPY backend/ backend/
COPY kaggle/lessons.json kaggle/lessons.json
COPY --from=web /web/dist frontend/dist
COPY start.sh ./
RUN chmod +x start.sh
EXPOSE 8000
CMD ["./start.sh"]
