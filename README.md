# LexiFlow v2 — Bilingual Vocabulary Learning Platform

LexiFlow is a bilingual (English ↔ Chinese) vocabulary learning web application built with **React 19 + TypeScript + Tailwind CSS v4**, **FastAPI + SQLAlchemy + Pydantic v2**, and **PostgreSQL**.

## What's New in v2
- Accurate EN↔ZH translation mapping & phrase/sentence saving (no more swapped Chinese meaning or `null` crashes)
- Rich vocabulary cards with persisted phonetics, example translations, dictionary audio URLs, and personal notes
- Server-side search, sorting, filtering, pagination, and inline editing
- **SM-2 Spaced Repetition Flashcards** (3D flip, reverse ZH→EN toggle, keyboard shortcuts) and **Quick Quiz** mode
- **CSV / JSON Export & Import** (UTF-8 BOM Excel-compatible CSV with formula-injection protection)
- Zero new required runtime packages in `requirements.txt` or `package.json`

## Upgrading from v1 (Preserving Existing Data)
1. Copy the updated files into your project directory (keep your existing `backend/.env`, `backend/venv`, and `frontend/node_modules`).
2. From `backend/`, activate your virtual environment and run the idempotent migration script:
   ```bash
   python migrate_db.py
   ```
   This adds the new columns (`phonetic`, `example_translation`, `audio_url`, `notes`, SM-2 fields, `updated_at`) and the unique functional index `uq_vocabulary_lower_word_language` without deleting existing rows.

## Fresh Local Setup
### 1. Backend
```bash
cd backend
python -m venv venv
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
# Optional for tests:
pip install -r requirements-dev.txt
```
Copy `backend/.env.example` to `backend/.env` and fill in your PostgreSQL credentials, then:
```bash
python create_tables.py
python -m uvicorn app.main:app --reload
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Optional: copy `frontend/.env.example` to `frontend/.env` to customize `VITE_API_URL`.

### 3. Windows One-Click Launcher
Double-click `start_lexiflow.bat` (supports both `backend\venv` and `backend\.venv`).

## Verification Commands
Run these locally after replacing files:
```bash
# Backend tests (no .env required)
cd backend
pytest -v

# Frontend type check, production build & lint
cd frontend
npm run lint
npm run build
```

See `CHANGELOG.md` and `docs/API_REFERENCE.md` for full details.
