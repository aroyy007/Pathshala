"""Build Pathshala's four textbook indexes in a Kaggle notebook.

Input: four PDFs in any attached Kaggle dataset, named exactly as BOOKS below.
Output: /kaggle/working/pathshala-indexes.zip, compatible with data/indexes/.

PaddleOCR-VL and Qwen embeddings use the Kaggle GPU. Tesseract remains a
per-page fallback. Page checkpoints make reruns resumable inside one notebook
session. Persist the working directory as a Kaggle output to resume later.
"""
from __future__ import annotations

import argparse
import gc
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import unicodedata
import zipfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import pymupdf
from tqdm.auto import tqdm

BOOKS = {
    "ssc-2026-bangla-1": {"level": "SSC", "paper": 1, "title": "বাংলা সাহিত্য"},
    "ssc-2026-bangla-2": {"level": "SSC", "paper": 2, "title": "বাংলা ব্যাকরণ"},
    "hsc-2026-bangla-1": {"level": "HSC", "paper": 1, "title": "সাহিত্যপাঠ"},
    "hsc-2026-bangla-2": {"level": "HSC", "paper": 2, "title": "বাংলা দ্বিতীয় পত্র"},
}
BOOK_GROUPS = {
    "ssc": ["ssc-2026-bangla-1", "ssc-2026-bangla-2"],
    "hsc": ["hsc-2026-bangla-1", "hsc-2026-bangla-2"],
}
MODEL_ID = "Qwen/Qwen3-Embedding-0.6B"
PADDLE_OCR_VERSION = "v1.6"
PIPELINE_VERSION = "kaggle-paddle-vl-clean-sentence-overlap-v3"  # OCR checkpoint version: do not bump, it would invalidate saved pages
INDEX_PIPELINE_VERSION = "kaggle-paddle-vl-clean-sentence-overlap-v5"  # chunk/index view: danda kept, conjunct fixes, junk pages gated, lesson title in search_text
INPUT_ROOT = Path("/kaggle/input")
WORK_ROOT = Path("/kaggle/working/pathshala-build")
OUTPUT_ROOT = Path("/kaggle/working/pathshala-indexes")
OCR_ARCHIVE = Path("/kaggle/working/pathshala-ocr-checkpoints.zip")
# Monotonic deadline for starting new OCR pages (None = unlimited). Set by --time-budget-minutes.
DEADLINE: float | None = None


class TimeBudgetExceeded(RuntimeError):
    """Raised when the OCR time budget is spent; completed pages stay checkpointed."""


@dataclass(frozen=True)
class Settings:
    dpi: int = 250
    ocr_workers: int = 2
    embed_batch_size: int = 32
    max_tokens: int = 350
    overlap_tokens: int = 50
    minimum_bengali_chars: int = 20
    minimum_text_chars: int = 60


class PaddleVLOcr:
    """GPU document OCR with a Tesseract fallback handled by ``ocr_page``."""

    name = f"paddleocr-vl-{PADDLE_OCR_VERSION}"

    def __init__(self) -> None:
        try:
            from paddleocr import PaddleOCRVL
        except ImportError as exc:
            raise RuntimeError(
                "Install paddlepaddle-gpu and paddleocr[doc-parser] from the v2 runbook"
            ) from exc
        try:
            self.pipeline = PaddleOCRVL(
                pipeline_version=PADDLE_OCR_VERSION,
                device="gpu:0",
            )
        except TypeError:
            self.pipeline = PaddleOCRVL(pipeline_version=PADDLE_OCR_VERSION)

    def recognize(self, image_path: Path) -> str:
        with tempfile.TemporaryDirectory(prefix="paddle-result-") as scratch:
            result_dir = Path(scratch)
            results = list(self.pipeline.predict(str(image_path)))
            for result in results:
                result.save_to_markdown(save_path=str(result_dir))
            markdown = []
            for output in sorted(result_dir.rglob("*.md")):
                markdown.append(output.read_text(encoding="utf-8", errors="replace"))
            text = "\n".join(markdown)
            text = re.sub(r"!\[[^]]*]\([^)]*\)", "", text)
            text = re.sub(r"<[^>]+>", " ", text)
            text = re.sub(r"^#{1,6}\s*", "", text, flags=re.MULTILINE)
            return normalize(text)

    def close(self) -> None:
        del self.pipeline
        gc.collect()


