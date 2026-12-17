import errno
import hashlib
import logging
import os
import re
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event, Lock

from . import capacity
from .exporter import EXT, export_check, write_file
from .records import Record, persist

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
        self.mode = "local"
        self.files.mkdir(parents=True, exist_ok=True)

    def restore(self, now):
        for path in self.files.iterdir():
            if not re.fullmatch(r"[a-f0-9]{32}", path.stem):
                continue
            if (
                path.is_file()
                and path.suffix in (".part", ".tmp")
                and path.stem not in self.items
            ):
                path.unlink(missing_ok=True)
        for path in self.files.glob("*.json"):
            if (
                not path.is_file()
                or not re.fullmatch(r"[a-f0-9]{32}", path.stem)
                or path.stem in self.items
            ):
                continue
            ready = path.with_suffix(".ready")
            try:
                if path.is_symlink() or ready.is_symlink():
                    raise ValueError("Unexpected link")
                record = Record.model_validate_json(path.read_bytes())
                if record.id != path.stem or record.mode != self.mode:
                    raise ValueError("Mismatched job context")
            except (ValueError, OSError):
                logging.warning(
                    "Ignoring invalid or incompatible job record %s", path.stem
                )
                if now - path.lstat().st_mtime > TTL:
                    path.unlink(missing_ok=True)
                continue
            j = dict(record.model_dump(), event=Event(), path=ready)
            if j["end"] is None or (
                j["status"] == "Completed"
                and (not ready.is_file() or ready.stat().st_size != j["size"])
            ):
                j.update(
                    status="Failed",
                    error="Export interrupted or file incomplete",
                    end=now,
                )
                ready.unlink(missing_ok=True)
                try:
                    persist(j)
                except OSError:
                    logging.exception("Unable to persist recovered status")
            self.items[j["id"]] = j

    def cleanup(self, startup=False):
        with self.lock:
            now = time.time()
            if startup:
                self.restore(now)
            for key, j in list(self.items.items()):
                if j["end"] is not None and now - j["end"] > TTL:
                    self.remove(key)
            for p in self.files.glob("*.ready"):
                if (
                    re.fullmatch(r"[a-f0-9]{32}", p.stem)
                    and p.is_file()
                    and p.stem not in self.items
                    and now - p.lstat().st_mtime > TTL
                ):
                    p.unlink(missing_ok=True)

    def remove(self, key):
        path = self.items[key]["path"]
        path.unlink(missing_ok=True)
        path.with_suffix(".json").unlink(missing_ok=True)
        del self.items[key]

    def start(self, ds, request_id=None, *, owner="local", selected_user=None):
        export_check(ds)
        fingerprint = (
            hashlib.sha256(
                ds.model_dump_json(
                    exclude={"text_engine"} if ds.text_engine == "classic-v1" else None
                ).encode()
            ).hexdigest()
            if request_id
            else None
        )
        reserved = capacity.estimate(ds)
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
            capacity.check(self.files, self.items.values(), reserved)
            key = uuid.uuid4().hex
            job = dict(
                id=key,
                reserved=reserved,
                version=1,
                mode=self.mode,
                size=0,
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
            try:
                persist(job)
            except OSError as exc:
                if exc.errno == errno.ENOSPC:
                    raise capacity.CapacityError() from exc
                raise
            self.items[key] = job
            try:
                self.pool.submit(self.run, job, ds)
            except Exception:
                self.remove(key)
                raise
        return key

    def run(self, j, ds):
        part = j["path"].with_suffix(".part")

        def progress(count):
            with self.lock:
                j["completed"] = count

        try:
            with self.lock:
                j["status"] = "Running"
                persist(j)
            write_file(ds, part, progress, j["event"].is_set)
            with self.lock:
                if j["event"].is_set():
                    raise InterruptedError()
                size = part.stat().st_size
                part.replace(j["path"])
                completed = dict(j, status="Completed", end=time.time(), size=size)
                persist(completed)
                j.update(completed)
        except Exception as exc:
            with self.lock:
                j.update(
                    status="Cancelled"
                    if isinstance(exc, InterruptedError)
                    else "Failed",
                    error=capacity.CODE
                    if getattr(exc, "errno", None) == errno.ENOSPC
                    else str(exc),
                    end=time.time(),
                )

                try:
                    part.unlink(missing_ok=True)
                    j["path"].unlink(missing_ok=True)
                    persist(j)
                except OSError:
                    logging.exception("Failed to finalize interrupted export")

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
            self.remove(key)


jobs = Jobs()
