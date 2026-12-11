"""Make (or fetch from cache) a quiz or flashcard set for one lesson."""

from ..config import DATA
from ..generation import ProviderError
from ..generation.client import call_json
from ..retrieval import active
from ..storage import store
from . import audio, prompts
from .lessons import lesson_chunks, lessons
from .validate import (
    check_audio,
    check_exam_creative,
    check_exam_mcq,
    check_flashcards,
    check_mindmap,
    check_quiz,
    check_report,
    check_slides,
)

# Ask for a few more items than we show: items whose quote is not verbatim are dropped.
KINDS = {
    'quiz': {'want': 8, 'ask': 12, 'minimum': 4},
    'flashcards': {'want': 12, 'ask': 15, 'minimum': 5},
    'slides': {'want': 9, 'ask': 10, 'minimum': 3},
    'report': {'want': 6, 'ask': 7, 'minimum': 3},
    'mindmap': {'want': 7, 'ask': 7, 'minimum': 3},
    'audio': {'want': 26, 'ask': 28, 'minimum': 10},
    'exam_mcq': {'want': 10, 'ask': 14, 'minimum': 4},
    'exam_creative': {'want': 3, 'ask': 4, 'minimum': 1},
}
# kind -> (system prompt, response schema, key of the item list in the response, checker)
BUILDERS = {
    'quiz': (prompts.QUIZ_SYSTEM, prompts.QUIZ_SCHEMA, 'questions', check_quiz),
    'flashcards': (prompts.FLASHCARD_SYSTEM, prompts.FLASHCARD_SCHEMA, 'cards', check_flashcards),
    'slides': (prompts.SLIDES_SYSTEM, prompts.SLIDES_SCHEMA, 'slides', check_slides),
    'report': (prompts.REPORT_SYSTEM, prompts.REPORT_SCHEMA, 'sections', check_report),
    'mindmap': (prompts.MINDMAP_SYSTEM, prompts.MINDMAP_SCHEMA, 'branches', check_mindmap),
    'audio': (prompts.AUDIO_SYSTEM, prompts.AUDIO_SCHEMA, 'turns', check_audio),
    'exam_mcq': (prompts.EXAM_MCQ_SYSTEM, prompts.EXAM_MCQ_SCHEMA, 'questions', check_exam_mcq),
    'exam_creative': (prompts.EXAM_CREATIVE_SYSTEM, prompts.EXAM_CREATIVE_SCHEMA, 'items', check_exam_creative),
}
LANGUAGE_NAME = {'bn': 'Bangla', 'en': 'English'}


def audio_file(book_id, version, lesson_id, language):
    """The finished audio file for a lesson, or None."""
    base = DATA / 'studio_audio' / book_id / version / f'{lesson_id}-{language}'
    return next((p for p in (base.with_suffix('.mp3'), base.with_suffix('.wav')) if p.exists()), None)


def lesson_list(book_id):
    manifest = active(book_id)
    return lessons(book_id, manifest['pages']) if manifest else []


def find_lesson(book_id, lesson_id):
    return next((x for x in lesson_list(book_id) if x['id'] == lesson_id), None)


def _generate(kind, language, lesson, evidence):
    spec = KINDS[kind]
    payload = {
        'lesson': {'title': lesson['title'], 'author': lesson['author'], 'section': lesson['section']},
        'language': LANGUAGE_NAME[language],
        'item_count': spec['ask'],
        'evidence': [{'evidence_id': c['id'], 'pdf_page': c['page'], 'text': c['text']} for c in evidence],
    }
    system, schema, key, check = BUILDERS[kind]
    raw = call_json(system, payload, schema, max_tokens=8192, timeout=90)
    return check(raw.get(key) if isinstance(raw, dict) else None, evidence)


def make(book_id, lesson_id, kind, language, before_generate=None):
    """`before_generate` runs after a cache miss and before the model call (rate limit, capacity). Return {'cached': bool, 'material': {...}}. Raises LookupError for an unknown book/lesson."""
    manifest = active(book_id)
    lesson = find_lesson(book_id, lesson_id)
    if not manifest or not lesson:
        raise LookupError('Lesson not found')
    cached = store.studio_get(book_id, manifest['version'], lesson_id, kind, language)
    if cached and (kind != 'audio' or audio_file(book_id, manifest['version'], lesson_id, language)):
        return {'cached': True, 'material': cached}
    if before_generate:
        before_generate()
    evidence = lesson_chunks(book_id, manifest['version'], lesson)
    if not evidence:
        raise ProviderError('This lesson has no readable text yet.', 422)
    items = _generate(kind, language, lesson, evidence)[: KINDS[kind]['want']]
    if len(items) < KINDS[kind]['minimum']:
        raise ProviderError('Could not make reliable study material from this lesson. Please try again.', 502)
    material = {
        'kind': kind,
        'book_id': book_id,
        'lesson': lesson,
        'language': language,
        'version': manifest['version'],
        'items': items,
    }
    if kind == 'audio':
        pcm, rate = audio.speak(items)
        base = DATA / 'studio_audio' / book_id / manifest['version'] / f'{lesson_id}-{language}'
        audio.encode(pcm, rate, base)
        material['seconds'] = round(len(pcm) / 2 / rate)
    store.studio_put(book_id, manifest['version'], lesson_id, kind, language, material)
    return {'cached': False, 'material': material}
