"""Hybrid retrieval: exact dense search and BM25, fused with reciprocal-rank fusion."""

import numpy as np

from .embedding import encode
from .index import load_index
from .text import tokens

RRF_K = 60
CANDIDATES_PER_RANKER = 20
MAX_QUERY_VARIANTS = 3


def fuse(rankings):
    scores = {}
    for ranking in rankings:
        for rank, idx in enumerate(ranking, 1):
            scores[idx] = scores.get(idx, 0) + 1 / (RRF_K + rank)
    return sorted(scores, key=lambda idx: (-scores[idx], idx))


def retrieve(book_id, version, question, limit=5, variants=None):
    _meta, chunks, vectors, bm25 = load_index(book_id, version)
    questions = list(dict.fromkeys([question] + list(variants or [])))[:MAX_QUERY_VARIANTS]
    query_vectors = encode(questions, query=True)
    if vectors.shape[1] != query_vectors.shape[1]:
        raise ValueError('Embedding dimension mismatch')
    dense_scores = [vectors @ q for q in query_vectors]
    lexical_scores = [bm25.get_scores(tokens(value)) for value in questions]
    rankings = []
    for dense, lexical in zip(dense_scores, lexical_scores):
        rankings.append(np.argsort(-dense, kind='stable')[:CANDIDATES_PER_RANKER].tolist())
        rankings.append([int(i) for i in np.argsort(-lexical, kind='stable')[:CANDIDATES_PER_RANKER] if lexical[i] > 0])
    selected = fuse(rankings)[:limit]
    return [
        dict(
            chunks[i],
            dense_score=float(max(score[i] for score in dense_scores)),
            lexical_score=float(max(score[i] for score in lexical_scores)),
        )
        for i in selected
    ]
