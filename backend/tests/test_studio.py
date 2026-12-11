import random

import pytest
from fastapi.testclient import TestClient

from eduapp.api import limits
from eduapp.app import app
from eduapp.generation import ProviderError
from eduapp.storage import store
from eduapp.studio import lessons as lesson_map
from eduapp.studio import service
from eduapp.studio.validate import check_flashcards, check_quiz

EVIDENCE = [
    {'id': 'a', 'page': 36, 'text': 'অনুপমের বয়স সাতাশ বছর।\nসে মামার আশ্রয়ে বড় হয়েছে।'},
    {'id': 'b', 'page': 37, 'text': 'কল্যাণীর বয়স পনেরো বছর।'},
]


def quiz_item(**changes):
    item = {
        'question': 'কল্যাণীর বয়স কত?',
        'options': ['পনেরো', 'ষোলো', 'সতেরো', 'আঠারো'],
        'answer_index': 0,
        'explanation': 'বয়স পনেরো।',
        'evidence_id': 'b',
        'quote': 'বয়স পনেরো বছর',
    }
    return item | changes


def test_quiz_keeps_a_supported_question_and_shuffles_options_with_the_answer():
    [item] = check_quiz([quiz_item()], EVIDENCE, rng=random.Random(3))
    assert item['options'][item['answer_index']] == 'পনেরো'
    assert sorted(item['options']) == sorted(['পনেরো', 'ষোলো', 'সতেরো', 'আঠারো'])
    assert item['page'] == 37


@pytest.mark.parametrize(
    'changes',
    [
        {'quote': 'বয়স ষোলো বছর'},  # not in the passage
        {'evidence_id': 'a'},  # quote is in another passage
        {'evidence_id': 'missing'},
        {'options': ['পনেরো', 'ষোলো', 'সতেরো']},
        {'options': ['পনেরো', 'পনেরো', 'সতেরো', 'আঠারো']},
        {'answer_index': 4},
        {'answer_index': True},
        {'question': ''},
        {'explanation': ' '},
    ],
)
def test_quiz_drops_unsupported_or_malformed_questions(changes):
    assert check_quiz([quiz_item(**changes)], EVIDENCE) == []


def test_quiz_ignores_whitespace_differences_in_quotes_and_duplicates():
    twice = [quiz_item(quote='অনুপমের  বয়স\nসাতাশ', evidence_id='a'), quiz_item(evidence_id='a', quote='সাতাশ বছর')]
    assert len(check_quiz(twice, EVIDENCE)) == 1


def test_flashcards_need_a_verbatim_quote():
    cards = [
        {'front': 'অনুপমের বয়স?', 'back': 'সাতাশ বছর', 'evidence_id': 'a', 'quote': 'বয়স সাতাশ বছর'},
        {'front': 'কল্যাণী?', 'back': 'x', 'evidence_id': 'b', 'quote': 'ষোলো'},
        'junk',
    ]
    result = check_flashcards(cards, EVIDENCE)
    assert [c['front'] for c in result] == ['অনুপমের বয়স?']
    assert result[0]['page'] == 36


def test_long_lessons_are_sampled_evenly_and_in_order():
    chunks = [{'id': str(i), 'page': i, 'text': 'x' * 100} for i in range(100)]
    picked = lesson_map.sample_evenly(chunks, max_chars=1000)
    assert len(picked) == 10 and picked == sorted(picked, key=lambda c: c['page'])
    assert lesson_map.sample_evenly(chunks[:5], max_chars=1000) == chunks[:5]


def test_lesson_pages_run_until_the_next_lesson(monkeypatch):
    monkeypatch.setattr(
        lesson_map,
        '_raw',
        lambda: {'b': [{'title': 'দুই', 'pdf_page': 20}, {'title': 'এক', 'pdf_page': 10}]},
    )
    one, two = lesson_map.lessons('b', 30)
    assert (one['title'], one['start_page'], one['end_page']) == ('এক', 10, 19)
    assert (two['id'], two['end_page']) == ('L02', 30)


@pytest.fixture
def studio_client(tmp_path, monkeypatch):
    monkeypatch.setattr(store, 'DATA', tmp_path)
    monkeypatch.setattr(service, 'active', lambda book: {'version': 'v1', 'pages': 50, 'model': 'm'})
    monkeypatch.setattr(
        lesson_map, '_raw', lambda: {'ssc-2026-bangla-1': [{'title': 'অপরিচিতা', 'pdf_page': 35, 'section': 'গদ্য'}]}
    )
    monkeypatch.setattr(service, 'lesson_chunks', lambda *args: EVIDENCE)
    calls = []

    def fake_call(system, payload, schema, **kwargs):
        calls.append(payload)
        return {'questions': [quiz_item() for _ in range(5)] + [quiz_item(question=f'প্রশ্ন {i}') for i in range(5)]}

    monkeypatch.setattr(service, 'call_json', fake_call)
    limits.reset()
    with TestClient(app) as client:
        client.calls = calls
        yield client


