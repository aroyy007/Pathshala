"""Shared request dependencies."""

from fastapi import HTTPException, Request

from ..storage import store


def owned(req: Request, sid: str):
    session = store.session(req.state.owner, sid)
    if not session:
        raise HTTPException(404, 'Conversation not found or expired')
    return session
