from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse

from ...catalog import book_by_id
from ...chat.service import answer_question
from ...config import DATA, MODEL
from ...generation import ProviderError
from ...retrieval import active, load_index
from ...storage import store
from .. import limits
from ..deps import owned
from ..schemas import MessageInput, SessionInput

router = APIRouter(prefix='/api/v1')
MAX_SESSIONS_PER_OWNER = 50


@router.get('/sessions')
def list_sessions(req: Request):
    return store.sessions(req.state.owner)


@router.post('/sessions', status_code=201)
def create_session(body: SessionInput, req: Request):
    if not book_by_id(body.collection_id):
        raise HTTPException(404, 'Book not found')
    manifest = active(body.collection_id)
    if not manifest or manifest['model'] != MODEL:
        raise HTTPException(503, 'This book is not indexed yet. Run the ingestion command first.')
    if len(store.sessions(req.state.owner)) >= MAX_SESSIONS_PER_OWNER:
        raise HTTPException(429, 'Conversation limit reached. Delete an old conversation first.')
    return store.create(req.state.owner, body.collection_id, manifest['version'])


@router.get('/sessions/{sid}/messages')
def messages(sid: str, req: Request):
    session = owned(req, sid)
    return {
        'session': {
            'id': session['id'],
            'book_id': session['book_id'],
            'version': session['version'],
        },
        'messages': store.history(sid),
    }


@router.delete('/sessions/{sid}', status_code=204)
def delete_session(sid: str, req: Request):
    owned(req, sid)
    lock = limits.session_locks[sid]
    if not lock.acquire(blocking=False):
        raise HTTPException(409, 'Please wait for the current answer before deleting.')
    try:
        store.delete(req.state.owner, sid)
    finally:
        lock.release()
    return Response(status_code=204)


@router.post('/sessions/{sid}/messages', status_code=201)
def answer(sid: str, body: MessageInput, req: Request):
    session = owned(req, sid)
    text = body.text.strip()
    if not text:
        raise HTTPException(422, 'Enter a question')
    client_id = str(body.client_message_id)
    lock = limits.session_locks[sid]
    if not lock.acquire(blocking=False):
        raise HTTPException(409, 'An answer is already being prepared in this conversation.')
    try:
        previous = store.existing(sid, client_id)
        if previous:
            if previous['question'] != text or previous['language'] != body.answer_language:
                raise HTTPException(409, 'Message ID was already used for a different question')
            return previous['result']
        limits.rate(req.state.owner, req.state.ip)
        if not limits.capacity.acquire(blocking=False):
            raise HTTPException(503, 'The study assistant is busy. Please try again shortly.')
        try:
            result = answer_question(session, text, body.answer_language, store.history(sid))
            store.add(sid, client_id, text, body.answer_language, result)
            return result
        except ProviderError as error:
            raise HTTPException(error.status, error.message) from None
        except (ValueError, FileNotFoundError):
            raise HTTPException(
                503,
                'This book index could not be loaded. Rebuild its index and try again.',
            ) from None
        finally:
            limits.capacity.release()
    finally:
        lock.release()


@router.get('/sessions/{sid}/evidence/{eid}')
def evidence(sid: str, eid: str, req: Request):
    session = owned(req, sid)
    _meta, chunks, _vectors, _bm25 = load_index(session['book_id'], session['version'])
    chunk = next((c for c in chunks if c['id'] == eid), None)
    if not chunk:
        raise HTTPException(404, 'Evidence not found in this book')
    return chunk | {
        'book_id': session['book_id'],
        'version': session['version'],
        'pdf_url': f'/api/v1/sessions/{sid}/pdf#page={chunk["page"]}',
    }


@router.get('/sessions/{sid}/pdf')
def pdf(sid: str, req: Request):
    session = owned(req, sid)
    path = DATA / 'indexes' / session['book_id'] / session['version'] / 'source.pdf'
    if not path.exists():
        raise HTTPException(404, 'PDF not available')
    return FileResponse(path, media_type='application/pdf', headers={'Content-Disposition': 'inline'})
