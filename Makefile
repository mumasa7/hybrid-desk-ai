SHELL := /bin/bash

BACKEND_DIR := backend
FRONTEND_DIR := frontend
VENV_DIR := $(BACKEND_DIR)/.venv

.PHONY: help setup env backend frontend dev

help:
	@echo "Perintah tersedia untuk HybridDesk AI:"
	@echo "  make setup     - Siapkan file .env dan install dependency backend (uv) & frontend (npm)"
	@echo "  make dev       - Jalankan backend (FastAPI) & frontend (Next.js) paralel dalam 1 terminal"
	@echo "  make backend   - Jalankan hanya backend FastAPI (port 8000)"
	@echo "  make frontend  - Jalankan hanya frontend Next.js (port 3000)"

env:
	@if [ ! -f "$(BACKEND_DIR)/.env" ]; then cp ".env.example" "$(BACKEND_DIR)/.env"; echo "Created $(BACKEND_DIR)/.env"; fi
	@if [ ! -f "$(FRONTEND_DIR)/.env.local" ]; then cp "$(FRONTEND_DIR)/.env.local.example" "$(FRONTEND_DIR)/.env.local"; echo "Created $(FRONTEND_DIR)/.env.local"; fi

setup: env
	@if [ ! -d "$(VENV_DIR)" ]; then uv venv "$(VENV_DIR)"; fi
	uv pip install --python "$(VENV_DIR)/bin/python" -r "$(BACKEND_DIR)/requirements.txt"
	cd "$(FRONTEND_DIR)" && npm install

backend: env
	cd "$(BACKEND_DIR)" && .venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

frontend: env
	cd "$(FRONTEND_DIR)" && npm run dev

dev: env
	@if [ ! -d "$(VENV_DIR)" ]; then echo "Menyiapkan dependency backend (uv)..."; uv venv "$(VENV_DIR)" && uv pip install --python "$(VENV_DIR)/bin/python" -r "$(BACKEND_DIR)/requirements.txt"; fi
	@if [ ! -d "$(FRONTEND_DIR)/node_modules" ]; then echo "Menyiapkan dependency frontend (npm)..."; (cd "$(FRONTEND_DIR)" && npm install); fi
	@echo "Menjalankan HybridDesk AI (Backend :8000 + Frontend :3000)..."
	@echo "Tekan Ctrl+C untuk menghentikan semua service."
	@trap 'kill 0' SIGINT SIGTERM EXIT; \
	(cd "$(BACKEND_DIR)" && .venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000 2>&1 | sed 's/^/[backend]  /') & \
	(cd "$(FRONTEND_DIR)" && npm run dev 2>&1 | sed 's/^/[frontend] /') & \
	wait
