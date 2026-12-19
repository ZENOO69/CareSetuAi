# CareSetu — Home Elder Care Website

A simple, privacy-conscious, multilingual (English, हिन्दी, मराठी) website that coordinates daily routines, appointments, verified caregiver handovers, an encrypted SHA-256 wellness record book, and family SOS alerts for older adults living at home.

## Architecture (Website Only)

- **`main.py`** — Main launcher that verifies local env files and starts both the FastAPI API and Vite web server together.
- **`web/`** — React 19 + TypeScript + Vite + Tailwind CSS v4 + Radix UI + TanStack Query + `openapi-fetch` + React Hook Form + Zod + Firebase Auth + i18n (`en`, `hi`, `mr`) + MSW (dev sandbox).
- **`backend/`** — Python FastAPI + Pydantic + SQLAlchemy 2.0 + Alembic (SQLite dev / PostgreSQL production), Fernet field encryption + SHA-256 tamper-evident record book, and Twilio SMS SOS dispatch.
- **`ElderCare/`** — API draft contract (`openapi.draft.json`), sample fixtures (`examples/`), and planning notes.

## Quick Start

### Run Full Website (FastAPI + React/Vite) via `main.py`
```sh
backend\.venv\Scripts\python.exe main.py
```
- Web app: `http://127.0.0.1:5173`
- API docs: `http://127.0.0.1:8000/docs`

### Run Frontend Standalone (MSW Dev Sandbox)
```sh
cd web
npm install
npm run dev
```

### 3. Verification Commands
- Frontend: `cd web && npm run typecheck && npm run lint && npm run test:run && npm run build && npm run test:e2e`
- Backend: `cd backend && .\.venv\Scripts\pytest.exe -v`