class TesseractOcr:
    name = "tesseract-ben-eng"

    def recognize(self, image_path: Path) -> str:
        process = subprocess.run(
            ["tesseract", str(image_path), "stdout", "-l", "ben+eng", "--psm", "3"],
            capture_output=True,
            text=True,
            timeout=180,
            env=os.environ | {"OMP_THREAD_LIMIT": "1"},
        )
        if process.returncode:
            raise RuntimeError(f"Tesseract failed: {process.stderr[-300:]}")
        return normalize(process.stdout)

    def close(self) -> None:
        return None


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text)
    text = text.replace("\u00ad", "").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


LATEX_BLOCK = re.compile(r"\$\$.*?\$\$|\\\[.*?\\\]|\\begin\{[^}]+\}.*?\\end\{[^}]+\}", re.S)
FOREIGN_SCRIPT = re.compile(
    r"[\u0900-\u0963\u0966-\u097f\u0b80-\u0bff\u0c00-\u0c7f\u0c80-\u0cff"
    r"\u0d00-\u0d7f\u0e00-\u0e7f\u0f00-\u0fff\u1100-\u11ff"
    r"\u1200-\u137f\u3040-\u30ff\u3400-\u9fff\U0001f000-\U0001ffff]"
)


# PaddleOCR-VL systematically misreads some Bengali conjuncts. These are exact, evidence-based word
# fixes applied to the retrieval view only (the page checkpoint keeps the raw OCR text). A blanket
# "ষ্ক -> ক্ষ" rule is deliberately NOT used: আবিষ্কার, পরিষ্কার, মস্তিষ্ক, নিষ্ক্রিয় are correct.
CONJUNCT_FIXES = [
    (re.compile(r"(?<![\u0980-\u09ff])কিষ্ট(?![\u0980-\u09ff])"), "কিন্তু"),
    (re.compile(r"(?<![\u0980-\u09ff])কিষ্কু(?![\u0980-\u09ff])"), "কিন্তু"),
    (re.compile(r"(?<![\u0980-\u09ff])তীষ্ক"), "তীক্ষ্ণ"),
    (re.compile(r"(?<![\u0980-\u09ff])শৌষ্য"), "শৌর্য"),
    (re.compile(r"(?<![\u0980-\u09ff])তিত্তিকা"), "তিতিক্ষা"),
    (re.compile(r"(?<![\u0980-\u09ff])ত্রিয়া"), "ক্রিয়া"),
    (re.compile(r"(?<![\u0980-\u09ff])প্রতিত্রিয়া"), "প্রতিক্রিয়া"),
]


def fix_conjuncts(text: str) -> str:
    for pattern, replacement in CONJUNCT_FIXES:
        text = pattern.sub(replacement, text)
    return text


LATEX_TOKEN = re.compile(r"\\(?:begin|end|mathrm|mathbf|text|quad|underline|array|aligned)\b|\\\[|\\\]")


def retrieval_exclusion(text: str) -> str | None:
    """Return a reason when a page's OCR is too corrupted to retrieve from, else None.

    Genuine Bengali pages only carry a handful of stray foreign glyphs. Pages where the VLM
    hallucinated Tibetan/CJK/Telugu characters or LaTeX table markup (for example sandhi tables)
    would otherwise inject junk passages that can be cited as evidence.
    """
    foreign = len(FOREIGN_SCRIPT.findall(text))
    latex = len(LATEX_TOKEN.findall(text))
    if "�" in text and (foreign >= 20 or latex >= 5):
        return "replacement_characters_with_junk"
    if latex >= 20:
        return "latex_or_table_markup"
    # Stray glyphs from decorative art are simply stripped by clean_chunk_text. Only drop a page when
    # most of it was junk, so real Bengali content on mixed pages stays searchable.
    removed = len(text) - len(clean_chunk_text(text))
    if removed >= 400 and removed > len(text) * 0.5:
        return "mostly_junk"
    return None


