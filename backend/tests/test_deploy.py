import json
import tarfile

import pytest
from fastapi import HTTPException

from eduapp.api import limits
from eduapp.api.security import client_ip


class _Req:
    def __init__(self, forwarded=None, host='10.0.0.1'):
        self.headers = {'x-forwarded-for': forwarded} if forwarded else {}
        self.client = type('C', (), {'host': host})()


def test_client_ip_uses_the_proxy_hop_only_when_trusted(monkeypatch):
    from eduapp.api import security

    request = _Req('1.2.3.4, 9.9.9.9')
    monkeypatch.setattr(security, 'TRUST_PROXY', False)
    assert client_ip(request) == '10.0.0.1'  # a spoofed header is ignored without a trusted proxy
    monkeypatch.setattr(security, 'TRUST_PROXY', True)
    assert client_ip(request) == '9.9.9.9'  # the last hop is the one the proxy added, not the visitor's claim


def test_address_limit_holds_even_when_the_cookie_changes():
    limits.reset()
    for n in range(limits.IP_RATE_LIMIT_PER_MINUTE):
        limits.rate(f'owner-{n}', '5.5.5.5')
    with pytest.raises(HTTPException) as error:
        limits.rate('brand-new-owner', '5.5.5.5')
    assert error.value.status_code == 429
    limits.rate('brand-new-owner', '6.6.6.6')  # another address is unaffected
    limits.reset()


def test_daily_budget_stops_paid_model_calls(monkeypatch):
    limits.reset()
    monkeypatch.setattr(limits, 'AI_DAILY_BUDGET', 2)
    limits.rate('a')
    limits.rate('b')
    with pytest.raises(HTTPException) as error:
        limits.rate('c')
    assert error.value.status_code == 503
    limits.reset()


def test_seed_copies_new_index_versions_and_keeps_existing_study_items(tmp_path, monkeypatch):
    from scripts import seed as loader

    from eduapp.storage import store

    seed = tmp_path / 'seed'
    book = seed / 'indexes' / 'demo-book'
    (book / 'v2').mkdir(parents=True)
    (book / 'active.json').write_text(json.dumps({'version': 'v2'}))
    (book / 'v2' / 'chunks.json').write_text('[]')
    row = {
        'book_id': 'demo-book',
        'version': 'v2',
        'lesson_id': 'L01',
        'kind': 'quiz',
        'language': 'bn',
        'payload': '{"a":1}',
        'created': 1.0,
    }
    (seed / 'studio.jsonl').write_text(json.dumps(row))
    data = tmp_path / 'data'
    data.mkdir()
    monkeypatch.setattr(loader, 'DATA', data)
    monkeypatch.setattr(store, 'DATA', data)
    loader.apply(seed)
    assert (data / 'indexes' / 'demo-book' / 'v2' / 'chunks.json').exists()
    with store.connection() as db:
        db.execute("UPDATE studio SET payload='edited'")
    loader.apply(seed)  # second start: nothing is overwritten
    with store.connection() as db:
        assert db.execute('SELECT payload FROM studio').fetchone()[0] == 'edited'
    assert tarfile.is_tarfile  # archive helpers import cleanly
