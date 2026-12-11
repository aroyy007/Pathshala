"""Grounding checks: every cited quote must appear verbatim in the retrieved evidence."""

import re

_QUOTE_MARKS = str.maketrans({'‘': "'", '’': "'", '“': '"', '”': '"'})


def _plain(text):
    """Whitespace and curly-vs-straight quote marks are not content: models routinely swap them when copying."""
    return re.sub(r'\s+', ' ', text.translate(_QUOTE_MARKS)).strip()


def validate(result, evidence):
    if not isinstance(result, dict):
        raise ValueError('Response must be an object')
    if (
        result.get('status') not in ('answered', 'insufficient_evidence', 'needs_clarification')
        or not isinstance(result.get('answer'), str)
        or not result['answer'].strip()
    ):
        raise ValueError('Invalid response')
    if not isinstance(result.get('citations'), list):
        raise ValueError('Citations must be an array')
    source = {c['id']: c for c in evidence}
    citations = []
    for item in result.get('citations', []):
        if not isinstance(item, dict):
            raise ValueError('Citation must be an object')
        c = source.get(item.get('evidence_id'))
        quote = item.get('quote', '')
        if not c or not isinstance(quote, str) or len(quote.strip()) < 3 or _plain(quote) not in _plain(c['text']):
            raise ValueError('Unsupported quote')
        if c['id'] not in [x['evidence_id'] for x in citations]:
            citations.append({'evidence_id': c['id'], 'page': c['page'], 'quote': quote})
    if result['status'] == 'answered' and not citations:
        raise ValueError('Answer missing citation')
    if result['status'] != 'answered':
        citations = []
    return {
        'status': result['status'],
        'answer': result['answer'].strip(),
        'citations': citations,
    }
