"""Anonymous owner cookie, request-size/origin guards and security headers."""

import os
import secrets

from fastapi.responses import JSONResponse

from ..config import PUBLIC_HOSTS, TRUST_PROXY

ALLOWED_ORIGINS = (
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:8000',
    'http://127.0.0.1:8000',
)
ALLOWED_ORIGINS += tuple(f'https://{host}' for host in PUBLIC_HOSTS)
MAX_BODY_BYTES = 16384
OWNER_COOKIE = 'pathshala_owner'
_HEX = '0123456789abcdef'


def valid_owner(value):
    return len(value) == 64 and all(char in _HEX for char in value)


def client_ip(request):
    """The caller's address. Behind a trusted proxy use the last X-Forwarded-For hop, which the proxy itself added."""
    if TRUST_PROXY:
        hops = [h.strip() for h in request.headers.get('x-forwarded-for', '').split(',') if h.strip()]
        if hops:
            return hops[-1]
    return request.client.host if request.client else 'unknown'


async def security_middleware(request, call_next):
    if request.method in ('POST', 'PUT', 'DELETE', 'PATCH'):
        origin = request.headers.get('origin')
        if origin and origin not in ALLOWED_ORIGINS:
            return JSONResponse({'detail': 'Origin not allowed'}, status_code=403)
        try:
            if int(request.headers.get('content-length', '0')) > MAX_BODY_BYTES:
                return JSONResponse({'detail': 'Request too large'}, status_code=413)
        except ValueError:
            return JSONResponse({'detail': 'Invalid content length'}, status_code=400)
    owner = request.cookies.get(OWNER_COOKIE, '')
    is_new = not valid_owner(owner)
    if is_new:
        owner = secrets.token_hex(32)
    request.state.owner = owner
    request.state.ip = client_ip(request)
    response = await call_next(request)
    if is_new:
        response.set_cookie(
            OWNER_COOKIE,
            owner,
            httponly=True,
            samesite='strict',
            secure=os.getenv('COOKIE_SECURE') == '1',
            max_age=86400,
        )
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'same-origin'
    response.headers['X-Frame-Options'] = 'SAMEORIGIN'
    if request.url.path.startswith('/api'):
        response.headers['Cache-Control'] = 'no-store'
    return response
