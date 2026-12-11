PYTHON ?= .venv/bin/python
PNPM ?= pnpm

.PHONY: dev-api dev-web test lint format build ingest audit evaluate check
dev-api:
	$(PYTHON) -m uvicorn eduapp.app:app --app-dir backend --host 127.0.0.1 --port 8000
dev-web:
	$(PNPM) --dir frontend dev
test:
	$(PYTHON) -m pytest -q
lint:
	$(PYTHON) -m ruff check backend
format:
	$(PYTHON) -m ruff format backend
build:
	$(PNPM) --dir frontend build
ingest:
	$(PYTHON) backend/scripts/ingest.py
audit:
	$(PYTHON) backend/scripts/audit_books.py
evaluate:
	$(PYTHON) backend/scripts/evaluate.py $(DATASET)
check: lint test build