CORRECTIONS_FILE = Path(__file__).resolve().with_name("ocr_corrections.json")
LESSONS_FILE = Path(__file__).resolve().with_name("lessons.json")


def load_lessons(path: Path | None = None) -> dict[str, list[dict]]:
    """Lesson start pages per book (from each book's printed contents page); {} when the file is absent."""
    path = path or LESSONS_FILE
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    return {
        book_id: sorted(items, key=lambda item: item["pdf_page"])
        for book_id, items in data.items()
        if book_id in BOOKS
    }


def lesson_for_page(lessons: list[dict], page: int) -> dict | None:
    """The lesson a PDF page belongs to: the last one starting on or before it."""
    current = None
    for lesson in lessons:
        if lesson["pdf_page"] > page:
            break
        current = lesson
    return current
_BN = "\u0980-\u09ff"


def load_corrections(path: Path | None) -> dict:
    """Load human-approved corrections produced by backend/scripts/verify_ocr_gemini.py.

    Only entries with status == "approved" are used, so nothing from a model is applied silently.
    """
    result = {"words": {}, "scoped": {}, "overrides": {}}
    if path is None or not Path(path).is_file():
        return result
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    for entry in data.get("word_corrections", []):
        if entry.get("status") != "approved" or not entry.get("ocr") or not entry.get("image"):
            continue
        if entry.get("scope") == "page" and entry.get("pages"):
            for key in entry["pages"]:
                result["scoped"].setdefault(key, []).append((entry["ocr"], entry["image"]))
        else:
            result["words"][entry["ocr"]] = entry["image"]
    for entry in data.get("page_overrides", []):
        if entry.get("status") == "approved" and entry.get("text") and entry.get("page_key"):
            result["overrides"][entry["page_key"]] = entry["text"]
    return result


def _replace_word(text: str, old: str, new: str) -> tuple[str, int]:
    return re.subn(rf"(?<![{_BN}]){re.escape(old)}(?![{_BN}])", new, text)


def apply_corrections(pages: list[dict], book_id: str, corrections: dict) -> list[dict]:
    """Return pages with approved word fixes / vision overrides applied. Input records are not mutated."""
    if not (corrections["words"] or corrections["scoped"] or corrections["overrides"]):
        return pages
    out = []
    for page in pages:
        key = f"{book_id}:{page['page']}"
        if key in corrections["overrides"]:
            out.append(
                {
                    **page,
                    "ocr_text": page["text"],
                    "text": normalize(corrections["overrides"][key]),
                    "status": "ok",
                    "override": "gemini-vision-transcription",
                    "corrections_applied": 0,
                }
            )
            continue
        text, count = page["text"], 0
        for old, new in corrections["scoped"].get(key, []):
            text, n = _replace_word(text, old, new)
            count += n
        for old, new in corrections["words"].items():
            text, n = _replace_word(text, old, new)
            count += n
        out.append({**page, "ocr_text": page["text"], "text": text, "corrections_applied": count} if count else page)
    return out


def apply_retrieval_gate(pages: list[dict]) -> list[dict]:
    """Mark unusable pages as `review` in memory (checkpoints on disk are untouched)."""
    gated = []
    for page in pages:
        reason = retrieval_exclusion(page["text"]) if page["status"] == "ok" else None
        if reason:
            page = {**page, "status": "review", "exclusion_reason": reason}
        page["quality_flags"] = quality_flags(page["text"])
        gated.append(page)
    return gated


