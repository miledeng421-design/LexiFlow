# LexiFlow v2 API Reference

Base URL: `http://127.0.0.1:8000` (interactive Swagger UI at `/docs`).

## Health
| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | API status banner |
| GET | `/health` | Basic liveness check |
| GET | `/health/db` | Database connectivity check (`503` if unreachable) |

## Translation
| Method | Endpoint | Description |
|---|---|---|
| POST | `/translate/` | Translate EN↔ZH text (max 450 UTF-8 bytes). Body: `{"text": "...", "include_example_translation": true}`. Returns `422` invalid/oversized input, `429` rate limit, `502` upstream failure. |

## Vocabulary
| Method | Endpoint | Description |
|---|---|---|
| GET | `/vocabulary/` | List entries (filters: `status`, `language`, `q`, `due_only`, `sort`, `limit`, `offset`) |
| GET | `/vocabulary/paginated` | Paginated listing (`page`, `page_size`, `total`, `total_pages`, `items`) |
| GET | `/vocabulary/stats` | Returns `total`, `unfamiliar`, `mastered`, `due_for_review`, `reviewed_count` |
| GET | `/vocabulary/exists` | Lightweight duplicate check (`?word=...&language=English`) |
| GET | `/vocabulary/review/due` | Due SM-2 review queue (`?limit=20`) |
| GET | `/vocabulary/export` | Download vocabulary (`?format=csv` or `?format=json`) |
| POST | `/vocabulary/import` | Bulk import JSON (`{"format":"json","items":[...]}`) or CSV (`{"format":"csv","csv_content":"..."}`) |
| POST | `/vocabulary/` | Create entry (`201`, or `409` duplicate / `422` validation error) |
| GET | `/vocabulary/{id}` | Fetch single entry (`404` if missing) |
| PATCH | `/vocabulary/{id}` | Update entry fields (`409` conflict / `404` missing) |
| PATCH | `/vocabulary/{id}/status` | Update status (`unfamiliar` \| `mastered`) |
| POST | `/vocabulary/{id}/review` | Submit SM-2 rating (`{"quality": 0..5}`) |
| DELETE | `/vocabulary/{id}` | Delete entry (`200`, or `404` if missing) |
