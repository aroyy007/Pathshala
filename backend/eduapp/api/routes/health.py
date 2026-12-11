import os

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from ...catalog import BOOKS
from ...config import GEMINI_CHAT_MODEL, MODEL
from ...retrieval import active

router = APIRouter()


@router.get('/health/live')
def live():
    return {'status': 'ok'}


@router.get('/health/ready')
def ready():
    available = [b['id'] for b in BOOKS if active(b['id'])]
    return JSONResponse(
        {
            'status': 'ready' if available else 'awaiting_books',
            'ready_books': available,
        },
        status_code=200 if available else 503,
    )


@router.get('/api/v1/status')
def status():
    return {
        'generator': GEMINI_CHAT_MODEL,
        'embedding': MODEL,
        'gemini_configured': bool(os.getenv('GEMINI_API_KEY')),
        'retrieval': 'Dense + BM25 / RRF with Banglish expansion',
        'storage': 'Local SQLite + immutable NumPy vectors',
        'retention_hours': 24,
        'reranker_enabled': False,
        'banglish_enabled': True,
    }
