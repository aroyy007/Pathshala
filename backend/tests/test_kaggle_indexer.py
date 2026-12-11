from pathlib import Path

from kaggle import build_indexes


def test_locate_pdfs_only_requires_selected_books(tmp_path, monkeypatch):
    (tmp_path / 'ssc-2026-bangla-1.pdf').write_bytes(b'%PDF-test')
    monkeypatch.setattr(build_indexes, 'INPUT_ROOT', Path(tmp_path))

    located = build_indexes.locate_pdfs(['ssc-2026-bangla-1'])

    assert list(located) == ['ssc-2026-bangla-1']


def _settings():
    return build_indexes.Settings()


class _Ocr:
    name = f'paddleocr-vl-{build_indexes.PADDLE_OCR_VERSION}'


def test_time_budget_stops_new_pages_but_reuses_checkpoints(tmp_path, monkeypatch):
    import json
    import time

    import pytest

    cache = tmp_path / 'ocr'
    cache.mkdir()
    saved = {
        'page': 1,
        'text': 'x',
        'status': 'ok',
        'source_sha256': 'abc',
        'pipeline': build_indexes.PIPELINE_VERSION,
        'primary_ocr': _Ocr.name,
    }
    (cache / '0001.json').write_text(json.dumps(saved))
    monkeypatch.setattr(build_indexes, 'DEADLINE', time.monotonic() - 1)

    args = (Path('book.pdf'),)
    # A page that already has a valid checkpoint is still returned after the deadline.
    assert build_indexes.ocr_page(*args, 0, cache, 'abc', _settings(), 't', _Ocr()) == saved
    # A page without a checkpoint must not start new OCR work after the deadline.
    with pytest.raises(build_indexes.TimeBudgetExceeded):
        build_indexes.ocr_page(*args, 1, cache, 'abc', _settings(), 't', _Ocr())


def test_package_ocr_writes_resumable_entries(tmp_path, monkeypatch):
    import zipfile

    monkeypatch.setattr(build_indexes, 'WORK_ROOT', tmp_path / 'work')
    for book_id, pages in {'ssc-2026-bangla-1': 2, 'hsc-2026-bangla-1': 1}.items():
        folder = tmp_path / 'work' / 'ocr' / book_id
        folder.mkdir(parents=True)
        for page in range(1, pages + 1):
            (folder / f'{page:04d}.json').write_text('{}')

    archive = tmp_path / 'out' / 'ocr.zip'
    assert build_indexes.package_ocr(['ssc-2026-bangla-1'], archive) == 2
    with zipfile.ZipFile(archive) as bundle:
        assert sorted(bundle.namelist()) == [
            'ssc-2026-bangla-1/0001.json',
            'ssc-2026-bangla-1/0002.json',
        ]


def test_clean_chunk_text_keeps_bengali_danda_and_fixes_conjuncts():
    raw = 'কিষ্ট সে আসেনি। ত্রিয়া ও প্রতিত্রিয়া। তীষ্ক দৃষ্টি, শৌষ্য। আবিষ্কার পরিষ্কার মস্তিষ্ক নিষ্ক্রিয়। ཕུར་གཉིག'

    cleaned = build_indexes.clean_chunk_text(raw)

    assert cleaned.count('।') == 4  # danda survives (it used to be stripped as "foreign script")
    assert 'কিন্তু সে আসেনি' in cleaned
    assert 'ক্রিয়া ও প্রতিক্রিয়া' in cleaned
    assert 'তীক্ষ্ণ' in cleaned and 'শৌর্য' in cleaned
    for correct in ('আবিষ্কার', 'পরিষ্কার', 'মস্তিষ্ক', 'নিষ্ক্রিয়'):
        assert correct in cleaned  # correct ষ্ক words must not be rewritten
    assert 'ཕ' not in cleaned


def test_retrieval_gate_excludes_junk_pages_but_keeps_mixed_pages():
    good = 'এই বইয়ের পাঠ। ' * 40
    mixed = good + ' '.join('ཕུར་གཉིག' for _ in range(6))
    latex = good + r'\begin{aligned} \mathrm{a} \quad \mathbf{b} ' * 8 + '�'
    junk = 'ཕུར་གཉིག ཀུ་མཱ་ར་ནཱན ' * 80 + 'কিছু বাংলা লেখা।'
    pages = [{'page': n, 'text': text, 'status': 'ok'} for n, text in enumerate([good, mixed, latex, junk], start=1)]

    gated = build_indexes.apply_retrieval_gate(pages)

    assert [p['status'] for p in gated] == ['ok', 'ok', 'review', 'review']
    assert gated[2]['exclusion_reason'] == 'replacement_characters_with_junk'
    assert gated[3]['exclusion_reason'] == 'mostly_junk'
    assert pages[2]['status'] == 'ok'  # input records (checkpoints) are not mutated


def test_quality_flags_do_not_treat_danda_as_foreign_script():
    assert 'heavy_foreign_script' not in build_indexes.quality_flags('আমি যাই। ' * 200)


class _WordTokenizer:
    def encode(self, text, add_special_tokens=False):
        return text.split()

    def decode(self, ids, skip_special_tokens=True):
        return ' '.join(ids)


def test_lesson_title_goes_into_search_text_but_not_displayed_text():
    lessons = build_indexes.load_lessons()['hsc-2026-bangla-1']
    assert build_indexes.lesson_for_page(lessons, 9) is None  # front matter, before lesson 1
    assert build_indexes.lesson_for_page(lessons, 36)['title'] == 'অপরিচিতা'
    assert build_indexes.lesson_for_page(lessons, 224)['title'] == 'ফুল্লরার বারোমাস্যা'  # poems start after prose

    pages = [{'page': 36, 'status': 'ok', 'text': 'মেয়ের বয়স যে পনেরো, তাই শুনিয়া মামার মন ভার হইল।'}]
    chunks = build_indexes.chunk_pages(
        'hsc-2026-bangla-1', 'hash', pages, _WordTokenizer(), _settings(), lessons=lessons
    )

    assert 'অপরিচিতা' in chunks[0]['search_text'] and 'রবীন্দ্রনাথ ঠাকুর' in chunks[0]['search_text']
    assert 'অপরিচিতা' not in chunks[0]['text']
    plain = build_indexes.chunk_pages('hsc-2026-bangla-1', 'hash', pages, _WordTokenizer(), _settings())
    assert plain[0]['id'] == chunks[0]['id']  # lesson context never changes chunk identity