def test_lesson_list_and_cached_quiz(studio_client):

    listing = studio_client.get('/api/v1/books/ssc-2026-bangla-1/lessons')
    assert listing.status_code == 200 and listing.json()[0]['title'] == 'অপরিচিতা'
    body = {'book_id': 'ssc-2026-bangla-1', 'lesson_id': 'L01', 'language': 'bn'}
    first = studio_client.post('/api/v1/studio/quiz', json=body)
    assert first.status_code == 200 and first.json()['cached'] is False
    items = first.json()['material']['items']
    assert 4 <= len(items) <= 8 and all(len(x['options']) == 4 for x in items)
    second = studio_client.post('/api/v1/studio/quiz', json=body)
    assert second.json()['cached'] is True and len(studio_client.calls) == 1


def test_rejects_unknown_kind_book_and_lesson(studio_client):
    body = {'book_id': 'ssc-2026-bangla-1', 'lesson_id': 'L01'}
    assert studio_client.post('/api/v1/studio/poem', json=body).status_code == 404
    assert studio_client.post('/api/v1/studio/quiz', json=body | {'book_id': 'nope'}).status_code == 404
    assert studio_client.post('/api/v1/studio/quiz', json=body | {'lesson_id': 'L99'}).status_code == 404
    assert studio_client.post('/api/v1/studio/quiz', json=body | {'lesson_id': 'bad'}).status_code == 422


def test_too_few_verified_items_is_an_error(studio_client, monkeypatch):
    monkeypatch.setattr(service, 'call_json', lambda *a, **k: {'questions': [quiz_item(quote='নেই')]})
    body = {'book_id': 'ssc-2026-bangla-1', 'lesson_id': 'L01'}
    response = studio_client.post('/api/v1/studio/quiz', json=body)
    assert response.status_code == 502


def test_provider_errors_keep_their_status(studio_client, monkeypatch):
    def boom(*args, **kwargs):
        raise ProviderError('quota', 429)

    monkeypatch.setattr(service, 'call_json', boom)
    body = {'book_id': 'ssc-2026-bangla-1', 'lesson_id': 'L01'}
    assert studio_client.post('/api/v1/studio/flashcards', json=body).status_code == 429
    assert limits.capacity.acquire(blocking=False)  # the model slot was released after the failure
    limits.capacity.release()


def test_slides_and_report_need_verbatim_quotes_and_shape():
    from eduapp.studio.validate import check_report, check_slides

    slides = [
        {'title': 'কল্যাণী', 'bullets': ['বয়স পনেরো'], 'evidence_id': 'b', 'quote': 'বয়স পনেরো'},
        {'title': 'ভুল', 'bullets': ['x'], 'evidence_id': 'b', 'quote': 'নেই'},
        {'title': 'খালি', 'bullets': [], 'evidence_id': 'b', 'quote': 'বয়স পনেরো'},
    ]
    assert [s['title'] for s in check_slides(slides, EVIDENCE)] == ['কল্যাণী']
    sections = [
        {'heading': 'সারাংশ', 'body': 'কল্যাণীর বয়স পনেরো বছর।', 'evidence_id': 'b', 'quote': 'পনেরো বছর'},
        {'heading': 'ছোট', 'body': 'x', 'evidence_id': 'b', 'quote': 'পনেরো বছর'},
    ]
    assert [s['heading'] for s in check_report(sections, EVIDENCE)] == ['সারাংশ']


def test_every_kind_has_a_builder():
    assert set(service.KINDS) == set(service.BUILDERS)


def test_mindmap_keeps_only_verified_points_and_drops_empty_branches():
    from eduapp.studio.validate import check_mindmap

    branches = [
        {
            'label': 'বয়স',
            'points': [
                {'text': 'কল্যাণী পনেরো', 'evidence_id': 'b', 'quote': 'বয়স পনেরো'},
                {'text': 'ভুল', 'evidence_id': 'b', 'quote': 'নেই'},
            ],
        },
        {'label': 'খালি', 'points': [{'text': 'ভুল', 'evidence_id': 'a', 'quote': 'নেই'}]},
    ]
    result = check_mindmap(branches, EVIDENCE)
    assert [b['label'] for b in result] == ['বয়স'] and len(result[0]['points']) == 1


def _turn(speaker, text, evidence_id=None, quote=None):
    return {'speaker': speaker, 'text': text, 'evidence_id': evidence_id, 'quote': quote}


def test_audio_script_needs_quotes_for_facts_and_enough_cited_turns():
    from eduapp.studio.validate import check_audio

    cited = [_turn('B', 'কল্যাণীর বয়স পনেরো।', 'b', 'বয়স পনেরো') for _ in range(5)]
    script = [_turn('A', 'স্বাগতম!')] + cited
    assert len(check_audio(script, EVIDENCE)) == 6
    assert check_audio(script[:3], EVIDENCE) == []  # too few cited turns for a grounded overview
    long_claim = _turn('A', 'ক' * 200)  # a long turn with no quote is an unsupported claim
    assert len(check_audio(script + [long_claim], EVIDENCE)) == 6
    assert len(check_audio(script + [_turn('B', 'ভুল', 'b', 'নেই')], EVIDENCE)) == 6
    assert len(check_audio(script + [_turn('C', 'অচেনা')], EVIDENCE)) == 6