def clean_chunk_text(text: str) -> str:
    """Remove OCR formatting/script artifacts before retrieval indexing.

    The page checkpoint remains unchanged for audit/re-OCR. This clean view
    prevents Paddle's table markup and stray foreign glyphs from entering the
    semantic index while preserving Bengali, ASCII, punctuation and digits.
    """
    text = fix_conjuncts(text)
    text = LATEX_BLOCK.sub(" ", text)
    text = text.replace("�", "")
    text = FOREIGN_SCRIPT.sub(" ", text)
    lines = []
    for line in text.splitlines():
        line = normalize(line)
        if not line:
            continue
        words = line.split()
        if len(words) >= 4 and len(set(words)) == 1:
            continue
        lines.append(line)
    return normalize("\n".join(lines))


def bengali_chars(text: str) -> int:
    return sum("\u0980" <= char <= "\u09ff" for char in text)


def quality_flags(text: str) -> list[str]:
    flags = []
    if "�" in text:
        flags.append("replacement_character")
    if len(FOREIGN_SCRIPT.findall(text)) >= 100:
        flags.append("heavy_foreign_script")
    if LATEX_BLOCK.search(text):
        flags.append("latex_or_table_markup")
    lines = [normalize(line) for line in text.splitlines() if normalize(line)]
    if any(len(line.split()) >= 4 and len(set(line.split())) == 1 for line in lines):
        flags.append("repeated_token_line")
    return flags


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def locate_pdfs(book_ids: list[str]) -> dict[str, Path]:
    located = {}
    for book_id in book_ids:
        matches = list(INPUT_ROOT.rglob(f"{book_id}.pdf"))
        if len(matches) != 1:
            raise RuntimeError(
                f"Expected exactly one {book_id}.pdf under {INPUT_ROOT}; found {len(matches)}"
            )
        if matches[0].stat().st_size > 100 * 1024 * 1024:
            raise RuntimeError(f"{matches[0].name} exceeds the 100 MB input limit")
        with matches[0].open("rb") as stream:
            if stream.read(5) != b"%PDF-":
                raise RuntimeError(f"{matches[0].name} is not a PDF")
        located[book_id] = matches[0]
    return located


def check_ocr() -> str:
    binary = shutil.which("tesseract")
    if not binary:
        raise RuntimeError("Tesseract is missing; run the setup cell in kaggle/README.md")
    languages = subprocess.run(
        [binary, "--list-langs"], capture_output=True, text=True, check=True
    ).stdout.splitlines()
    if "ben" not in languages or "eng" not in languages:
        raise RuntimeError("Tesseract Bengali and English language data are required")
    return subprocess.run(
        [binary, "--version"], capture_output=True, text=True, check=True
    ).stdout.splitlines()[0]


def native_page_text(pdf_path: Path, page_index: int) -> str:
    with pymupdf.open(pdf_path) as pdf:
        return normalize(pdf[page_index].get_text("text", sort=True))


