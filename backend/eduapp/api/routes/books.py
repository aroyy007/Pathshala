import json

from fastapi import APIRouter

from ...catalog import BOOKS
from ...config import DATA, MODEL
from ...retrieval import active

router = APIRouter(prefix='/api/v1')


@router.get('/corpora')
def corpora():
    result = []
    for book in BOOKS:
        manifest = active(book['id'])
        quality_path = DATA / 'indexes' / book['id'] / 'quality.json'
        quality = json.loads(quality_path.read_text()) if quality_path.exists() else None
        ready = manifest and manifest['model'] == MODEL
        result.append(
            book
            | {
                'status': 'ready' if ready else 'needs_index',
                'pages': manifest['pages'] if manifest else None,
                'chunks': manifest['chunks'] if manifest else None,
                'version': manifest['version'] if manifest else None,
                'quality': quality,
                'pdf_available': (DATA / 'raw' / f'{book["id"]}.pdf').exists(),
            }
        )
    return result
