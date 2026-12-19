"""Main launcher for the CareSetu website (FastAPI backend + React/Vite frontend)."""

from __future__ import annotations

import os
import shutil
import signal
import socket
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


def is_port_in_use(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.4)
        return sock.connect_ex((host, port)) == 0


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

    procs: list[subprocess.Popen[bytes]] = []

    if is_port_in_use("127.0.0.1", 8000):
        print("FastAPI backend already running on http://127.0.0.1:8000")
    else:
        backend_env = {**os.environ, **load_env_file(BACKEND_DIR / ".env")}
        procs.append(
            subprocess.Popen(
                [python_bin, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
                cwd=str(BACKEND_DIR),
                env=backend_env,
            )
        )

    if is_port_in_use("127.0.0.1", 5173):
        print("Vite frontend already running on http://127.0.0.1:5173")
    else:
        web_env = {
            **os.environ,
            "VITE_USE_LIVE_API": "true",
            "VITE_API_BASE_URL": "http://127.0.0.1:8000",
        }
        procs.append(
            subprocess.Popen(
                [npm_bin, "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173", "--bypass-lock"],
                cwd=str(WEB_DIR),
                env=web_env,
            )
        )

    print("CareSetu Website ready:")
    print("  Web app : http://127.0.0.1:5173")
    print("  API docs: http://127.0.0.1:8000/docs")

    if not procs:
        return 0

    def shutdown(_signum=None, _frame=None) -> None:
        for proc in procs:
            if proc.poll() is None:
                proc.terminate()

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    try:
        while all(proc.poll() is None for proc in procs):
            time.sleep(0.5)
    finally:
        shutdown()
        for proc in procs:
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
