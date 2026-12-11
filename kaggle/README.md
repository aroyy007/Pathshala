# Kaggle GPU indexing runbook

The two ready-to-run notebooks are the recommended path when Kaggle session time is limited:

- [01_ssc_books.ipynb](01_ssc_books.ipynb) — OCR and index both SSC books, then download `ssc-indexes.zip` and `ssc-ocr-checkpoints.zip`.
- [02_hsc_books_and_final_index.ipynb](02_hsc_books_and_final_index.ipynb) — restore those artifacts, OCR and index both HSC books, then download the final `pathshala-indexes.zip` containing all four books.

`RUN-ALL-KAGGLE.md` remains the canonical copy-paste reference. This page explains the inputs, privacy boundary, and import handoff; use the linked notebooks or runbook for the current isolated PaddleOCR environment and resumable group commands.

## Expected time

The corpus has 1,186 PDF pages. OCR is the long stage and uses the GPU-backed PaddleOCR process plus CPU rendering; Qwen embedding uses the GPU. A first run can exceed a Kaggle session limit, especially when the PaddleOCR model must be downloaded. The pipeline checkpoints every OCR page, so the four books should be run as separate resumable jobs when a single session is not long enough.

## Time budget and resuming

Kaggle limits both a single session and your weekly GPU quota, and `/kaggle/working` is lost when an interactive session ends unless you save a version. Published limits are not consistent across sources (9 h vs 12 h per GPU session; weekly quota around 30 h), so check the quota shown on your account before starting.

OCR is the only long stage and its speed on a T4 has **not been measured for this corpus**. Both notebooks therefore:

- pass `--time-budget-minutes` (`OCR_BUDGET_MIN`, default 450). When the budget is spent the builder stops starting new pages, writes `/kaggle/working/pathshala-ocr-checkpoints.zip`, and exits with code 75.
- always write that checkpoint zip at the end of the OCR stage too, so HSC pages are saved before embedding starts.
- start with an optional restore cell: attach the earlier `pathshala-ocr-checkpoints.zip` as a notebook input and rerun, and OCR continues from the last completed page.

Read the per-book line the builder prints after OCR (`pages in N min; methods={...}`) to measure real minutes per page, then size `OCR_BUDGET_MIN` and the SSC/HSC split from that. For long runs prefer **Save Version → Save & Run All**, which keeps running without the browser open and persists the outputs.

## Prepare the Kaggle notebook

1. Create a private Kaggle dataset containing these exact filenames:
   - `ssc-2026-bangla-1.pdf`
   - `ssc-2026-bangla-2.pdf`
   - `hsc-2026-bangla-1.pdf`
   - `hsc-2026-bangla-2.pdf`
2. Attach that dataset and this repository (or upload `build_indexes.py`).
3. Enable a GPU accelerator. Enable Internet for the initial model/package download.
4. Do not put Gemini or Hugging Face keys in notebook cells. Qwen3-Embedding-0.6B is public and normally needs no token.

For the exact cell-by-cell sequence, open [RUN-ALL-KAGGLE.md](RUN-ALL-KAGGLE.md). It runs SSC first, then HSC, and packages the final four-book archive. The older compact command below is suitable only when the runtime and installed OCR environment are already known to work.

Run these notebook cells:

```bash
!apt-get update -qq
!apt-get install -y -qq tesseract-ocr tesseract-ocr-ben
!pip install -q -r /kaggle/input/REPOSITORY_DATASET/kaggle/requirements.txt
```

Replace `REPOSITORY_DATASET` with the attached repository dataset directory shown under `/kaggle/input`.

```bash
!python /kaggle/input/REPOSITORY_DATASET/kaggle/build_indexes.py --book all --ocr-workers 2 --embed-batch-size 32
```

For a T4 GPU, start with batch size 32. Reduce it to 16 or 8 after a CUDA out-of-memory error. Increasing OCR workers above the Kaggle CPU allocation usually makes the run slower.

