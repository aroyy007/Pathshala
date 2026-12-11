# Retrieval evaluation

`golden_ssc_draft.jsonl` is a **draft** golden set: 25 questions (SSC Bangla 1 and 2) with the PDF page that holds the answer.

- Labels were written from the OCR text of each page, not checked against the rendered PDF, so every row has `"verified": false`.
  Open the PDF page for each row and fix or remove it before quoting the numbers anywhere (thesis, CV, README).
- Questions mix Bangla, English and Banglish (`tags`) and several topic types (grammar, story, biography, glossary, ...).
- 25 questions is a smoke test, not a benchmark. Many are phrased close to the page text, so scores are probably optimistic.
  Add 30-50 questions in the way students actually ask (indirect, exam-style, Banglish), plus HSC rows once those books are indexed.

`golden_hsc_draft.jsonl` is the matching **draft** for the HSC books: 36 questions (20 for `hsc-2026-bangla-1`, 16 for `hsc-2026-bangla-2`).
Pages were found by searching the OCR text for the phrase that answers each question, so they are as unverified as the SSC rows
(`"verified": false`). Most rows are author-intro facts or short grammar/glossary lookups, which are easy; add indirect,
multi-sentence questions (story characters, poem meaning, exam-style) before treating the numbers as a benchmark.

Row format (one JSON object per line):

```json
{"id": "b2-06", "book_id": "ssc-2026-bangla-2", "question": "...", "relevant_pages": [60], "tags": ["en", "grammar"], "verified": true}
```

`relevant_pages` are one-based PDF pages (the same numbers the app cites). List more than one page when the answer spans pages.

## Running

```bash
make evaluate DATASET=evals/golden_ssc_draft.jsonl          # same as: python backend/scripts/evaluate.py <dataset>
python backend/scripts/evaluate.py evals/golden_ssc_draft.jsonl --mode dense    # ablations: hybrid (default, what the app uses) | dense | bm25
python backend/scripts/evaluate.py evals/golden_ssc_draft.jsonl --output artifacts/after.json --compare artifacts/before.json
```

It needs an active index in `data/indexes/` (see `backend/scripts/import_kaggle_indexes.py`) and the embedding model.
The report contains hit@k, page-recall@k and MRR@k for k = 1, 3, 5, 10, a breakdown per book and per tag, and the list of questions missed at top-5.
Run it before and after every retrieval or indexing change and keep both JSON files; that is the evidence a change helped.

Metrics are over the top-k retrieved chunks (the same page can appear twice). This measures whether the right page is retrieved. It does not measure whether the generated answer is correct or grounded; that needs a separate answer-level check.
