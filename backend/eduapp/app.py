"""FastAPI application factory. Run with: uvicorn eduapp.app:app --app-dir backend."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .api.routes import books, conversations, health, library, studio
from .api.routes.frontend import mount_frontend
from .api.security import security_middleware
from .config import PUBLIC_HOSTS
from .storage import store

ALLOWED_HOSTS = ['localhost', '127.0.0.1', 'testserver', *PUBLIC_HOSTS]
if PUBLIC_HOSTS:
    ALLOWED_HOSTS.append('healthcheck.railway.app')  # Railway's health probe sends this Host header


@asynccontextmanager
async def lifespan(_app):
    store.init()
    store.purge()
    yield


def create_app() -> FastAPI:
    application = FastAPI(title='Pathshala API', version='0.1.0', lifespan=lifespan)
    application.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)
    application.add_middleware(BaseHTTPMiddleware, dispatch=security_middleware)
    for module in (health, books, conversations, library, studio):
        application.include_router(module.router)
    mount_frontend(application)
    return application


app = create_app()