def ocr_page(
    pdf_path: Path,
    page_index: int,
    cache_dir: Path,
    source_hash: str,
    settings: Settings,
    tesseract_version: str,
    primary_ocr,
    cache_only: bool = False,
) -> dict:
    checkpoint = cache_dir / f"{page_index + 1:04d}.json"
    if checkpoint.exists():
        saved = json.loads(checkpoint.read_text())
        if (
            saved.get("source_sha256") == source_hash
            and saved.get("pipeline") == PIPELINE_VERSION
            and saved.get("primary_ocr") == primary_ocr.name
        ):
            return saved
    if cache_only:
        raise RuntimeError(
            f"Missing valid PaddleOCR checkpoint for {pdf_path.name} page {page_index + 1}. "
            "Run --stage ocr first."
        )
    if DEADLINE is not None and time.monotonic() > DEADLINE:
        raise TimeBudgetExceeded(f"{pdf_path.name} page {page_index + 1}")

    raw_text = native_page_text(pdf_path, page_index)
    text = raw_text
    method = "native"
    candidates = {}
    if len(text) < settings.minimum_text_chars or bengali_chars(text) < settings.minimum_bengali_chars:
        with tempfile.TemporaryDirectory(prefix="ocr-") as scratch:
            image_path = Path(scratch) / "page.png"
            with pymupdf.open(pdf_path) as pdf:
                colorspace = (
                    pymupdf.csRGB
                    if primary_ocr.name.startswith("paddleocr-vl")
                    else pymupdf.csGRAY
                )
                pixmap = pdf[page_index].get_pixmap(
                    dpi=settings.dpi, colorspace=colorspace, alpha=False
                )
                pixmap.save(image_path)
            try:
                primary_text = primary_ocr.recognize(image_path)
            except Exception as exc:
                print(
                    f"Primary OCR failed for {pdf_path.name} page {page_index + 1}: "
                    f"{type(exc).__name__}"
                )
                primary_text = ""
            candidates[primary_ocr.name] = primary_text
            text = primary_text
            method = primary_ocr.name
            if (
                len(text) < settings.minimum_text_chars
                or bengali_chars(text) < settings.minimum_bengali_chars
            ) and primary_ocr.name != "tesseract-ben-eng":
                fallback = TesseractOcr().recognize(image_path)
                candidates["tesseract-ben-eng"] = fallback
                text = fallback
                method = "tesseract-ben-eng-fallback"

    record = {
        "page": page_index + 1,
        "text": text,
        "raw_text": raw_text,
        "method": method,
        "status": "ok"
        if len(text) >= settings.minimum_text_chars
        and bengali_chars(text) >= settings.minimum_bengali_chars
        else "review",
        "bengali_characters": bengali_chars(text),
        "source_sha256": source_hash,
        "pipeline": PIPELINE_VERSION,
        "primary_ocr": primary_ocr.name,
        "ocr_candidates": {
            name: {
                "characters": len(value),
                "bengali_characters": bengali_chars(value),
            }
            for name, value in candidates.items()
        },
        "quality_flags": quality_flags(text),
        "tesseract": tesseract_version,
    }
    temporary = checkpoint.with_suffix(".tmp")
    temporary.write_text(json.dumps(record, ensure_ascii=False))
    os.replace(temporary, checkpoint)
    return record


def extract_book(
    book_id: str,
    pdf_path: Path,
    settings: Settings,
    tesseract_version: str,
    primary_ocr,
    cache_only: bool = False,
) -> tuple[str, list[dict]]:
    started = time.monotonic()
    source_hash = sha256_file(pdf_path)
    cache = WORK_ROOT / "ocr" / book_id
    cache.mkdir(parents=True, exist_ok=True)
    with pymupdf.open(pdf_path) as pdf:
        page_count = len(pdf)
        if not 1 <= page_count <= 1000 or pdf.is_encrypted:
            raise RuntimeError(f"Unsupported page count or encryption in {pdf_path.name}")

    def process(page_index: int) -> dict:
        return ocr_page(
            pdf_path,
            page_index,
            cache,
            source_hash,
            settings,
            tesseract_version,
            primary_ocr,
            cache_only,
        )

    with ThreadPoolExecutor(max_workers=settings.ocr_workers) as executor:
        pages = list(
            tqdm(
                executor.map(process, range(page_count)),
                total=page_count,
                desc=f"OCR {book_id}",
            )
        )
    pages.sort(key=lambda item: item["page"])
    methods = Counter(page["method"] for page in pages)
    review = sum(page["status"] != "ok" for page in pages)
    print(
        f"{book_id}: {len(pages)} pages in {(time.monotonic() - started) / 60:.1f} min "
        f"(cached pages included); methods={dict(methods)}; review={review}"
    )
    return source_hash, pages


