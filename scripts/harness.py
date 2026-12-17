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


def find_chromium():
    """Return a usable Chromium executable, or None to let Playwright manage it."""
    if os.getenv("CHROMIUM_PATH"):
        return os.environ["CHROMIUM_PATH"]
    for name in ("chromium", "chromium-browser"):
        if shutil.which(name):
            return shutil.which(name)
    # A preinstalled Playwright browser cache (e.g. a CI image) may hold a
    # different revision than the pinned Playwright expects; use the newest one.
    base = os.getenv("PLAYWRIGHT_BROWSERS_PATH")
    if base and base != "0":
        found = []
        for pattern in (
            "chromium-*/chrome-linux*/chrome",
            "chromium-*/chrome-win*/chrome.exe",
        ):
            for exe in Path(base).glob(pattern):
                rev = exe.relative_to(base).parts[0].split("-")[-1]
                if rev.isdigit() and os.access(exe, os.X_OK):
                    found.append((int(rev), str(exe)))
        if found:
            return max(found)[1]
    return None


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
    if sys.argv[1:2] == ["benchmark"]:
        run(PY, ROOT / "scripts/benchmark.py", *sys.argv[2:])
        return
    a = parser.parse_args()
    ART.mkdir(exist_ok=True)
    if a.action == "bootstrap":
        run(sys.executable, "-m", "venv", ROOT / ".venv")
        run(PY, "-m", "pip", "install", "-r", ROOT / "backend/requirements.lock")
        run(npm, "ci", cwd=FRONT)
        run(npm, "run", "build", cwd=FRONT)
        if not find_chromium():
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
            find_chromium() or "Playwright-managed",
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
            chromium = find_chromium()
            if chromium:
                env["CHROMIUM_PATH"] = chromium
            run(npm, "test", cwd=FRONT, env=env)
    elif a.action == "smoke":
        run(PY, ROOT / "scripts/smoke.py")


if __name__ == "__main__":
    main()
