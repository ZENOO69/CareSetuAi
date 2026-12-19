"""Main launcher for the CareSetu website (FastAPI backend + React/Vite frontend)."""

from __future__ import annotations

import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
WEB_DIR = ROOT / "web"


def ensure_env_files() -> None:
    backend_env = BACKEND_DIR / ".env"
    if not backend_env.exists():
        shutil.copyfile(BACKEND_DIR / ".env.example", backend_env)

    web_env = WEB_DIR / ".env.local"
    if not web_env.exists():
        shutil.copyfile(WEB_DIR / ".env.example", web_env)


def resolve_python() -> str:
    venv_win = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
    venv_unix = BACKEND_DIR / ".venv" / "bin" / "python"
    if venv_win.exists():
        return str(venv_win)
    if venv_unix.exists():
        return str(venv_unix)
    return sys.executable


def load_env_file(env_path: Path) -> dict[str, str]:
    loaded: dict[str, str] = {}
    if not env_path.exists():
        return loaded
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        loaded[key.strip()] = val.strip().strip('"').strip("'")
    return loaded


def main() -> int:
    ensure_env_files()
    python_bin = resolve_python()
    npm_bin = "npm.cmd" if os.name == "nt" else "npm"

    backend_env = {**os.environ, **load_env_file(BACKEND_DIR / ".env")}
    backend_proc = subprocess.Popen(
        [python_bin, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(BACKEND_DIR),
        env=backend_env,
    )

    web_env = {**os.environ, "VITE_USE_LIVE_API": "true", "VITE_API_BASE_URL": "http://127.0.0.1:8000"}
    web_proc = subprocess.Popen(
        [npm_bin, "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173"],
        cwd=str(WEB_DIR),
        env=web_env,
    )

    print("CareSetu Website running:")
    print("  Web app : http://127.0.0.1:5173")
    print("  API docs: http://127.0.0.1:8000/docs")

    def shutdown(_signum=None, _frame=None) -> None:
        for proc in (web_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    try:
        while backend_proc.poll() is None and web_proc.poll() is None:
            time.sleep(0.5)
    finally:
        shutdown()
        for proc in (web_proc, backend_proc):
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
