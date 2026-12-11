"""Lesson maps (kaggle/lessons.json) and the textbook passages that belong to one lesson."""

import json
from functools import lru_cache

from ..config import ROOT
from ..retrieval import load_index

LESSONS_FILE = ROOT / 'kaggle' / 'lessons.json'
MAX_CONTEXT_CHARS = 45000


@lru_cache(maxsize=1)
def _raw():
    return json.loads(LESSONS_FILE.read_text(encoding='utf-8')) if LESSONS_FILE.exists() else {}


def lessons(book_id, last_page):
    """Lessons of a book in page order. A lesson runs from its start page to the page before the next one."""
    rows = sorted(_raw().get(book_id, []), key=lambda r: r['pdf_page'])
    out = []
    for n, row in enumerate(rows):
        end = rows[n + 1]['pdf_page'] - 1 if n + 1 < len(rows) else last_page
        out.append(
            {
                'id': f'L{n + 1:02d}',
                'title': row['title'],
                'section': row.get('section', ''),
                'author': row.get('author', ''),
                'start_page': row['pdf_page'],
                'end_page': max(end, row['pdf_page']),
            }
        )
    return out


def sample_evenly(chunks, max_chars=MAX_CONTEXT_CHARS):
    """Keep reading order; if the lesson is longer than the budget, take evenly spaced chunks."""
    if sum(len(c['text']) for c in chunks) <= max_chars:
        return chunks
    average = sum(len(c['text']) for c in chunks) / len(chunks)
    keep = max(1, int(max_chars / average))
    step = len(chunks) / keep
    return [chunks[int(i * step)] for i in range(keep)]


def lesson_chunks(book_id, version, lesson):
    _meta, chunks, _vectors, _bm25 = load_index(book_id, version)
    inside = [c for c in chunks if lesson['start_page'] <= c['page'] <= lesson['end_page']]
    inside.sort(key=lambda c: c['page'])
    return sample_evenly(inside)