def chunk_pages(
    book_id: str,
    source_hash: str,
    pages: list[dict],
    tokenizer,
    settings: Settings,
    lessons: list[dict] | None = None,
) -> list[dict]:
    chunks = []
    book = BOOKS[book_id]
    lessons = lessons or []
    for page in pages:
        if page["status"] != "ok":
            continue
        cleaned = clean_chunk_text(page["text"])
        lesson = lesson_for_page(lessons, page["page"])
        units = [
            value.strip()
            for value in re.split(r"(?<=[।!?])\s+|\n\s*\n", cleaned)
            if value.strip()
        ]
        window: list[tuple[str, list[int]]] = []
        window_index = 0
        for unit in units:
            unit_ids = tokenizer.encode(unit, add_special_tokens=False)
            if window and sum(len(ids) for _, ids in window) + len(unit_ids) > settings.max_tokens:
                decoded = normalize(" ".join(text for text, _ in window))
                add_chunk(chunks, book_id, book, source_hash, page["page"], window_index, decoded, lesson)
                window_index += 1
                overlap: list[tuple[str, list[int]]] = []
                overlap_size = 0
                for item in reversed(window):
                    if overlap_size + len(item[1]) > settings.overlap_tokens:
                        break
                    overlap.insert(0, item)
                    overlap_size += len(item[1])
                window = overlap
            for start in range(0, len(unit_ids), settings.max_tokens):
                part = unit_ids[start : start + settings.max_tokens]
                if window and sum(len(ids) for _, ids in window) + len(part) > settings.max_tokens:
                    decoded = normalize(" ".join(text for text, _ in window))
                    add_chunk(chunks, book_id, book, source_hash, page["page"], window_index, decoded, lesson)
                    window_index += 1
                    window = []
                part_text = clean_chunk_text(tokenizer.decode(part, skip_special_tokens=True))
                if part_text:
                    window.append((part_text, part))
        if window:
            decoded = normalize(" ".join(text for text, _ in window))
            add_chunk(chunks, book_id, book, source_hash, page["page"], window_index, decoded, lesson)
    return chunks


def add_chunk(chunks, book_id, book, source_hash, page, position, text, lesson=None):
    if len(text) < 20:
        return
    chunk_id = hashlib.sha256(
        f"{source_hash}:{page}:{position}:{text}".encode()
    ).hexdigest()[:24]
    context = f'{book["level"]} Bangla Paper {book["paper"]} | {book["title"]}'
    if lesson:
        # Lesson title + author go into search_text only (never the displayed text) so a passage
        # that says "the girl" still matches a question about the lesson's characters.
        context += f' | {lesson["section"]}: {lesson["title"]} ({lesson["author"]})'
    chunks.append(
        {
            "id": chunk_id,
            "book_id": book_id,
            "page": page,
            "text": text,
            "search_text": f"{context}\n{text}",
        }
    )


def embed_chunks(model, chunks: list[dict], settings: Settings) -> np.ndarray:
    vectors = model.encode(
        [item["search_text"] for item in chunks],
        batch_size=settings.embed_batch_size,
        normalize_embeddings=True,
        show_progress_bar=True,
        convert_to_numpy=True,
    ).astype(np.float32)
    if len(vectors) != len(chunks) or not np.isfinite(vectors).all():
        raise RuntimeError("Embedding validation failed")
    return vectors


