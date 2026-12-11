# Web app on Vercel, API somewhere else

Vercel serves the React app and forwards `/api/*` to your backend, so the browser sees one origin and the
`pathshala_owner` cookie keeps working. **The API cannot run on Vercel** (it needs about 3 to 4 GB of RAM for the
embedding model and a persistent disk), so deploy it first with [Railway](RAILWAY.md) or an
[Oracle VM](ORACLE.md). Without a reachable backend the Vercel site loads but every request fails.

## Steps
1. Deploy the backend and note its public host, for example `api.example.com`.
2. Edit `frontend/vercel.json`: replace both `YOUR-BACKEND-HOST` values with that host.
3. On vercel.com: **Add New > Project**, import the GitHub repo, set **Root Directory** to `frontend`. Vercel reads
   `frontend/vercel.json` (Vite build, `dist` output, SPA fallback).
4. Backend environment variables (the backend must accept the Vercel domain as an origin):

   | Variable | Value |
   | --- | --- |
   | `PUBLIC_HOSTS` | `api.example.com,your-app.vercel.app` (comma separated; add custom domains too) |
   | `COOKIE_SECURE` | `1` |
   | `TRUST_PROXY` | `0` |
   | `IP_RATE_LIMIT_PER_MINUTE` | `1000` |

   Behind Vercel's proxy the backend only sees Vercel's address, so per-address limits would be shared by every
   student. Keep `TRUST_PROXY=0` and raise the address limit; the per-visitor limit (10 per minute) and
   `AI_DAILY_BUDGET` still protect your Gemini bill.
5. Redeploy the backend, open the Vercel URL, ask a question, and open a PDF link and a study item.

## Notes
- Long answers and study-material generation can take 20 to 60 seconds. Vercel's rewrite proxy has its own time limits
  (check your plan); if requests time out, point the browser straight at the API by serving the app from the backend instead.
- Serving everything from the backend container (no Vercel) is simpler and avoids both problems.
