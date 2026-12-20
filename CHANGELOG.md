# LexiFlow Changelog

## v3.0.0

### Code Quality & Performance
- **Single-query stats aggregation**: Replaced 5 separate `COUNT` queries in `GET /vocabulary/stats` with one aggregated SQL query.
- **Thread-safe translation cache**: Guarded `_translation_cache` in `backend/app/services/translation.py` with `threading.Lock`.
- **Database-aware health check**: Frontend `checkBackendHealth` now checks `/health/db` to distinguish API offline vs. database unavailable, with click-to-retry in the navbar.
- **Zero lint warnings**: Resolved all `react(set-state-in-effect)` and `react(only-export-components)` warnings in `oxlint`.

### New Features
- **Tags & Categories**: Added `vocabulary.tags` column, `GET /vocabulary/tags`, exact tag filtering across Notebook & Review, tag badges on word cards, and CSV/JSON tag import/export.
- **Manual Add & Batch Management**: Added `AddWordModal` for manual vocabulary entry and `POST /vocabulary/batch` for multi-select status updates, tagging, and deletion.
- **Spelling / Dictation Mode & Enhanced Review**:
  - Added **Dictation** practice mode with audio playback, hints, and wrong-word retry.
  - Enhanced **Quick Quiz** with `1-4` keyboard shortcuts, reverse ZH→EN toggle, missed-word review/retry, and optional SM-2 sync toggle.
  - Enhanced **SM-2 Flashcards** so "Again" cards re-queue at the end of the current session.
- **Learning Analytics (`Stats` tab)**: Added `review_logs` table, `GET /vocabulary/analytics?days=7|14|30`, streak calculation (current & longest), daily activity chart, accuracy rate, mastery bar, and top tags breakdown.
- **UX Polish**: Added Dark Mode (system-aware), EN/中文 bilingual UI toggle, persistent recent translation queries (`localStorage`), Toast notifications, and custom confirmation modal.

### Testing & CI
- Expanded backend `pytest` suite to 52 tests covering tags, batch operations, review modes, streaks, and analytics.
- Added frontend **Vitest + Testing Library + jsdom** test suite (`npm test`).
- Added `.github/workflows/ci.yml` for automated backend + frontend CI checks.

---

## v2.0.0

## Bug Fixes & Stability
- **Fixed Chinese-to-English display & save bug**: Translation results now expose `suggested_word` (English side) and `suggested_translation` (Chinese meaning) so searching Chinese terms (e.g. `苹果`) correctly displays the Chinese meaning and saves `word: "apple", translation: "苹果"` instead of duplicating `"apple"`.
- **Fixed phrase & sentence handling**: `english_word` is now properly typed as `string | null`; phrases and short sentences display cleanly, pronounce properly, and can be saved to the Notebook when within DB length limits.
- **Unified UTF-8 byte length validation**: Both Pydantic `TranslationRequest` and `translation.py` enforce `450` UTF-8 bytes (matching MyMemory API constraints), preventing >150 Chinese character payloads from slipping past schema validation.
- **Decoupled DB config from module import**: `app/database.py` now initializes the engine and session factory lazily (`get_engine()`, `get_session_factory()`), so `pytest` runs cleanly with no `.env` file present.
- **Strict input validation & whitespace stripping**: `VocabularyCreate` and `VocabularyUpdate` strip leading/trailing whitespace, normalize blank optionals to `None`, validate column max lengths (`422` instead of DB `500`), and reject invalid `audio_url` schemes.
- **Consistent HTTP status codes**: `DELETE /vocabulary/{id}` now returns `404` when not found; MyMemory quota warnings/HTTP 429 return `429`; malformed JSON or upstream errors return `502`.
- **Improved dictionary lookup**: URL-encodes queried words (`quote`), normalizes protocol-relative audio URLs (`//...` → `https://...`), keeps `part_of_speech` paired with the matching `example`, and returns up to 2 English definitions & 5 synonyms.
- **Database uniqueness constraint**: Added case-insensitive functional unique index `uq_vocabulary_lower_word_language` on `(LOWER(word), language)` and handled `IntegrityError` as `409`.
- **Replaced full-table duplicate check**: Added lightweight `GET /vocabulary/exists` so translating no longer fetches the entire notebook.
- **Removed unused Vite CSS template (`App.css`)** and updated `index.html` title to `LexiFlow — Bilingual Vocabulary Learning`.

## Refactoring & Config
- Added centralized `backend/app/config.py` with env-driven `CORS_ORIGINS`, `DATABASE_URL`, `HTTP_TIMEOUT_SECONDS`, and optional `MYMEMORY_EMAIL`.
- Added in-memory TTL LRU translation cache (200 entries, 10-minute TTL).
- Split monolithic `frontend/src/App.tsx` into `types/`, `services/api.ts`, `utils/`, `components/`, and `pages/`.
- Added `frontend/src/vite-env.d.ts` and `VITE_API_URL` support.
- Added `AbortController` cancellation on Notebook/Review fetches and isolated per-page error states.
- Updated `start_lexiflow.bat` to support both `backend\venv` and `backend\.venv` and check `/health/db`.

## New Features
- **Rich vocabulary persistence**: Stored `phonetic`, `example_translation`, `audio_url`, `notes`, and `updated_at` in PostgreSQL (with idempotent `backend/migrate_db.py` to upgrade v1 tables without data loss).
- **Notebook search, sort & pagination**: `GET /vocabulary/paginated` with debounced keyword search, status/due filtering, sorting, and pagination controls.
- **Edit vocabulary entries**: `PATCH /vocabulary/{id}` and `EditWordModal` UI.
- **SM-2 spaced repetition review**: `backend/app/services/sm2.py`, `GET /vocabulary/review/due`, `POST /vocabulary/{id}/review`, and 3D flip `Flashcards` tab with keyboard shortcuts (`Space` flip, `1-4` rate) plus reverse ZH→EN mode.
- **Quick Quiz mode**: 4-option multiple-choice quiz generated from saved vocabulary.
- **CSV / JSON Import & Export**: `GET /vocabulary/export?format=csv|json` (with UTF-8 BOM & formula-injection sanitization) and `POST /vocabulary/import` (deduplicated, zero extra dependencies).
- **Translate UX upgrades**: Live UTF-8 byte counter, `Ctrl+Enter` shortcut, recent query chips, dictionary definitions/synonyms, and toggle for example sentence translation.
