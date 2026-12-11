from fastapi import APIRouter, HTTPException, Request

from ...storage import store
from ..schemas import FeedbackInput, SavedInput

router = APIRouter(prefix='/api/v1')


def _require_message(req, mid):
    if not store.message_owned(req.state.owner, mid):
        raise HTTPException(404, 'Answer not found')


@router.get('/saved')
def saved(req: Request):
    return store.saved(req.state.owner)


@router.put('/messages/{mid}/saved')
def save(mid: str, body: SavedInput, req: Request):
    _require_message(req, mid)
    store.save(req.state.owner, mid, body.enabled)
    return {'saved': body.enabled}


@router.put('/messages/{mid}/feedback')
def feedback(mid: str, body: FeedbackInput, req: Request):
    _require_message(req, mid)
    store.feedback(req.state.owner, mid, body.rating)
    return {'recorded': True}
