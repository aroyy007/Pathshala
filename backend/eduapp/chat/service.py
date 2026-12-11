"""Question-answering use case: resolve the query, retrieve evidence, generate a grounded answer."""

import time
import uuid

from ..generation import generate
from ..retrieval import expand_banglish, looks_banglish, retrieve

# Short follow-ups that lean on the previous turn (pronouns, "why", ...).
FOLLOW_UP_MAX_CHARS = 180
FOLLOW_UP_HINTS = (
    'তিনি',
    'তার ',
    'এটা',
    'সেটা',
    'কেন',
    'সে ',
    'he ',
    'she ',
    'it ',
    'why',
    'that',
)


def resolve_query(text, history):
    """Attach the previous question to a short anaphoric follow-up; no extra LLM call."""
    if history and len(text) < FOLLOW_UP_MAX_CHARS and any(hint in text.casefold() for hint in FOLLOW_UP_HINTS):
        return history[-1]['question'] + '\nFollow-up: ' + text
    return text


def pick_language(requested, text):
    if requested != 'auto':
        return requested
    if any('ঀ' <= char <= '৿' for char in text) or looks_banglish(text):
        return 'bn'
    return 'en'


def answer_question(session, text, requested_language, history):
    start = time.monotonic()
    query = resolve_query(text, history)
    variants = expand_banglish(query)
    evidence = retrieve(session['book_id'], session['version'], query, variants=variants)
    language = pick_language(requested_language, text)
    result = generate(text, language, evidence, history)
    result.update(
        {
            'id': str(uuid.uuid4()),
            'book_id': session['book_id'],
            'version': session['version'],
            'answer_language': language,
            'trace_id': str(uuid.uuid4()),
            'elapsed_ms': round((time.monotonic() - start) * 1000),
        }
    )
    return result
