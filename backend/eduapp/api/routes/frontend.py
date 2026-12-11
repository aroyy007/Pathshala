"""Serve the built React client when frontend/dist exists (single-process deployments)."""

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from ...config import ROOT

WEB_DIST = ROOT / 'frontend' / 'dist'


def mount_frontend(app: FastAPI):
    if not WEB_DIST.exists():
        return

    app.mount('/assets', StaticFiles(directory=WEB_DIST / 'assets'), name='assets')

    @app.get('/')
    @app.get('/study')
    def frontend():
        return FileResponse(WEB_DIST / 'index.html')
