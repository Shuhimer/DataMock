import hashlib
import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event, Lock
from .exporter import write_file, EXT, export_check

ROOT = Path(__file__).resolve().parents[2]
FILES = Path(os.getenv("DATAMOCK_ARTIFACTS", ROOT / ".artifacts")) / "jobs"
MAX_JOBS = int(os.getenv("DATAMOCK_CONCURRENCY", "2"))
TTL = int(os.getenv("DATAMOCK_TTL", "3600"))


class Jobs:
    def __init__(self, files=FILES):
        self.files = files
        self.pool = ThreadPoolExecutor(max_workers=MAX_JOBS)
        self.lock = Lock()
        self.items = {}
        self.files.mkdir(parents=True, exist_ok=True)

    def cleanup(self, startup=False):
        with self.lock:
            now = time.time()
            for key, j in list(self.items.items()):
                if j["end"] and now - j["end"] > TTL:
                    j["path"].unlink(missing_ok=True)
                    del self.items[key]
            if startup:
                for p in self.files.iterdir():
                    if p.is_file() and (
                        p.suffix == ".part" or now - p.stat().st_mtime > TTL
                    ):
                        p.unlink(missing_ok=True)
            known = {j["path"] for j in self.items.values()}
            for p in self.files.glob("*.ready"):
                if p not in known and now - p.stat().st_mtime > TTL:
                    p.unlink(missing_ok=True)

    def start(self, ds, request_id=None, *, owner="local", selected_user=None):
        export_check(ds)
        fingerprint = (
            hashlib.sha256(ds.model_dump_json().encode()).hexdigest()
            if request_id
            else None
        )
        with self.lock:
            if request_id:
                for job in self.items.values():
                    if job["request_id"] == request_id:
                        if job["fingerprint"] != fingerprint:
                            raise ValueError(
                                "Request ID already used with another schema"
                            )
                        return job["id"]
            if (
                sum(j["status"] in ("Pending", "Running") for j in self.items.values())
                >= MAX_JOBS
            ):
                raise RuntimeError("Generation slots are busy")
            key = uuid.uuid4().hex
            job = dict(
                id=key,
                request_id=request_id,
                owner=owner,
                selected_user=selected_user,
                fingerprint=fingerprint,
                status="Pending",
                completed=0,
                total=ds.rows,
                start=time.time(),
                end=None,
                error=None,
                event=Event(),
                path=self.files / (key + ".ready"),
                filename=ds.export.filename + "." + EXT[ds.export.format],
            )
            self.items[key] = job
        self.pool.submit(self.run, job, ds)
        return key

    def run(self, j, ds):
        part = j["path"].with_suffix(".part")
        with self.lock:
            j["status"] = "Running"

        def progress(count):
            with self.lock:
                j["completed"] = count

        try:
            write_file(ds, part, progress, j["event"].is_set)
            with self.lock:
                if j["event"].is_set():
                    raise InterruptedError()
                part.replace(j["path"])
                j.update(status="Completed", end=time.time())
        except Exception as exc:
            part.unlink(missing_ok=True)
            with self.lock:
                j.update(
                    status="Cancelled"
                    if isinstance(exc, InterruptedError)
                    else "Failed",
                    error=str(exc),
                    end=time.time(),
                )

    def is_integration_job(self, key):
        with self.lock:
            return bool(self.items[key]["request_id"])

    def access(self, key):
        with self.lock:
            job = self.items[key]
            return bool(job["request_id"]), job["owner"]

    def state(self, key):
        with self.lock:
            j = self.items[key]
            elapsed = max((j["end"] or time.time()) - j["start"], 0.000001)
            return {
                **{
                    k: j[k]
                    for k in ("id", "status", "completed", "total", "error", "filename")
                },
                **({"selected_user": j["selected_user"]} if j["selected_user"] else {}),
                "elapsed": elapsed,
                "rate": j["completed"] / elapsed,
            }

    def cancel(self, key):
        with self.lock:
            self.items[key]["event"].set()

    def open_result(self, key):
        with self.lock:
            job = self.items[key]
            if job["status"] != "Completed":
                raise ValueError("File is not ready")
            return job["filename"], job["path"].open("rb")

    def delete(self, key):
        with self.lock:
            j = self.items[key]
            if not j["end"]:
                raise ValueError("Cancel the running job first")
            j["path"].unlink(missing_ok=True)
            del self.items[key]


jobs = Jobs()
