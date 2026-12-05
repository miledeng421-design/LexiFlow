# LexiFlow - Bilingual Vocabulary Learning Platform

LexiFlow is a bilingual vocabulary learning web application designed to help users translate words and text between English and Chinese, build a personal vocabulary notebook, and manage their vocabulary learning progress.

The application combines a React frontend, a FastAPI backend, and a PostgreSQL database.

## Features

### 1. Translation
- Translate English words and text into Chinese.
- Translate Chinese words and text into English.
- Display English vocabulary information, including part of speech, phonetic transcription, meaning, and example sentences when available.
- Listen to English word pronunciation.
- Save translated vocabulary directly to the Notebook.
- Prevent duplicate vocabulary entries.

### 2. Vocabulary Notebook
- View saved vocabulary in one place.
- Filter vocabulary by learning status:
  - All
  - Unfamiliar
  - Mastered
- View vocabulary statistics.
- Listen to word pronunciation.
- Update vocabulary learning status.
- Delete vocabulary with confirmation.
- Display recently added words first.
- Preserve vocabulary data using PostgreSQL.

## Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript |
| Styling | Tailwind CSS, CSS |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Data Validation | Pydantic |
| Translation | MyMemory Translation API |
| Dictionary | Free Dictionary API |
| Testing | Pytest, FastAPI TestClient |
| Version Control | Git, GitHub |

## System Architecture

```text
+-----------------------------+
|        React Frontend       |
|                             |
|  Translation Page           |
|  Vocabulary Notebook        |
+--------------+--------------+
               |
               | HTTP Requests
               | REST API
               v
+-----------------------------+
|        FastAPI Backend      |
|                             |
|  Translation API            |
|  Vocabulary API             |
|  Business Logic             |
+--------------+--------------+
               |
               | SQLAlchemy
               v
+-----------------------------+
|       PostgreSQL            |
|                             |
|  Vocabulary Records         |
|  Learning Status            |
|  Creation Timestamps        |
+-----------------------------+
```

## Project Structure

```text
LexiFlow/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── translation.py
│   │   │   └── vocabulary.py
│   │   │
│   │   ├── models/
│   │   │   └── vocabulary.py
│   │   │
│   │   ├── schemas/
│   │   │   └── vocabulary.py
│   │   │
│   │   ├── services/
│   │   │   └── translation.py
│   │   │
│   │   ├── database.py
│   │   └── main.py
│   │
│   ├── tests/
│   │   ├── conftest.py
│   │   ├── test_translation.py
│   │   ├── test_translation_service.py
│   │   └── test_vocabulary.py
│   │
│   ├── create_tables.py
│   ├── test_db.py
│   ├── requirements.txt
│   └── requirements-dev.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.tsx
│   │
│   ├── package.json
│   └── vite.config.ts
│
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

Make sure the following tools are installed:

- Python
- Node.js and npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/miledeng421-design/LexiFlow.git
cd LexiFlow
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a Python virtual environment:

```bash
python -m venv venv
```

Activate the virtual environment.

Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

Install the project dependencies:

```bash
pip install -r requirements.txt
```

For development and testing, install the additional development dependencies:

```bash
pip install -r requirements-dev.txt
```

### 3. Configure Environment Variables

Create a `.env` file inside the backend directory.

```env
DB_USER=your_database_username
DB_PASSWORD=your_database_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=lexiflow_db
```

Replace the placeholder values with your local PostgreSQL configuration.

Create a PostgreSQL database named `lexiflow_db` before starting the application.

### 4. Initialize Database Tables

From the backend directory, run:

```bash
python create_tables.py
```

### 5. Start the Backend Server

```bash
python -m uvicorn app.main:app --reload
```

Backend API:

http://127.0.0.1:8000

Interactive API Documentation:

http://127.0.0.1:8000/docs

### 6. Frontend Setup

Open a new terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the frontend in your browser:

http://localhost:5173

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/translate/` | Translate text between English and Chinese |
| GET | `/vocabulary/` | Retrieve vocabulary records |
| POST | `/vocabulary/` | Add a vocabulary record |
| GET | `/vocabulary/stats` | Retrieve vocabulary statistics |
| PATCH | `/vocabulary/{id}/status` | Update learning status |
| DELETE | `/vocabulary/{id}` | Delete a vocabulary record |

## Testing

LexiFlow includes both manual system testing and automated backend testing.

### 1. Manual System Testing

Six manual system testing scenarios were completed successfully:

- English-to-Chinese translation.
- Chinese-to-English translation.
- Vocabulary pronunciation.
- Duplicate vocabulary prevention.
- Vocabulary status management and filtering.
- Delete confirmation and data persistence after browser refresh.

### 2. Automated Backend Testing

The backend uses **Pytest** and **FastAPI TestClient** for automated testing.

The test suite covers:

- Translation API functionality and error handling.
- Language detection and English word validation.
- Translation service response handling.
- Dictionary lookup and fallback behavior.
- Vocabulary creation, retrieval, filtering, updating, and deletion.
- Duplicate prevention and invalid input handling.

Tests use an independent in-memory SQLite database to isolate vocabulary API tests from the PostgreSQL development database. External translation and dictionary requests are mocked where appropriate.

**Latest test result: 40 passed, 0 failed.**

Run all backend tests from the `backend` directory:

```bash
pytest -v
```

Run a specific test file:

```bash
pytest tests/test_translation.py -v
```

## Future Improvements

Potential improvements for future versions include:

- Responsive UI improvements.
- Vocabulary learning exercises.
- Spaced repetition learning.
- Improved translation and dictionary data coverage.
- Deployment to a cloud hosting platform.

## Author

Developed as a personal software development project.

GitHub: https://github.com/miledeng421-design

## License

This project is currently available for educational and portfolio demonstration purposes.