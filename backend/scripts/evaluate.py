"""Evaluate retrieval against manually verified page labels; no LLM judge required.

JSONL fields: id, book_id, question, relevant_pages (one-based PDF pages); optional: tags (list), verified (bool).
Only answerable questions with verified labels belong in this retrieval set.

    python scripts/evaluate.py evals/golden_ssc_draft.jsonl                  # hybrid (what the app uses)
    python scripts/evaluate.py evals/golden_ssc_draft.jsonl --mode dense      # ablations: dense | bm25 | hybrid
    python scripts/evaluate.py evals/golden_ssc_draft.jsonl --compare artifacts/before.json

Metrics are computed over the top-k retrieved *chunks* (a page can appear more than once):
hit@k, recall@k (share of labelled pages found) and MRR@k, for k in 1, 3, 5, 10.
"""

import argparse
import collections
import json
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np

from eduapp.catalog import book_by_id
from eduapp.retrieval import active, encode, load_index, retrieve, tokens

KS = (1, 3, 5, 10)


def search(mode, book_id, version, question, limit):
    """Return retrieved chunks. `hybrid` is exactly the production path; dense/bm25 are ablations."""
    if mode == 'hybrid':
        return retrieve(book_id, version, question, limit=limit)
    _, chunks, vectors, bm25 = load_index(book_id, version)
    if mode == 'dense':
        order = np.argsort(-(vectors @ encode([question], query=True)[0]), kind='stable')[:limit]
    else:
        scores = bm25.get_scores(tokens(question))
        order = [int(i) for i in np.argsort(-scores, kind='stable')[:limit] if scores[i] > 0]
    return [chunks[int(i)] for i in order]


def score(pages, relevant):
    metrics = {}
    for k in KS:
        top = pages[:k]
        ranks = [rank for rank, page in enumerate(top, 1) if page in relevant]
        metrics[f'hit_at_{k}'] = int(bool(ranks))
        metrics[f'page_recall_at_{k}'] = len(set(top) & relevant) / len(relevant)
        metrics[f'reciprocal_rank_at_{k}'] = 1 / min(ranks) if ranks else 0
    return metrics


def summarize(results):
    keys = [key for key in results[0] if key.startswith(('hit_at', 'page_recall_at', 'reciprocal_rank_at'))] + [
        'latency_ms'
    ]
    return {key: round(statistics.mean(r[key] for r in results), 4) for key in keys}


def breakdown(results, field):
    groups = collections.defaultdict(list)
    for result in results:
        for value in result[field] if isinstance(result[field], list) else [result[field]]:
            groups[value].append(result)
    return {
        value: {
            'questions': len(rows),
            **{key: round(statistics.mean(r[key] for r in rows), 3) for key in ('hit_at_5', 'reciprocal_rank_at_5')},
        }
        for value, rows in sorted(groups.items())
    }


def print_report(report, compare=None):
    metrics = report['metrics']
    print(f'\n{report["questions"]} questions, mode={report["mode"]}, versions={report["versions"]}')
    print(f'{"metric":<24}{"value":>9}' + (f'{"before":>9}{"delta":>9}' if compare else ''))
    for key, value in metrics.items():
        line = f'{key:<24}{value:>9.3f}'
        if compare and key in compare['metrics']:
            old = compare['metrics'][key]
            line += f'{old:>9.3f}{value - old:>+9.3f}'
        print(line)
    for field in ('book_id', 'tags'):
        print(f'\nby {field}:')
        for name, row in report['breakdown'][field].items():
            print(
                f'  {name:<22} n={row["questions"]:<3} hit@5={row["hit_at_5"]:.2f} mrr@5={row["reciprocal_rank_at_5"]:.2f}'
            )
    misses = [r for r in report['results'] if not r['hit_at_5']]
    if misses:
        print(f'\nmissed at top-5 ({len(misses)}):')
        for r in misses:
            print(f'  {r["id"]}: wanted {r["relevant_pages"]}, got {r["retrieved_pages"][:5]}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('dataset', type=Path)
    parser.add_argument('--output', type=Path, default=Path('artifacts/retrieval-evaluation.json'))
    parser.add_argument('--mode', choices=['hybrid', 'dense', 'bm25'], default='hybrid')
    parser.add_argument('--compare', type=Path, help='Earlier report JSON to show deltas against')
    args = parser.parse_args()
    rows = [json.loads(line) for line in args.dataset.read_text(encoding='utf-8').splitlines() if line.strip()]
    if not rows:
        raise SystemExit('Dataset is empty; label evidence pages before evaluation')
    results, versions = [], {}
    for row in rows:
        if (
            not book_by_id(row['book_id'])
            or not row['relevant_pages']
            or not all(type(p) is int and p > 0 for p in row['relevant_pages'])
        ):
            raise SystemExit('Invalid collection or one-based evidence page labels')
        index = active(row['book_id'])
        if not index:
            raise SystemExit(f'No active index for {row["book_id"]}')
        versions[row['book_id']] = index['version']
        start = time.perf_counter()
        hits = search(args.mode, row['book_id'], index['version'], row['question'], max(KS))
        latency = round((time.perf_counter() - start) * 1000, 2)
        pages = [hit['page'] for hit in hits]
        results.append(
            {
                'id': row['id'],
                'book_id': row['book_id'],
                'tags': row.get('tags', []),
                'version': index['version'],
                'relevant_pages': row['relevant_pages'],
                'retrieved_pages': pages,
                **score(pages, set(row['relevant_pages'])),
                'latency_ms': latency,
            }
        )
    report = {
        'questions': len(results),
        'mode': args.mode,
        'versions': versions,
        'labels_verified': sum(bool(r.get('verified')) for r in rows),
        'metrics': summarize(results),
        'breakdown': {'book_id': breakdown(results, 'book_id'), 'tags': breakdown(results, 'tags')},
        'notes': 'Latency includes cold loading for the first query. Labels must be manually verified. No answer correctness claim.',
        'results': results,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    compare = json.loads(args.compare.read_text(encoding='utf-8')) if args.compare else None
    print_report(report, compare)
    if report['labels_verified'] < len(rows):
        print(
            f'\nWARNING: only {report["labels_verified"]}/{len(rows)} labels are marked verified. Treat these numbers as indicative.'
        )


if __name__ == '__main__':
    main()
