import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _load():
    # backend/scripts/evaluate.py runs argparse under __main__ only, so it is safe to import by path
    spec = importlib.util.spec_from_file_location('evaluate_script', ROOT / 'backend' / 'scripts' / 'evaluate.py')
    module = importlib.util.module_from_spec(spec)
    sys.modules['evaluate_script'] = module
    spec.loader.exec_module(module)
    return module


def test_score_hit_recall_and_mrr_at_each_k():
    ev = _load()
    m = ev.score([9, 4, 7, 4, 2], {4, 2})
    assert (m['hit_at_1'], m['hit_at_3'], m['hit_at_5']) == (0, 1, 1)
    assert m['reciprocal_rank_at_3'] == 0.5 and m['reciprocal_rank_at_1'] == 0
    assert m['page_recall_at_3'] == 0.5 and m['page_recall_at_5'] == 1.0  # page 4 repeated, counted once
    assert ev.score([1, 2], {3})['hit_at_10'] == 0


def test_breakdown_groups_by_tag_and_book():
    ev = _load()
    rows = [
        {'book_id': 'a', 'tags': ['bn', 'grammar'], 'hit_at_5': 1, 'reciprocal_rank_at_5': 1.0},
        {'book_id': 'a', 'tags': ['banglish'], 'hit_at_5': 0, 'reciprocal_rank_at_5': 0.0},
    ]
    assert ev.breakdown(rows, 'book_id')['a']['hit_at_5'] == 0.5
    tags = ev.breakdown(rows, 'tags')
    assert set(tags) == {'bn', 'grammar', 'banglish'} and tags['banglish']['hit_at_5'] == 0
