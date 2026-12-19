# CareSetu AI — Home Elder Care Website

A privacy-conscious web platform that coordinates daily routines, appointments, verified caregiver handovers, an encrypted SHA-256 wellness record book, and one-tap SOS alerting for older adults living at home and their family caregivers.

## Architecture (Website Only)

- **`web/`** — React 19 + TypeScript + Vite + Tailwind CSS v4 + Radix UI + TanStack Query + `openapi-fetch` + React Hook Form + Zod + Firebase Auth + MSW (dev sandbox).
- **`backend/`** — Python FastAPI + Pydantic + SQLAlchemy 2.0 + Alembic (SQLite dev / PostgreSQL production), Fernet field encryption + SHA-256 tamper-evident record book, and Twilio SMS SOS dispatch.
- **`ElderCare/`** — API draft contract (`openapi.draft.json`), sample fixtures (`examples/`), and project notes.

## Quick Start

### 1. Run the Website (Frontend + Dev Sandbox)
```sh
cd web
npm install
npm run dev
```

### 2. Run the FastAPI Backend
```sh
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload
```
Copy `web/.env.example` to `web/.env.local` (set `VITE_USE_LIVE_API=true` and Firebase keys) and `backend/.env.example` to `backend/.env` for live mode.

### 3. Verification Commands
- Frontend: `cd web && npm run typecheck && npm run lint && npm run test:run && npm run build && npm run test:e2e`
- Backend: `cd backend && .\.venv\Scripts\pytest.exe -v`
