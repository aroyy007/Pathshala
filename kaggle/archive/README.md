# Archived Kaggle outputs

The raw results of the Kaggle OCR and embedding runs, kept so nobody has to repeat the GPU work.

| File | Contents | Status |
| --- | --- | --- |
| `ocr-checkpoints-hsc-latest.zip` | Per-page OCR checkpoints for HSC-1 (350 files) and HSC-2 (352) | Latest, complete |
| `ocr-checkpoints-ssc.zip` | Per-page OCR checkpoints for SSC-1 (266) and SSC-2 (220) | Complete |
| `indexes-all4-v5-latest.zip` | Immutable v5 indexes for all four books (`chunks.json`, `pages.json`, `vectors.npy`, `manifest.json`, `source.pdf`) | **Active** |
| `indexes-ssc-older.zip` | Earlier SSC indexes | Superseded |
| `ocr-checkpoints-hsc-partial-older.zip` | HSC-2 checkpoints, only 188 files | Superseded, kept for history |

`SHA256SUMS` lists checksums: `shasum -a 256 -c SHA256SUMS`.

## Use them
```bash
# skip OCR: import the ready-made indexes
.venv/bin/python backend/scripts/import_kaggle_indexes.py kaggle/archive/indexes-all4-v5-latest.zip --activate-unreviewed

# re-index with a new pipeline without redoing OCR: unzip the checkpoints into your Kaggle run
# (kaggle/RUN-ALL-KAGGLE.md, "resume"), then rerun only the index stage
```

## Rights and quality
- The content is derived from NCTB textbooks (OCR text and the source PDFs). NCTB is the source; check its terms before reusing this beyond study and research.
- OCR is not human-reviewed (`manual_review_complete: false`); some Bangla text has misreads. Raw OCR is never edited; fixes are applied at index time (`kaggle/ocr_corrections.json`).
- Never add exam guides or other copyrighted books to this folder.
