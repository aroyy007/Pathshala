from pathlib import Path

from kaggle import build_indexes


def test_locate_pdfs_only_requires_selected_books(tmp_path, monkeypatch):
    (tmp_path / "ssc-2026-bangla-1.pdf").write_bytes(b"%PDF-test")
    monkeypatch.setattr(build_indexes, "INPUT_ROOT", Path(tmp_path))

    located = build_indexes.locate_pdfs(["ssc-2026-bangla-1"])

    assert list(located) == ["ssc-2026-bangla-1"]


def _settings():
    return build_indexes.Settings()


class _Ocr:
    name = f"paddleocr-vl-{build_indexes.PADDLE_OCR_VERSION}"


def test_time_budget_stops_new_pages_but_reuses_checkpoints(tmp_path, monkeypatch):
    import json
    import time

    import pytest

    cache = tmp_path / "ocr"
    cache.mkdir()
    saved = {
        "page": 1,
        "text": "x",
        "status": "ok",
        "source_sha256": "abc",
        "pipeline": build_indexes.PIPELINE_VERSION,
        "primary_ocr": _Ocr.name,
    }
    (cache / "0001.json").write_text(json.dumps(saved))
    monkeypatch.setattr(build_indexes, "DEADLINE", time.monotonic() - 1)

    args = (Path("book.pdf"),)
    # A page that already has a valid checkpoint is still returned after the deadline.
    assert build_indexes.ocr_page(*args, 0, cache, "abc", _settings(), "t", _Ocr()) == saved
    # A page without a checkpoint must not start new OCR work after the deadline.
    with pytest.raises(build_indexes.TimeBudgetExceeded):
        build_indexes.ocr_page(*args, 1, cache, "abc", _settings(), "t", _Ocr())


def test_package_ocr_writes_resumable_entries(tmp_path, monkeypatch):
    import zipfile

    monkeypatch.setattr(build_indexes, "WORK_ROOT", tmp_path / "work")
    for book_id, pages in {"ssc-2026-bangla-1": 2, "hsc-2026-bangla-1": 1}.items():
        folder = tmp_path / "work" / "ocr" / book_id
        folder.mkdir(parents=True)
        for page in range(1, pages + 1):
            (folder / f"{page:04d}.json").write_text("{}")

    archive = tmp_path / "out" / "ocr.zip"
    assert build_indexes.package_ocr(["ssc-2026-bangla-1"], archive) == 2
    with zipfile.ZipFile(archive) as bundle:
        assert sorted(bundle.namelist()) == [
            "ssc-2026-bangla-1/0001.json",
            "ssc-2026-bangla-1/0002.json",
        ]
