import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PY = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
FRONT = ROOT / "frontend"
ART = ROOT / ".artifacts"
npm = shutil.which("npm") or "npm"


def run(*args, cwd=ROOT, env=None):
    print("+", " ".join(map(str, args)), flush=True)
    subprocess.run(list(map(str, args)), cwd=cwd, env=env, check=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "action",
        choices=["bootstrap", "doctor", "serve", "check", "smoke", "benchmark"],
    )
    parser.add_argument("target", nargs="?", choices=["backend", "frontend", "full"])
    parser.add_argument("--all", action="store_true")
    a = parser.parse_args()
    ART.mkdir(exist_ok=True)
    if a.action == "bootstrap":
        run(sys.executable, "-m", "venv", ROOT / ".venv")
        run(PY, "-m", "pip", "install", "-r", ROOT / "backend/requirements.lock")
        run(npm, "ci", cwd=FRONT)
        run(npm, "run", "build", cwd=FRONT)
        if not shutil.which("chromium") and not os.getenv("CHROMIUM_PATH"):
            run(npm, "exec", "--", "playwright", "install", "chromium", cwd=FRONT)
    elif a.action == "doctor":
        print(
            "Python",
            sys.version,
            "\nNode",
            shutil.which("node"),
            "\nDocker",
            shutil.which("docker"),
            "\nChromium",
            os.getenv("CHROMIUM_PATH")
            or shutil.which("chromium")
            or "Playwright-managed",
        )
        run(
            PY,
            "-c",
            "import fastapi,numpy,scipy,polars,pyarrow,faker,openpyxl,xlsxwriter;print('Backend dependencies OK')",
        )
        run(npm, "ls", "--depth=0", cwd=FRONT)
    elif a.action == "serve":
        if not (FRONT / "dist/index.html").exists():
            run(npm, "run", "build", cwd=FRONT)
        run(
            PY,
            "-m",
            "uvicorn",
            "backend.app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            os.getenv("DATAMOCK_PORT", "8000"),
        )
    elif a.action == "check":
        if not a.target:
            parser.error("check requires backend, frontend or full")
        if a.target in ("backend", "full"):
            run(PY, "-m", "pytest", "backend/tests", "-q")
        if a.target in ("frontend", "full"):
            run(npm, "run", "build", cwd=FRONT)
            env = os.environ.copy()
            if shutil.which("chromium"):
                env.setdefault("CHROMIUM_PATH", shutil.which("chromium"))
            run(npm, "test", cwd=FRONT, env=env)
    elif a.action == "smoke":
        run(PY, ROOT / "scripts/smoke.py")
    else:
        run(PY, ROOT / "scripts/benchmark.py", *(["--all"] if a.all else []))


if __name__ == "__main__":
    main()
