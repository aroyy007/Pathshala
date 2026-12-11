"""Retrieval layer: text utilities, embeddings, index loading and hybrid search."""

from .banglish import expand_banglish, looks_banglish
from .embedding import embedder, encode
from .index import active, load_index
from .search import fuse, retrieve
from .text import normalize, tokens

__all__ = [
    'active',
    'embedder',
    'encode',
    'expand_banglish',
    'fuse',
    'load_index',
    'looks_banglish',
    'normalize',
    'retrieve',
    'tokens',
]
