# Kaggle build outputs (metadata only)

What the OCR + embedding run produced for each book, **without** any textbook content:

| File | Meaning |
| --- | --- |
| `<book>/manifest.json` | Pipeline versions, model, settings, page and chunk counts, source SHA-256, corrections applied |
| `<book>/quality.json` | Usable / review / excluded pages and whether a human has reviewed the OCR (`manual_review_complete`) |

Use them to check your own run: build the same book with `kaggle/build_indexes.py` and compare the SHA-256, page counts and chunk counts. Retrieval scores for the same indexes are in [`evals/results/v4-vs-v5.json`](../../evals/results/v4-vs-v5.json).

## Not included, on purpose
The PDFs, OCR text (`pages.json`), chunks (`chunks.json`) and vectors (`vectors.npy`) are derived from NCTB textbooks, whose redistribution terms are not settled for this repository. Generate them yourself from your own copy of the PDFs: see [`../RUN-ALL-KAGGLE.md`](../RUN-ALL-KAGGLE.md), then `backend/scripts/import_kaggle_indexes.py`.

## Running the OCR yourself
- `kaggle/01_ssc_books.ipynb` and `kaggle/02_hsc_books_and_final_index.ipynb`: upload to Kaggle (GPU), attach your PDFs as a private dataset, run. Notebooks are saved without outputs and contain no keys.
- `kaggle/build_indexes.py`: OCR with PaddleOCR-VL, clean, chunk, embed with Qwen3-Embedding; resumable per page.
- `kaggle/ocr_corrections.json`: known OCR word fixes applied at index time. Add yours by pull request.
- `backend/scripts/verify_ocr_gemini.py`: optional page-image check with Gemini that proposes more word fixes (never applied automatically).
