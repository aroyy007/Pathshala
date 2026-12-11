"""Lazy, thread-safe wrapper around the sentence-transformers embedding model."""

import os
import threading

import numpy as np

from ..config import DATA, MODEL

_model = None
_model_lock = threading.Lock()
_inference_lock = threading.Lock()


def embedder():
    global _model
    with _model_lock:
        if _model is None:
            import torch
            from sentence_transformers import SentenceTransformer

            device = os.getenv(
                'EMBEDDING_DEVICE',
                'mps' if torch.backends.mps.is_available() else 'cpu',
            )
            _model = SentenceTransformer(
                MODEL,
                token=os.getenv('HUGGINGFACE_API_KEY') or None,
                cache_folder=str(DATA / 'models'),
                device=device,
            )
            _model.max_seq_length = 512
    return _model


def encode(texts, query=False):
    model = embedder()
    kwargs = {}
    if query and 'Qwen3' in MODEL:
        kwargs['prompt'] = 'Instruct: Retrieve Bengali textbook passages that answer the question.\nQuery: '
    if 'multilingual-e5' in MODEL:
        texts = [('query: ' if query else 'passage: ') + t for t in texts]
    with _inference_lock:
        vectors = model.encode(
            texts,
            batch_size=8,
            normalize_embeddings=True,
            show_progress_bar=False,
            **kwargs,
        )
    return np.asarray(vectors, dtype=np.float32)
