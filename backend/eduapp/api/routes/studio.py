from fastapi import APIRouter, HTTPException, Path, Request
from fastapi.responses import FileResponse

from ...catalog import book_by_id
from ...generation import ProviderError
from ...retrieval import active
from ...studio import KINDS, lesson_list, make
from ...studio.service import audio_file
from .. import limits
from ..schemas import StudioInput

router = APIRouter(prefix='/api/v1')


@router.get('/books/{book_id}/lessons')
def lessons(book_id: str):
    if not book_by_id(book_id):
        raise HTTPException(404, 'Book not found')
    return lesson_list(book_id)


@router.get('/studio/audio/{book_id}/{lesson_id}/{language}')
def studio_audio(book_id: str, lesson_id: str = Path(pattern=r'^L\d{2,3}$'), language: str = Path(pattern='^(bn|en)$')):
    manifest = active(book_id) if book_by_id(book_id) else None
    path = audio_file(book_id, manifest['version'], lesson_id, language) if manifest else None
    if not path:
        raise HTTPException(404, 'Audio not found')
    return FileResponse(path, media_type='audio/mpeg' if path.suffix == '.mp3' else 'audio/wav')


@router.post('/studio/{kind}')
def studio(kind: str, body: StudioInput, req: Request):
    if kind not in KINDS:
        raise HTTPException(404, 'Unknown study material type')
    if not book_by_id(body.book_id):
        raise HTTPException(404, 'Book not found')
    try:
        # Cached material is free; only a fresh generation is rate limited and uses a model slot.
        return make(body.book_id, body.lesson_id, kind, body.language, before_generate=lambda: _admit(req))
    except LookupError:
        raise HTTPException(404, 'Lesson not found') from None
    except ProviderError as error:
        raise HTTPException(error.status, str(error)) from None
    finally:
        _release(req)


def _admit(req):
    limits.rate(req.state.owner, req.state.ip)
    if not limits.capacity.acquire(blocking=False):
        raise HTTPException(
            429, 'The study service is busy. Please try again in a moment.', headers={'Retry-After': '10'}
        )
    req.state.holds_slot = True


def _release(req):
    if getattr(req.state, 'holds_slot', False):
        req.state.holds_slot = False
        limits.capacity.release()