The current builder uses clean sentence overlap. OCR checkpoints stay on `kaggle-paddle-vl-clean-sentence-overlap-v3` (so saved pages remain valid), while the index/chunk view is `...-v4`: it keeps the Bengali danda (the old `v3` index stripped every `।` because the foreign-script filter covered the Devanagari block), applies exact-word fixes for known PaddleOCR conjunct misreads (`কিষ্ট`→`কিন্তু`, `ত্রিয়া`→`ক্রিয়া`, ...) and excludes pages that are mostly junk (LaTeX/table hallucinations, replacement characters). Excluded pages are listed in `manifest.json` under `excluded_pages` and count as `review_pages`, so `usable_pages` is accurate. Raw OCR text in the checkpoints is never modified, so re-indexing needs no OCR. To repair an archive produced by an older builder, keep the existing OCR checkpoint directories, replace `build_indexes.py` with the current version, and rerun only the index stage for the relevant group. This reuses OCR and regenerates chunks/vectors with a new immutable pipeline version.

## Download and import

Download `/kaggle/working/pathshala-indexes.zip` from Notebook Output. Keep the ZIP private because it includes the source PDFs and OCR text. Place it anywhere locally and validate/import it with:

```bash
.venv/bin/python backend/scripts/import_kaggle_indexes.py /absolute/path/pathshala-indexes.zip
```

The importer validates paths, sizes, source hashes, manifests, vector shapes, finite values, chunk IDs and page mappings. It refuses to activate unreviewed output and refuses to overwrite an existing book directory. For development after you have inspected the OCR samples, explicitly use `--activate-unreviewed`; this flag does not change the manifest's review status.

Before treating an index as production-ready:

1. Compare at least 20 OCR pages per book with the rendered PDF.
2. Record corrections or exclusions.
3. Set `manual_review_complete` only through a reviewed import workflow; do not hand-edit manifests merely to bypass the gate.
4. Run `make test`, `make evaluate DATASET=...`, and real Bengali/English question checks.

The generated shape is directly compatible with the current backend:

```text
indexes/
└── {book_id}/
    ├── active.json
    ├── quality.json
    └── {version}/
        ├── chunks.json
        ├── manifest.json
        ├── pages.json
        ├── source.pdf
        └── vectors.npy
```

## Optional: verify OCR against the page image with Gemini

The word-fix table in `build_indexes.py` only covers misreads we have already seen. `backend/scripts/verify_ocr_gemini.py` finds more by sending the page image plus the OCR text to Gemini and asking only for whole words that disagree with the image. Nothing is applied automatically:

```bash
export GEMINI_API_KEY=...                       # never in a notebook cell or the repo
python backend/scripts/verify_ocr_gemini.py scan --ocr-dir ocr --pdf-dir pdfs --dry-run   # see which pages would be sent
python backend/scripts/verify_ocr_gemini.py scan --ocr-dir ocr --pdf-dir pdfs             # worst pages first; add --all for every page
python backend/scripts/verify_ocr_gemini.py transcribe --ocr-dir ocr --pdf-dir pdfs       # vision transcription of excluded/junk pages
python backend/scripts/verify_ocr_gemini.py approve --auto                                # approve consistent multi-page fixes
python backend/scripts/verify_ocr_gemini.py review                                        # then edit kaggle/ocr_corrections.json by hand
```

- `ocr` is a folder of `{book_id}/NNNN.json` checkpoints (unzip `ssc-ocr-checkpoints.zip`); `pdfs` holds the source PDFs.
- Proposals are dropped unless the `ocr` word is on the page, both sides are single Bengali words, and the edit distance is small (a rewrite is rejected). Rejections are counted in `filtered_out`.
- `ocr_corrections.json` entries are `pending` until you set `"status": "approved"`. `build_indexes.py` loads only approved entries (sibling file, or `--corrections PATH`; the notebooks copy an attached `ocr_corrections.json`). Page text keeps the raw OCR in `ocr_text` and the manifest records `corrections.word_fixes_applied` and `overridden_pages`.
- Check a sample yourself first: write the correct text for ~20 pages by hand and compare character error rate before and after. A vision model also makes conjunct mistakes, so treat approval as a human decision.
- Page images and OCR text are sent to the Gemini API. Set `GEMINI_VERIFY_MODEL` or `--model` to choose the model (default `gemini-2.5-flash`).
