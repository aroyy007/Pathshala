---
status: accepted
---

# Layered backend packages

The backend is split by responsibility so that each layer can be tested and replaced on its own. Dependencies point one way: `api` → `chat` → (`retrieval`, `generation`) and `api` → `storage`. `ingestion` is offline and may use `retrieval` but is never imported by the request path. `config` and `catalog` have no internal dependencies.

| Package | Owns | Must not import |
| --- | --- | --- |
| `api/` | HTTP contracts, routers, owner cookie, origin and size guards, rate and concurrency limits | `ingestion` |
| `chat/` | The answer use case: follow-up resolution, Banglish expansion, retrieval, generation | `api`, `storage` |
| `retrieval/` | Text utilities, embedding model, immutable index loading, dense + BM25 + RRF, Banglish variants | `api`, `generation` |
| `generation/` | Gemini call, structured parsing, exact-quote validation, provider errors | `api`, `retrieval` |
| `storage/` | SQLite sessions, messages, saved answers, feedback, retention | `retrieval`, `generation` |
| `ingestion/` | PDF extraction, OCR fallback, chunking, local index activation | `api`, `chat` |

`app.py` is a thin factory: it installs middleware, includes routers and mounts the built client. `eduapp.app:app` stays the stable entry point.

Consequence: a PostgreSQL/pgvector swap touches `storage/` and `retrieval/index.py` only; adding a second LLM provider means a new module in `generation/` selected by `chat/`.
