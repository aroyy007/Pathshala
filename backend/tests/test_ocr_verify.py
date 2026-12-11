import argparse
import json

from scripts import verify_ocr_gemini as v

from kaggle import build_indexes as bi


def test_accept_candidate_rejects_rewrites_and_absent_words():
    page = 'সে কিষ্ট আসেনি। আর কিছু নয়।'
    assert v.accept_candidate('কিষ্ট', 'কিন্তু', page) is None
    assert v.accept_candidate('কিষ্ট', 'কিষ্ট', page) == 'identical'
    assert v.accept_candidate('কিছু', 'কিছুই নয়', page) == 'not_a_single_bengali_word'
    assert v.accept_candidate('গরু', 'গরুটি', page) == 'ocr_word_not_on_page'
    assert v.accept_candidate('আসেনি', 'সম্পূর্ণ ভিন্ন', page) == 'not_a_single_bengali_word'
    assert v.accept_candidate('আসেনি', 'বিশ্ববিদ্যালয়', page) == 'edit_distance_too_large'
    assert v.accept_candidate('কি', 'ক', 'কি') == 'too_short'


def test_aggregate_marks_only_consistent_multi_page_fixes_auto_ok():
    items = [
        {'ocr': 'তীষ্ক', 'image': 'তীক্ষ্ণ', 'page_key': 'b:1'},
        {'ocr': 'তীষ্ক', 'image': 'তীক্ষ্ণ', 'page_key': 'b:2'},
        {'ocr': 'অনুজী', 'image': 'অনুজ্ঞা', 'page_key': 'b:3'},
        {'ocr': 'কমা', 'image': 'ক্ষমা', 'page_key': 'b:4'},
        {'ocr': 'কমা', 'image': 'কমা্', 'page_key': 'b:5'},
        {'ocr': 'কমা', 'image': 'ক্ষমা', 'page_key': 'b:6'},
    ]
    by_pair = {(e['ocr'], e['image']): e for e in v.aggregate(items)}
    assert by_pair[('তীষ্ক', 'তীক্ষ্ণ')]['auto_ok'] and by_pair[('তীষ্ক', 'তীক্ষ্ণ')]['scope'] == 'global'
    assert not by_pair[('অনুজী', 'অনুজ্ঞা')]['auto_ok']  # single page
    assert not by_pair[('কমা', 'ক্ষমা')]['auto_ok']  # model disagrees with itself on this word
    assert all(e['status'] == 'pending' for e in by_pair.values())


def test_scan_writes_pending_review_file_and_filters_hallucinated_fixes(tmp_path, monkeypatch):
    ocr = tmp_path / 'ocr' / 'ssc-2026-bangla-2'
    ocr.mkdir(parents=True)
    bad = 'এই পাতা। ' * 30 + 'কিষ্ট'
    for n in (1, 2):
        (ocr / f'{n:04d}.json').write_text(
            json.dumps({'page': n, 'text': bad, 'status': 'ok', 'quality_flags': []}), encoding='utf-8'
        )
    monkeypatch.setattr(v, 'get_api_key', lambda: 'test')
    monkeypatch.setattr(v, 'find_pdf', lambda *_: tmp_path / 'x.pdf')
    monkeypatch.setattr(v, 'render_page', lambda *_: b'png')
    answer = json.dumps(
        {'corrections': [{'ocr': 'কিষ্ট', 'image': 'কিন্তু'}, {'ocr': 'পাতা', 'image': 'সম্পূর্ণ নতুন বাক্য এখানে'}]}
    )
    monkeypatch.setattr(v, 'call_gemini', lambda *a, **k: answer)
    out = tmp_path / 'review.json'

    args = argparse.Namespace(
        ocr_dir=str(tmp_path / 'ocr'),
        pdf_dir=str(tmp_path),
        book='ssc-2026-bangla-2',
        model='m',
        dpi=100,
        delay=0,
        dry_run=False,
        all=True,
        min_suspicious=8,
        max_pages=0,
        cache_dir=str(tmp_path / 'cache'),
        out=str(out),
    )

    v.cmd_scan(args)
    data = json.loads(out.read_text(encoding='utf-8'))
    assert [(e['ocr'], e['image'], e['status'], e['auto_ok']) for e in data['word_corrections']] == [
        ('কিষ্ট', 'কিন্তু', 'pending', True)
    ]
    assert data['filtered_out'] == {'not_a_single_bengali_word': 2}


def test_only_approved_corrections_are_applied_by_the_builder(tmp_path):
    review = {
        'word_corrections': [
            {'ocr': 'কিষ্ট', 'image': 'কিন্তু', 'status': 'approved', 'scope': 'global'},
            {'ocr': 'তীষ্ক', 'image': 'তীক্ষ্ণ', 'status': 'pending', 'scope': 'global'},
            {'ocr': 'অনুজী', 'image': 'অনুজ্ঞা', 'status': 'approved', 'scope': 'page', 'pages': ['b:2']},
        ],
        'page_overrides': [
            {'page_key': 'b:3', 'text': 'ক + খ = গ', 'status': 'approved'},
            {'page_key': 'b:4', 'text': 'x', 'status': 'pending'},
        ],
    }
    path = tmp_path / 'c.json'
    path.write_text(json.dumps(review, ensure_ascii=False), encoding='utf-8')
    pages = [{'page': n, 'text': 'কিষ্ট তীষ্ক অনুজী আবিষ্কার', 'status': 'ok'} for n in (1, 2, 3, 4)]

    out = bi.apply_corrections(pages, 'b', bi.load_corrections(path))

    assert out[0]['text'] == 'কিন্তু তীষ্ক অনুজী আবিষ্কার'  # pending ignored, page-scoped fix not applied on page 1
    assert out[1]['text'] == 'কিন্তু তীষ্ক অনুজ্ঞা আবিষ্কার'
    assert out[2]['text'] == 'ক + খ = গ' and out[2]['override'] and out[2]['ocr_text'].startswith('কিষ্ট')
    assert out[3]['text'] == 'কিন্তু তীষ্ক অনুজী আবিষ্কার'  # pending override ignored; only the global fix applies
    assert pages[0]['text'].startswith('কিষ্ট')  # inputs untouched
    assert bi.apply_corrections(pages, 'b', bi.load_corrections(tmp_path / 'missing.json')) is pages


def test_triage_global_narrows_fixes_for_words_that_are_mostly_valid():
    pages = {f'b:{i}': 'জন্য ডরা' for i in range(1, 11)}  # "জন্য" and "ডরা" both occur on 10 pages
    entries = [
        {
            'ocr': 'ডরা',
            'image': 'ভরা',
            'pages': [f'b:{i}' for i in range(1, 9)],
            'scope': 'global',
            'auto_ok': True,
            'status': 'pending',
        },
        {
            'ocr': 'জন্য',
            'image': 'জন্ম',
            'pages': ['b:1', 'b:2'],
            'scope': 'global',
            'auto_ok': True,
            'status': 'pending',
        },
        {'ocr': 'কিছু', 'image': 'কিন্তু', 'pages': ['b:3'], 'scope': 'page', 'auto_ok': False, 'status': 'pending'},
    ]

    counts = v.triage_global(entries, pages)

    assert counts == {'approved_global': 1, 'approved_page_scoped': 1}
    assert (entries[0]['scope'], entries[0]['status']) == ('global', 'approved')
    assert (entries[1]['scope'], entries[1]['status']) == ('page', 'approved')  # valid common word: page only
    assert entries[2]['status'] == 'pending'  # not auto_ok, left for a human
