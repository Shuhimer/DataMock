"""Run each size in a fresh process so peak RSS is comparable."""

import argparse
import json
import resource
import subprocess
import sys
import time
from pathlib import Path
from threading import Event, Thread

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app import exporter
from backend.app.schema import Dataset


def measure(rows, cols, fmt):
    import csv
    import pyarrow.parquet as pq

    folder = ROOT / ".artifacts" / "benchmark"
    folder.mkdir(parents=True, exist_ok=True)
    ds = Dataset(
        name="benchmark",
        rows=rows,
        columns=[
            dict(name=f"field_{i}", type="Float", rule="Normal") for i in range(cols)
        ],
        export={"format": fmt},
    )
    path = folder / f"{rows}x{cols}.{exporter.EXT[fmt]}"
    original = exporter.pages
    generation = 0.0

    def timed(ds):
        nonlocal generation
        iterator = iter(original(ds))
        while True:
            start = time.perf_counter()
            try:
                data = next(iterator)
            except StopIteration:
                return
            generation += time.perf_counter() - start
            yield data

    exporter.pages = timed
    start = time.perf_counter()
    exporter.write_file(ds, path)
    elapsed = time.perf_counter() - start
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
    if fmt == "Parquet":
        meta = pq.ParquetFile(path).metadata
        assert (meta.num_rows, meta.num_columns) == (rows, cols)
        assert all(
            b.num_columns == cols
            for b in pq.ParquetFile(path).iter_batches(batch_size=8192)
        )
    else:
        with path.open() as f:
            reader = csv.reader(f)
            assert len(next(reader)) == cols
            assert sum(1 for row in reader if len(row) == cols) == rows
    ready, cancelled = Event(), Event()
    part = folder / "cancel.part"

    def work():
        try:
            exporter.write_file(ds, part, lambda n: ready.set(), cancelled.is_set)
        except InterruptedError:
            pass
        finally:
            part.unlink(missing_ok=True)

    worker = Thread(target=work)
    worker.start()
    ready.wait(30)
    start = time.perf_counter()
    cancelled.set()
    worker.join()
    result = dict(
        rows=rows,
        columns=cols,
        format=fmt,
        total_s=round(elapsed, 3),
        generation_s=round(generation, 3),
        writer_s=round(elapsed - generation, 3),
        rows_s=round(rows / elapsed),
        peak_rss_mib=round(peak, 1),
        bytes=path.stat().st_size,
        cancel_ms=round((time.perf_counter() - start) * 1000, 2),
    )
    (folder / f"{rows}x{cols}-{fmt}.json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--rows", type=int)
    parser.add_argument("--columns", type=int, default=20)
    parser.add_argument("--format", choices=["CSV", "Parquet"], default="Parquet")
    a = parser.parse_args()
    if a.rows:
        measure(a.rows, a.columns, a.format)
    else:
        for n, c in [(10000, 10), (100000, 20)] + (
            [(1000000, 20), (10000000, 20)] if a.all else []
        ):
            subprocess.run(
                [
                    sys.executable,
                    __file__,
                    "--rows",
                    str(n),
                    "--columns",
                    str(c),
                    "--format",
                    a.format,
                ],
                check=True,
            )
