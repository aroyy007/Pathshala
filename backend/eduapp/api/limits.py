"""In-process concurrency and rate limits (single-instance deployment)."""

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException

from ..config import AI_DAILY_BUDGET

RATE_LIMIT_PER_MINUTE = 10
IP_RATE_LIMIT_PER_MINUTE = 30  # a visitor can clear cookies to get a fresh owner id; the address still counts
MAX_CONCURRENT_ANSWERS = 2

session_locks = defaultdict(threading.Lock)
capacity = threading.BoundedSemaphore(MAX_CONCURRENT_ANSWERS)
_rate = defaultdict(deque)
_rate_lock = threading.Lock()
_budget = {'day': None, 'used': 0}


def _check(window, now, limit):
    while window and window[0] < now - 60:
        window.popleft()
    if len(window) >= limit:
        raise HTTPException(
            429,
            'Please wait a moment before asking another question.',
            headers={'Retry-After': '60'},
        )


def rate(owner, ip=None):
    """Per-minute limits by visitor cookie and by address, plus a daily cap on paid model calls (cost control)."""
    with _rate_lock:
        now = time.monotonic()
        windows = [(_rate[owner], RATE_LIMIT_PER_MINUTE)]
        if ip:
            windows.append((_rate['ip:' + ip], IP_RATE_LIMIT_PER_MINUTE))
        for window, limit in windows:
            _check(window, now, limit)
        today = time.strftime('%Y-%m-%d', time.gmtime())
        if _budget['day'] != today:
            _budget.update(day=today, used=0)
        if _budget['used'] >= AI_DAILY_BUDGET:
            raise HTTPException(503, 'Daily study limit reached. Please come back tomorrow.')
        _budget['used'] += 1
        for window, _limit in windows:
            window.append(now)


def reset():
    """Clear rate-limit state (used by tests)."""
    with _rate_lock:
        _rate.clear()
        _budget.update(day=None, used=0)