def test_audio_formats_are_normalised_to_pcm():
    import io
    import wave

    from eduapp.generation.client import pcm_from

    pcm = b'\x01\x00' * 100
    wav = io.BytesIO()
    with wave.open(wav, 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(24000)
        out.writeframes(pcm)
    assert pcm_from('audio/wav', wav.getvalue()) == (pcm, 24000)
    assert pcm_from('audio/L16;codec=pcm;rate=16000', pcm) == (pcm, 16000)
    with pytest.raises(ValueError):
        pcm_from('audio/ogg', pcm)


def test_audio_is_saved_as_wav_when_ffmpeg_is_missing(tmp_path, monkeypatch):
    from eduapp.studio import audio

    monkeypatch.setattr(audio.shutil, 'which', lambda name: None)
    path = audio.encode(b'\x00\x00' * 240, 24000, tmp_path / 'x' / 'L01-bn')
    assert path.suffix == '.wav' and path.exists()


def test_audio_endpoint_serves_the_file_and_regenerates_when_it_is_missing(studio_client, monkeypatch, tmp_path):
    monkeypatch.setattr(service, 'DATA', tmp_path)
    script = [_turn('A', 'স্বাগতম!')] + [_turn('B', 'কল্যাণীর বয়স পনেরো।', 'b', 'বয়স পনেরো') for _ in range(10)]
    monkeypatch.setattr(service, 'call_json', lambda *a, **k: {'turns': script})
    monkeypatch.setattr(service.audio, 'speak', lambda turns: (b'\x00\x00' * 2400, 24000))
    monkeypatch.setattr(service.audio.shutil, 'which', lambda name: None)
    from eduapp.api.routes import studio as route

    monkeypatch.setattr(route, 'active', lambda book: {'version': 'v1', 'pages': 50})
    monkeypatch.setattr(route, 'audio_file', service.audio_file)
    body = {'book_id': 'ssc-2026-bangla-1', 'lesson_id': 'L01', 'language': 'bn'}
    first = studio_client.post('/api/v1/studio/audio', json=body).json()
    assert first['cached'] is False and first['material']['seconds'] == 0
    served = studio_client.get('/api/v1/studio/audio/ssc-2026-bangla-1/L01/bn')
    assert served.status_code == 200 and served.headers['content-type'] == 'audio/wav'
    assert studio_client.get('/api/v1/studio/audio/ssc-2026-bangla-1/L02/bn').status_code == 404
    assert studio_client.get('/api/v1/studio/audio/ssc-2026-bangla-1/L01/fr').status_code == 422
    (tmp_path / 'studio_audio' / 'ssc-2026-bangla-1' / 'v1' / 'L01-bn.wav').unlink()
    assert studio_client.post('/api/v1/studio/audio', json=body).json()['cached'] is False


def _part(quote='বয়স পনেরো', evidence_id='b'):
    return {'question': 'প্রশ্ন কী?', 'answer': 'উত্তর এটি।', 'evidence_id': evidence_id, 'quote': quote}


def test_exam_creative_needs_stimulus_and_four_verified_parts():
    from eduapp.studio.validate import check_exam_creative

    good = {'stimulus': 'একটি ছোট নতুন উদ্দীপক এখানে আছে।', 'ka': _part(), 'kha': _part(), 'ga': _part(), 'gha': _part()}
    bad_part = {**good, 'gha': _part(quote='নেই')}
    no_stimulus = {**good, 'stimulus': 'ছোট'}
    result = check_exam_creative([good, bad_part, no_stimulus], EVIDENCE)
    assert len(result) == 1
    assert [p['marks'] for p in result[0]['parts']] == [1, 2, 3, 4]
    assert [p['label'] for p in result[0]['parts']] == ['ক', 'খ', 'গ', 'ঘ']


def test_exam_mcq_keeps_level_and_keeps_bohupodi_option_order():
    from eduapp.studio.validate import check_exam_mcq

    base = {
        'question': 'কোনটি সঠিক?',
        'options': ['i ও ii', 'i ও iii', 'ii ও iii', 'i, ii ও iii'],
        'answer_index': 3,
        'explanation': 'কারণ।',
        'evidence_id': 'b',
        'quote': 'বয়স পনেরো',
        'level': 'অনুধাবন',
    }
    multi = {**base, 'statements': ['প্রথম বিবৃতি', 'দ্বিতীয় বিবৃতি', 'তৃতীয় বিবৃতি']}
    items = check_exam_mcq(
        [multi, {**base, 'question': 'অন্য প্রশ্ন?', 'level': 'ভুল'}, {**multi, 'statements': ['ক']}], EVIDENCE
    )
    assert len(items) == 1
    assert items[0]['level'] == 'অনুধাবন' and items[0]['options'] == base['options'] and items[0]['answer_index'] == 3
