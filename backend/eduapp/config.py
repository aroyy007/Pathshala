"""Process-wide settings read from the environment (and an optional .env file)."""

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
if os.getenv('EDUAPP_SKIP_DOTENV') != '1':
    load_dotenv(ROOT / '.env')
DATA = Path(os.getenv('EDUAPP_DATA_DIR', str(ROOT / 'data')))
DATA.mkdir(parents=True, exist_ok=True)
MODEL = os.getenv('EMBEDDING_MODEL', 'Qwen/Qwen3-Embedding-0.6B')
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-3.5-flash-lite')  # study material (batch, cached)
GEMINI_CHAT_MODEL = os.getenv(
    'GEMINI_CHAT_MODEL', 'gemini-3.5-flash'
)  # live chat answers: stronger, less over-cautious
GEMINI_TTS_MODEL = os.getenv('GEMINI_TTS_MODEL', 'gemini-3.8-flash-lite-tts')
# Public deployment: comma separated host names the site is served from (e.g. pathshala.up.railway.app).
PUBLIC_HOSTS = [h.strip().lower() for h in os.getenv('PUBLIC_HOSTS', '').split(',') if h.strip()]
TRUST_PROXY = os.getenv('TRUST_PROXY') == '1'  # read the client IP from X-Forwarded-For (only behind a trusted proxy)
AI_DAILY_BUDGET = int(os.getenv('AI_DAILY_BUDGET', '3000'))  # fresh model calls (chat + study material) per UTC day
IP_RATE_LIMIT_PER_MINUTE = int(
    os.getenv('IP_RATE_LIMIT_PER_MINUTE', '30')
)  # per visitor address; raise it behind a shared front proxy