def write_index(book_id, pdf_path, source_hash, pages, chunks, vectors, settings):
    page_hash = hashlib.sha256(
        json.dumps(pages, ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()
    version = hashlib.sha256(
        f"{source_hash}:{page_hash}:{MODEL_ID}:{INDEX_PIPELINE_VERSION}".encode()
    ).hexdigest()[:20]
    base = OUTPUT_ROOT / "indexes" / book_id
    destination = base / version
    for stale in base.glob("*/"):
        if stale.is_dir() and stale.name != version:
            shutil.rmtree(stale)  # older builder versions of this book are superseded
    destination.mkdir(parents=True, exist_ok=True)
    (destination / "pages.json").write_text(json.dumps(pages, ensure_ascii=False))
    (destination / "chunks.json").write_text(json.dumps(chunks, ensure_ascii=False))
    np.save(destination / "vectors.npy", vectors, allow_pickle=False)
    shutil.copyfile(pdf_path, destination / "source.pdf")
    usable = sum(page["status"] == "ok" for page in pages)
    manifest = {
        "version": version,
        "book_id": book_id,
        "model": MODEL_ID,
        "source_sha256": source_hash,
        "pipeline": INDEX_PIPELINE_VERSION,
        "ocr_pipeline": PIPELINE_VERSION,
        "settings": asdict(settings),
        "pages": len(pages),
        "usable_pages": usable,
        "review_pages": [page["page"] for page in pages if page["status"] != "ok"],
        "excluded_pages": {
            str(page["page"]): page["exclusion_reason"] for page in pages if page.get("exclusion_reason")
        },
        "corrections": {
            "word_fixes_applied": sum(page.get("corrections_applied", 0) for page in pages),
            "overridden_pages": [page["page"] for page in pages if page.get("override")],
        },
        "chunks": len(chunks),
        "dimensions": int(vectors.shape[1]),
        "created_unix": int(time.time()),
        "manual_review_complete": False,
    }
    (destination / "manifest.json").write_text(json.dumps(manifest, indent=2))
    (base / "quality.json").write_text(
        json.dumps(
            {
                "pages": len(pages),
                "usable_pages": usable,
                "review_pages": manifest["review_pages"],
                "excluded_pages": manifest["excluded_pages"],
                "manual_review_complete": False,
            },
            indent=2,
        )
    )
    (base / "active.json").write_text(json.dumps(manifest, indent=2))
    return manifest


def package_ocr(book_ids: list[str], archive: Path = OCR_ARCHIVE) -> int:
    """Zip page checkpoints so a finished or interrupted OCR stage can be resumed later.

    Entries are ``{book_id}/{page}.json``, which unpack directly into WORK_ROOT/ocr.
    """
    count = 0
    archive.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for book_id in book_ids:
            for path in sorted((WORK_ROOT / "ocr" / book_id).glob("*.json")):
                bundle.write(path, f"{book_id}/{path.name}")
                count += 1
    print(f"OCR checkpoints saved: {archive} ({count} pages, {archive.stat().st_size / 1024**2:.1f} MB)")
    return count


def package_output(manifests: list[dict]):
    merged = {}
    for manifest in manifests:
        merged[manifest["book_id"]] = manifest
    for active_path in (OUTPUT_ROOT / "indexes").glob("*/active.json"):
        active = json.loads(active_path.read_text())
        merged[active["book_id"]] = active
    (OUTPUT_ROOT / "build-summary.json").write_text(
        json.dumps(
            {"indexes": [merged[key] for key in sorted(merged)]},
            indent=2,
        )
    )
    archive = Path("/kaggle/working/pathshala-indexes.zip")
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for path in OUTPUT_ROOT.rglob("*"):
            if path.is_file():
                bundle.write(path, path.relative_to(OUTPUT_ROOT))
    print(f"\nREADY: {archive} ({archive.stat().st_size / 1024**2:.1f} MB)")
    print("Download it and extract its indexes/ directory into this repo's data/indexes/.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--book",
        choices=[*BOOKS, *BOOK_GROUPS, "all"],
        default="all",
        help="One book, the ssc/hsc group, or all four books",
    )
    parser.add_argument("--ocr-workers", type=int, default=2)
    parser.add_argument("--embed-batch-size", type=int, default=32)
    parser.add_argument("--dpi", type=int, default=250)
    parser.add_argument(
        "--ocr-engine",
        choices=["paddle-vl", "tesseract"],
        default="paddle-vl",
    )
    parser.add_argument(
        "--time-budget-minutes",
        type=int,
        default=0,
        help="Stop starting new OCR pages after this many minutes, save checkpoints and exit "
        "with code 75 so a later session can resume. 0 disables the limit.",
    )
    parser.add_argument(
        "--stage",
        choices=["all", "ocr", "index"],
        default="all",
        help="Use ocr and index separately when Paddle and PyTorch need isolated environments",
    )
    parser.add_argument(
        "--corrections",
        type=Path,
        default=CORRECTIONS_FILE,
        help="Approved OCR corrections JSON (from backend/scripts/verify_ocr_gemini.py). Missing file = no corrections.",
    )
    args = parser.parse_args()
    corrections = load_corrections(args.corrections)
    if any(corrections.values()):
        print(
            f"Corrections: {len(corrections['words'])} global words, "
            f"{sum(len(v) for v in corrections['scoped'].values())} page-scoped, "
            f"{len(corrections['overrides'])} page overrides from {args.corrections}"
        )
    global DEADLINE
    if args.time_budget_minutes > 0 and args.stage != "index":
        DEADLINE = time.monotonic() + args.time_budget_minutes * 60
    workers = 1 if args.ocr_engine == "paddle-vl" else max(1, min(args.ocr_workers, 4))
    settings = Settings(
        dpi=args.dpi,
        ocr_workers=workers,
        embed_batch_size=max(1, args.embed_batch_size),
    )
    tesseract_version = check_ocr() if args.stage != "index" else "not-used-during-index-stage"
    if args.book == "all":
        selected_ids = list(BOOKS)
    elif args.book in BOOK_GROUPS:
        selected_ids = BOOK_GROUPS[args.book]
    else:
        selected_ids = [args.book]
    selected = {book_id: BOOKS[book_id] for book_id in selected_ids}
    pdfs = locate_pdfs(selected_ids)
    if args.stage == "index":
        primary_ocr = type(
            "CachedPaddleOcr",
            (),
            {"name": f"paddleocr-vl-{PADDLE_OCR_VERSION}", "close": lambda self: None},
        )()
    else:
        primary_ocr = PaddleVLOcr() if args.ocr_engine == "paddle-vl" else TesseractOcr()
    print(
        f"Stage: {args.stage}; OCR primary: {primary_ocr.name}; "
        f"fallback: {tesseract_version}; embedding: {MODEL_ID}"
    )
    extracted = []
    for book_id in selected:
        try:
            source_hash, pages = extract_book(
                book_id,
                pdfs[book_id],
                settings,
                tesseract_version,
                primary_ocr,
                cache_only=args.stage == "index",
            )
        except TimeBudgetExceeded as exc:
            done = package_ocr(selected_ids)
            print(
                f"\nTIME_BUDGET_REACHED at {exc}. {done} page checkpoints are saved. "
                f"Download {OCR_ARCHIVE.name}, attach it as input to the next session, "
                "restore it into pathshala-build/ocr and rerun the same command."
            )
            raise SystemExit(75) from exc
        usable = sum(page["status"] == "ok" for page in pages)
        if usable < max(1, int(len(pages) * 0.5)):
            raise RuntimeError(f"{book_id}: only {usable}/{len(pages)} usable pages")
        if args.stage != "ocr":
            pages = apply_corrections(pages, book_id, corrections)
            fixed = sum(p.get("corrections_applied", 0) for p in pages)
            overridden = [p["page"] for p in pages if p.get("override")]
            if fixed or overridden:
                print(f"{book_id}: {fixed} approved word corrections applied; overridden pages: {overridden}")
            pages = apply_retrieval_gate(pages)
            gated = [(p["page"], p["exclusion_reason"]) for p in pages if p.get("exclusion_reason")]
            print(f"{book_id}: {len(gated)} pages excluded from retrieval: {gated}")
        extracted.append((book_id, source_hash, pages))

    primary_ocr.close()
    if args.stage == "ocr":
        total = sum(len(pages) for _, _, pages in extracted)
        print(f"OCR_READY: {total} page checkpoints under {WORK_ROOT / 'ocr'}")
        package_ocr(selected_ids)
        return

    import torch
    from sentence_transformers import SentenceTransformer

    if not torch.cuda.is_available():
        raise RuntimeError("Enable a Kaggle GPU accelerator before indexing")
    print(f"Embedding GPU: {torch.cuda.get_device_name(0)}")
    model = SentenceTransformer(MODEL_ID, device="cuda")
    model.max_seq_length = 512
    manifests = []
    for book_id, source_hash, pages in extracted:
        chunks = chunk_pages(
            book_id, source_hash, pages, model.tokenizer, settings, lessons=load_lessons().get(book_id)
        )
        vectors = embed_chunks(model, chunks, settings)
        manifests.append(
            write_index(book_id, pdfs[book_id], source_hash, pages, chunks, vectors, settings)
        )
        print(json.dumps(manifests[-1], indent=2))
    package_output(manifests)


if __name__ == "__main__":
    main()
