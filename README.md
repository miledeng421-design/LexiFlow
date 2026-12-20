# LexiFlow v3 — Bilingual Vocabulary Learning Platform

LexiFlow is a bilingual (English ↔ Chinese) vocabulary learning web application built with **React 19 + TypeScript + Tailwind CSS v4**, **FastAPI + SQLAlchemy + Pydantic v2**, and **PostgreSQL**.

## What's New in v3.0.0
- **Tags & Categories**: Organize vocabulary with normalized `#tags` (create, edit, filter, CSV/JSON round-trip, and review by tag)
- **Manual Entry & Batch Actions**: Add words manually via modal and multi-select words to batch mark mastered/unfamiliar, add tags, or delete
- **Spelling / Dictation Mode & Upgraded Review**:
  - New **Dictation** practice mode with pronunciation playback, first-letter hints, and missed-word retry
  - Upgraded **Quick Quiz** with reverse ZH→EN toggle, `1-4` keyboard shortcuts, optional SM-2 schedule sync, and missed-word retry
  - **SM-2 Flashcards** now re-queue "Again" cards at the end of the current session
- **Learning Analytics Dashboard (`Stats` tab)**: Persistent `review_logs` tracking daily study streaks (current & longest), 7/14/30-day review activity bar chart, overall accuracy rate, mastery progress, and top tags
- **Dark Mode, Bilingual UI (EN / 中文) & Toast Notifications**: System-aware light/dark theme and browser-locale-aware EN/ZH interface persisted to `localStorage`, plus custom confirmation dialogs
- **Performance & Engineering Upgrades**:
  - Single aggregated SQL query for `/vocabulary/stats`
  - Thread-safe translation LRU cache (`threading.Lock`)
  - Frontend `/health/db` status monitoring with click-to-retry
  - Zero `oxlint` warnings, **Vitest + Testing Library** frontend test suite, and **GitHub Actions CI**

## Upgrading from v1 / v2 (Preserving Existing Data)
1. Pull or copy the updated files (keep your existing `backend/.env`, `backend/venv`, and `frontend/node_modules`).
2. From `backend/`, run the idempotent migration script:
   ```bash
   python migrate_db.py
   ```
   This adds `vocabulary.tags` and creates the `review_logs` table without modifying or deleting existing rows.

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
```bash
# Backend tests (no .env required)
cd backend
pytest -v

# Frontend tests, lint, type-check & production build
cd frontend
npm test
npm run lint
npm run build
```

See `CHANGELOG.md` for full release history.
