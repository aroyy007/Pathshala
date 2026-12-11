<div align="center">

<img src="docs/assets/banner.gif" alt="Pathshala: study SSC and HSC Bangla with AI" width="100%">

# Pathshala

**An open-source study companion for SSC and HSC Bangla.**
Ask in Bangla, English or Banglish. Get answers that point to the exact textbook page, then turn any lesson into a quiz, flashcards, slides, a mind map, a podcast-style audio overview or board-style exam practice.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Python](https://img.shields.io/badge/python-3.9%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[Features](#features) · [How it works](#how-it-works) · [Quick start](#quick-start) · [Deploy](#deploy) · [Contribute](#contributing) · [Docs](#documentation)

</div>

<br>

<img src="docs/assets/landing.png" alt="Pathshala landing page" width="100%">

## Why Pathshala

A student with a Bangla textbook usually has two choices: search the PDF by hand, or ask a general chatbot that may invent a page number. Pathshala does neither. Every answer and every generated study item is built **only from the four NCTB textbooks** and carries a **verbatim quote and PDF page** that the server checks before showing it. If the book does not say it, Pathshala says so.

| Textbook | Level |
| --- | --- |
| বাংলা সাহিত্য | SSC, first paper |
| বাংলা ব্যাকরণ | SSC, second paper |
| সাহিত্যপাঠ | HSC, first paper |
| বাংলা দ্বিতীয় পত্র | HSC, second paper |

## Features

<table>
<tr>
<td width="50%" valign="top">

### Grounded Q&A
Ask in Bangla, English or Banglish ("onupomer mama ke?"). Retrieval combines dense embeddings and BM25, the model answers from the retrieved passages only, and each citation opens the source page.

</td>
<td width="50%" valign="top">
<img src="docs/assets/chat.png" alt="A cited answer in the chat view">
</td>
</tr>
</table>

### Study Studio

Pick a lesson and generate material from that lesson's whole text. Each item must quote the book exactly, or it is dropped.

| | |
| --- | --- |
| **Quiz** | Multiple choice with the reason and the source page for each answer. |
| **Flashcards** | Terms, people, events and rules, one idea per card. |
| **Slide deck** | A short deck that walks through the lesson. |
| **Study report** | Overview, background, summary, themes and key terms. |
| **Mind map** | Collapsible branches, every point linked to a page. |
| **Audio overview** | A two-host spoken conversation about the lesson (Gemini text-to-speech) with a transcript. |
| **Exam MCQs** | Board-style: জ্ঞান / অনুধাবন / প্রয়োগ / উচ্চতর দক্ষতা levels and বহুপদী (i, ii, iii) questions. |
| **সৃজনশীল প্রশ্ন** | An AI-written উদ্দীপক with ক (1) খ (2) গ (3) ঘ (4) parts and model answers that quote the lesson. |

<p align="center"><img src="docs/assets/studio.gif" alt="Study Studio: quiz, exam MCQs and mind map" width="70%"></p>

<table>
<tr>
<td width="50%"><img src="docs/assets/exam-creative.png" alt="A creative question with uddipak and ka kha ga gha parts"></td>
<td width="50%"><img src="docs/assets/mindmap.png" alt="A mind map for a lesson"></td>
</tr>
</table>

### Also in the box
- **Bangla and English interface** across every page, with a language toggle and Bangla numerals.
- **Exam-style answers:** a question such as "ঘ, ৪ নম্বর, বিশ্লেষণ কর" gets an answer shaped to its marks.
- **Saved answers, feedback, conversation history** (private to the browser, deleted after 24 hours).
- **Honest abstention:** `insufficient_evidence` and `needs_clarification` are first-class answers, not errors.
- **Cost and abuse controls:** per-visitor and per-address rate limits and a daily cap on paid model calls.
- **Offline-friendly study material:** generated items are cached in SQLite and can be pre-built in bulk.

<p align="center"><img src="docs/assets/tour.gif" alt="A tour of the Pathshala landing page" width="70%"></p>

## How it works

```mermaid
flowchart LR
    PDF[NCTB textbook PDFs] --> OCR[OCR: PaddleOCR-VL + Tesseract fallback]
    OCR --> IDX[Chunk, clean, embed: Qwen3-Embedding]
    IDX --> STORE[(Immutable index: vectors + chunks + pages)]

    Q[Student question] --> R[Hybrid retrieval: dense + BM25 + RRF]
    STORE --> R
    R --> G[Gemini answers from passages only]
    G --> V{Every quote verbatim in the passage?}
    V -- yes --> A[Answer with page links]
    V -- no --> X[Retry once, else refuse]

    L[Lesson map] --> S[Study Studio: whole lesson text]
    STORE --> S
    S --> GS[Gemini structured JSON]
    GS --> VS{Per-item quote check}
    VS --> C[(SQLite cache)]
```

**The trust rule:** the model never gets to cite from memory. A quote that is not found, character for character (whitespace and quote-mark style aside), in the passage it names is rejected. Items that fail are dropped, and a lesson that cannot yield enough verified items returns an error instead of weak material.

### Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, hand-made i18n (EN / বাংলা), pixel-art landing |
| API | FastAPI, Pydantic, SQLite (WAL) |
| Retrieval | Qwen3-Embedding-0.6B, BM25 (`rank-bm25`), reciprocal-rank fusion, Banglish query expansion |
| Generation | Google Gemini (answers and study material), Gemini TTS (audio overview) |
| Indexing | Kaggle GPU notebooks: PaddleOCR-VL, Tesseract fallback, sentence-overlap chunking |
| Ops | Docker, Caddy, Railway or any VM, Vercel for the web app |

## Quick start

You need Python 3.9+ (3.12 recommended), Node 20+ with pnpm, a [Gemini API key](https://aistudio.google.com/apikey), and the four book indexes (see [Build the indexes](#build-the-indexes)).

```bash
git clone https://github.com/aroyy007/Pathshala-SSC-HSC-learning-workspace.git pathshala
cd pathshala
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.lock
pnpm --dir frontend install --frozen-lockfile
cp .env.example .env        # add GEMINI_API_KEY
```

```bash
make dev-api     # FastAPI on http://127.0.0.1:8000
make dev-web     # Vite on http://127.0.0.1:5173 (proxies /api)
```

Checks: `make test`, `make lint`, `make build`.

> The textbook PDFs and indexes are **not** in this repository (see [Source rights](#source-rights)). Without indexes the app starts, but the books show as "being prepared".

### Build the indexes

OCR and embedding need a GPU, so they run on Kaggle (free tier works). Follow [kaggle/RUN-ALL-KAGGLE.md](kaggle/RUN-ALL-KAGGLE.md), then import the result:

```bash
.venv/bin/python backend/scripts/import_kaggle_indexes.py /path/to/pathshala-indexes.zip --activate-unreviewed
```

The importer validates hashes, vector shapes, page mappings and duplicate IDs. `--activate-unreviewed` is for development: a production index should pass the OCR review gate first.

### Pre-generate study material

Students should not wait for a model. Build the cache ahead of time:

```bash
python backend/scripts/make_studio.py --book hsc-2026-bangla-1 --lesson L05
python backend/scripts/make_studio.py --book all --kinds quiz,flashcards,exam_mcq,exam_creative --languages bn
```

It skips items already cached (`--force` rebuilds, `--limit N` stops after N). Gemini sometimes answers 503 under load; just run it again.

### Measure retrieval

```bash
python backend/scripts/evaluate.py evals/golden_ssc_draft.jsonl
python backend/scripts/evaluate.py evals/golden_hsc_draft.jsonl --compare artifacts/before.json
```

On the current draft sets (25 SSC and 36 HSC questions), the page is in the top five for roughly 89 to 92 percent of questions. These sets are small and unreviewed; treat the numbers as a regression check, not a benchmark.

## Deploy

The web app and the API are one container: FastAPI serves the built React app.

| Target | Guide |
| --- | --- |
| Railway (paid, easiest) | [docs/RAILWAY.md](docs/RAILWAY.md) |
| Free VM (Oracle Cloud Always Free) with Docker Compose + Caddy | [docs/ORACLE.md](docs/ORACLE.md) |
| Web app on **Vercel**, API elsewhere | [docs/VERCEL.md](docs/VERCEL.md) |

The API needs about 3 to 4 GB of RAM because the query-embedding model runs inside it, and a persistent disk for SQLite and the indexes, so it cannot run on serverless platforms.

## Project layout

```text
.
├── frontend/                  React/Vite app (landing, chat, Study Studio, i18n)
├── backend/eduapp/
│   ├── api/                   routes, security middleware, rate limits
│   ├── chat/                  question answering use case
│   ├── retrieval/             embeddings, hybrid search, Banglish expansion
│   ├── generation/            Gemini clients, quote validation
│   ├── studio/                lesson maps, prompts, validators, TTS audio
│   ├── storage/               SQLite store
│   └── ingestion/             PDF and OCR helpers
├── backend/scripts/           import, evaluate, pre-generate, export seed
├── kaggle/                    GPU OCR + indexing notebooks and lesson maps
├── evals/                     golden retrieval questions
├── docs/                      architecture, API, data, deployment, ADRs
└── Dockerfile, railway.json, docker-compose.yml
```

## Status

Honest summary of where the project is:

- **Works:** grounded chat, all eight Study Studio types, bilingual UI, rate limits, deploy configs, 69 backend tests.
- **Unreviewed:** the OCR text of the four books has not had a full human review (`manual_review_complete` is `false`), so some Bangla in quotes has OCR errors. Generated questions and model answers have had only spot checks.
- **Not yet:** user accounts, durable multi-instance storage, a real exam-paper corpus, and a video overview.

Do not present answers as authoritative exam keys. Students should verify important answers in the book, and the app says so.

## Contributing

Contributions are very welcome, especially from students and teachers who know what a good Bangla exam answer looks like.

**Good first areas**
- Review and fix OCR errors (the list of word fixes lives in `kaggle/` and is applied at index time).
- Grow the golden question sets in `evals/` (hard cases: stories, poems, grammar, exam-style).
- Improve the Bangla UI copy and accessibility (screen readers, keyboard, low-end phones).
- Add a re-ranker, or better Banglish normalisation, and show the before/after metrics.
- New study formats: timelines, glossary, spaced-repetition scheduling, printable PDFs.
- Support more books or subjects (the lesson map format is a small JSON file).
- Replace the in-memory limits with Redis and SQLite with Postgres for multi-instance hosting.

**How to contribute**
1. Open an issue describing the change, or pick one of the ideas above and say you are on it.
2. Branch from `main` (`feat/...`, `fix/...`, `docs/...`).
3. Run `make test lint build`. Retrieval changes need an evaluation comparison; API changes need updated docs and tests.
4. Open a pull request that says what changed, why, and how you checked it.

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. **Never commit** PDFs, OCR dumps, indexes, model caches, `.env` files or API keys.

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [API reference](docs/API.md) · [Data and indexing](docs/DATA-AND-INDEXING.md) · [Evaluation](docs/EVALUATION.md) · [Deployment](docs/DEPLOYMENT.md) · [Security](docs/SECURITY.md) · [Product requirements](docs/PRD.md) · [Technical requirements](docs/TRD.md) · [UI/UX](docs/UIUX.md) · [Domain glossary](CONTEXT.md) · [ADRs](docs/adr/)

## Source rights

The code is MIT licensed ([LICENSE](LICENSE)). The licence does **not** cover the textbooks, their OCR text, embeddings, or material generated from them: those come from NCTB publications. Check the rights for any source before you publish a corpus or run a public service. Do not add commercial exam guides to the index. Generated questions and answers are AI-written practice material, not official solutions.

## Credits

- Textbooks: National Curriculum and Textbook Board (NCTB), Bangladesh.
- Bangla web font: Lipighor *Jashir Abhyuday*. Its licence requires the author's permission for web use, so the font file is not in this repository and the site falls back to Noto Sans Bengali unless you add the file yourself (`frontend/public/fonts/`).
- Models and tools: Qwen3-Embedding, PaddleOCR-VL, Tesseract, Google Gemini, FastAPI, React, Vite.

<div align="center"><sub>Made for students who deserve a patient teacher at 2 a.m.</sub></div>
