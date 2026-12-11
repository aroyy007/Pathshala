"""Read-only access to immutable, versioned per-book indexes under data/indexes."""

import json
from functools import lru_cache

import numpy as np
from rank_bm25 import BM25Okapi

from ..config import DATA, MODEL
from .text import tokens


def active(book_id):
    path = DATA / 'indexes' / book_id / 'active.json'
    return json.loads(path.read_text()) if path.exists() else None


@lru_cache(maxsize=12)
def load_index(book_id, version):
    base = DATA / 'indexes' / book_id / version
    meta = json.loads((base / 'manifest.json').read_text())
    if meta['model'] != MODEL:
        raise ValueError('Index embedding model differs from configured model. Rebuild required.')
    chunks = json.loads((base / 'chunks.json').read_text())
    vectors = np.load(base / 'vectors.npy', allow_pickle=False)
    if len(chunks) != len(vectors) or not np.isfinite(vectors).all():
        raise ValueError('Invalid index')
    return meta, chunks, vectors, BM25Okapi([tokens(c['search_text']) for c in chunks])
