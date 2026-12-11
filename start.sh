#!/bin/sh
set -e
# The volume mounted at /data holds the database, indexes and audio; the model is baked into the image.
mkdir -p /data
ln -sfn /opt/models/hub /data/models
python backend/scripts/seed.py
exec uvicorn eduapp.app:app --app-dir backend --host 0.0.0.0 --port "${PORT:-8000}" --workers 1 --proxy-headers --forwarded-allow-ips='*'
