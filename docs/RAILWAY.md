# Deploying to Railway (one service: API + web app)

The `Dockerfile` builds the React app, then runs a single FastAPI process that serves both the API and the site.
Railway reads `railway.json` (Dockerfile build, `/health/live` check, one replica).

## Why one replica
Rate limits, per-conversation locks and the daily AI budget live in process memory, and SQLite has a single
writer. Do not raise replicas or `--workers` without moving those to Redis and Postgres first.

## Resources
The query-embedding model (Qwen3-Embedding-0.6B) runs inside the server. Expect about 3 to 4 GB of RAM in use and
a 3 GB image. Railway bills RAM by use, so budget roughly 25 to 40 USD a month for an always-on service of this size,
plus Gemini usage. Check Railway's current prices before committing.

## Steps
1. **Create the service** from the GitHub repo (or `railway up`). Railway finds the `Dockerfile`.
2. **Add a volume** mounted at `/data` (holds `app.sqlite3`, indexes, audio). 5 GB is plenty.
3. **Variables:**

   | Variable | Value |
   | --- | --- |
   | `GEMINI_API_KEY` | your key (set a spend cap in Google AI Studio) |
   | `PUBLIC_HOSTS` | the Railway domain, e.g. `pathshala.up.railway.app` (add a custom domain later, comma separated) |
   | `COOKIE_SECURE` | `1` |
   | `TRUST_PROXY` | `1` (Railway's proxy supplies the visitor address; used for per-address rate limits) |
   | `AI_DAILY_BUDGET` | `3000` fresh model calls per UTC day (chat + study material); lower it to cap cost |
   | `SEED_URL` | link to `seed.tar.gz` (below) |
   | `GEMINI_CHAT_MODEL` / `GEMINI_MODEL` | optional; defaults `gemini-3.5-flash` / `gemini-3.5-flash-lite` |

4. **Build the seed on your Mac** (indexes, pre-generated study material, audio; no chat history):
   ```bash
   python backend/scripts/export_seed.py seed.tar.gz
   ```
   Upload it to private storage and put a (pre-signed, expiring) URL in `SEED_URL`. On every start,
   `backend/scripts/seed.py` copies any index version it does not have and adds missing study items; nothing
   already on the volume is overwritten. Remove `SEED_URL` once the volume is loaded.
5. **Deploy**, open the domain, then check `/health/ready` lists all four books.
6. **Add new study material later:** run `make_studio.py` locally, export a new seed, update `SEED_URL`, redeploy.

## Before sharing it widely
- There are no accounts: a visitor is a cookie. Limits are per cookie (10/min) and per address (30/min), and the daily budget caps spend.
- Conversations are deleted after 24 hours; there are no backups of the volume unless you enable them.
- Textbooks are NCTB books and generated material is AI-written from them. Do not include exam guides or other
  copyrighted material in the seed. The Lipighor font file is not in the image (licence); the site falls back to Noto Sans Bengali.
- Not tested on Railway itself or with Docker on this machine (no Railway CLI here, and the Docker image was not built): the first deploy may need a tweak.
