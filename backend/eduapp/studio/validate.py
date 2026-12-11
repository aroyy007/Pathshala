"""Keep only generated study items that can be traced to a verbatim quote in the lesson text."""

import random
import re


def _squash(text):
    return re.sub(r'\s+', ' ', text).strip()


def _source(item, chunks):
    """The evidence chunk an item cites, or None when the quote is not verbatim in that chunk."""
    chunk = chunks.get(item.get('evidence_id'))
    quote = item.get('quote')
    if not chunk or not isinstance(quote, str) or len(_squash(quote)) < 3:
        return None
    return chunk if _squash(quote) in _squash(chunk['text']) else None


def _text(value, minimum=1):
    return isinstance(value, str) and len(value.strip()) >= minimum


def check_quiz(raw, evidence, rng=None):
    rng = rng or random
    chunks = {c['id']: c for c in evidence}
    items = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        chunk = _source(item, chunks)
        options = item.get('options')
        answer = item.get('answer_index')
        if (
            not chunk
            or not _text(item.get('question'), 5)
            or not _text(item.get('explanation'), 3)
            or not isinstance(options, list)
            or len(options) != 4
            or not all(_text(o) for o in options)
            or len({_squash(o) for o in options}) != 4
            or not isinstance(answer, int)
            or isinstance(answer, bool)
            or not 0 <= answer < 4
        ):
            continue
        order = list(range(4))
        rng.shuffle(order)  # models favour one answer position; shuffle so the position carries no hint
        items.append(
            {
                'question': item['question'].strip(),
                'options': [options[i].strip() for i in order],
                'answer_index': order.index(answer),
                'explanation': item['explanation'].strip(),
                'evidence_id': chunk['id'],
                'page': chunk['page'],
                'quote': _squash(item['quote']),
            }
        )
    return _unique(items, 'question')


def check_flashcards(raw, evidence):
    chunks = {c['id']: c for c in evidence}
    items = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        chunk = _source(item, chunks)
        if not chunk or not _text(item.get('front'), 2) or not _text(item.get('back'), 2):
            continue
        items.append(
            {
                'front': item['front'].strip(),
                'back': item['back'].strip(),
                'evidence_id': chunk['id'],
                'page': chunk['page'],
                'quote': _squash(item['quote']),
            }
        )
    return _unique(items, 'front')


def check_slides(raw, evidence):
    chunks = {c['id']: c for c in evidence}
    items = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        chunk = _source(item, chunks)
        bullets = item.get('bullets')
        if (
            not chunk
            or not _text(item.get('title'), 2)
            or not isinstance(bullets, list)
            or not 1 <= len(bullets) <= 6
            or not all(_text(b) for b in bullets)
        ):
            continue
        items.append(
            {
                'title': item['title'].strip(),
                'bullets': [b.strip() for b in bullets],
                'evidence_id': chunk['id'],
                'page': chunk['page'],
                'quote': _squash(item['quote']),
            }
        )
    return _unique(items, 'title')


def check_report(raw, evidence):
    chunks = {c['id']: c for c in evidence}
    items = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict):
            continue
        chunk = _source(item, chunks)
        if not chunk or not _text(item.get('heading'), 2) or not _text(item.get('body'), 10):
            continue
        items.append(
            {
                'heading': item['heading'].strip(),
                'body': item['body'].strip(),
                'evidence_id': chunk['id'],
                'page': chunk['page'],
                'quote': _squash(item['quote']),
            }
        )
    return _unique(items, 'heading')


def check_mindmap(raw, evidence):
    chunks = {c['id']: c for c in evidence}
    branches = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict) or not _text(item.get('label'), 2) or not isinstance(item.get('points'), list):
            continue
        points = []
        for point in item['points']:
            chunk = _source(point, chunks) if isinstance(point, dict) else None
            if chunk and _text(point.get('text'), 2):
                points.append(
                    {
                        'text': point['text'].strip(),
                        'evidence_id': chunk['id'],
                        'page': chunk['page'],
                        'quote': _squash(point['quote']),
                    }
                )
        if points:
            branches.append({'label': item['label'].strip(), 'points': points})
    return _unique(branches, 'label')


LEVELS = ('জ্ঞান', 'অনুধাবন', 'প্রয়োগ', 'উচ্চতর দক্ষতা')


class _KeepOrder:
    @staticmethod
    def shuffle(order):
        """বহুপদী options (i ও ii, i ও iii, ...) keep their conventional order."""


def check_exam_mcq(raw, evidence):
    items = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict) or item.get('level') not in LEVELS:
            continue
        statements = [x.strip() for x in item.get('statements') or [] if _text(x, 2)]
        if item.get('statements') and len(statements) != 3:
            continue
        kept = check_quiz([item], evidence, _KeepOrder if statements else None)
        if kept:
            items.append({**kept[0], 'level': item['level'], 'statements': statements})
    return _unique(items, 'question')


PARTS = (('ka', 'ক', 1), ('kha', 'খ', 2), ('ga', 'গ', 3), ('gha', 'ঘ', 4))


def check_exam_creative(raw, evidence):
    """A সৃজনশীল item survives only if its উদ্দীপক exists and all four parts quote the lesson verbatim."""
    chunks = {c['id']: c for c in evidence}
    items = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict) or not _text(item.get('stimulus'), 15):
            continue
        parts = []
        for key, label, marks in PARTS:
            part = item.get(key)
            chunk = _source(part, chunks) if isinstance(part, dict) else None
            if not chunk or not _text(part.get('question'), 3) or not _text(part.get('answer'), 3):
                break
            parts.append(
                {
                    'label': label,
                    'marks': marks,
                    'question': part['question'].strip(),
                    'answer': part['answer'].strip(),
                    'evidence_id': chunk['id'],
                    'page': chunk['page'],
                    'quote': _squash(part['quote']),
                }
            )
        if len(parts) == 4:
            items.append({'stimulus': item['stimulus'].strip(), 'parts': parts})
    return _unique(items, 'stimulus')


MAX_UNCITED_CHARS = 160
MIN_CITED_TURNS = 5


def check_audio(raw, evidence):
    """Keep a spoken turn if its quote is verbatim; a turn without a quote must be a short transition."""
    chunks = {c['id']: c for c in evidence}
    turns = []
    for item in raw if isinstance(raw, list) else []:
        if not isinstance(item, dict) or item.get('speaker') not in ('A', 'B') or not _text(item.get('text'), 2):
            continue
        text = item['text'].strip()
        if item.get('quote') or item.get('evidence_id'):
            chunk = _source(item, chunks)
            if not chunk:
                continue
            turns.append(
                {
                    'speaker': item['speaker'],
                    'text': text,
                    'evidence_id': chunk['id'],
                    'page': chunk['page'],
                    'quote': _squash(item['quote']),
                }
            )
        elif len(text) <= MAX_UNCITED_CHARS:
            turns.append({'speaker': item['speaker'], 'text': text, 'evidence_id': None, 'page': None, 'quote': None})
    cited = sum(1 for t in turns if t['quote'])
    return turns if cited >= MIN_CITED_TURNS else []


def _unique(items, field):
    seen, out = set(), []
    for item in items:
        key = _squash(item[field]).casefold()
        if key not in seen:
            seen.add(key)
            out.append(item)
    return out
