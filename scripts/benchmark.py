"""Run each size in a fresh process so peak RSS is comparable."""

import argparse
import hashlib
import json
import os
import resource
import statistics
import subprocess
import sys
import time
import uuid
from datetime import date
from importlib.metadata import version
from pathlib import Path
from threading import Event, Thread

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app import exporter, operations
from backend.app.schema import Dataset

TEMPLATES = ["Employee", "Customer", "Process Measurement"]


RULES = {
    "Name": ("Name", "Faker Provider"),
    "Pattern": ("String", "Pattern"),
    "String": ("String", "Random"),
}


def measure(rows, cols, fmt, template, keep, rule, text_engine):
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
    if template:
        spec = operations.template(template)
        spec["export"]["format"] = fmt
        ds = Dataset.model_validate(dict(spec, rows=rows, seed=42))
        cols = len(ds.columns)
    if rule:
        kind, generator = RULES[rule]
        ds = Dataset(
            name=rule,
            rows=rows,
            columns=[dict(name="field", type=kind, rule=generator)],
            export={"format": fmt},
        )
        cols = 1
    if text_engine:
        ds.text_engine = text_engine
    path = folder / f"{uuid.uuid4().hex}.{exporter.EXT[fmt]}"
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
    exporter.pages = original
    expected = operations.preview(ds, min(3, rows))["rows"]
    boundary = [
        dict(zip(data, row))
        for data, _ in original(ds, 1025)
        for row in zip(*data.values())
    ]
    assert expected == boundary[: len(expected)]
    names = [c.name for c in ds.columns]
    if fmt == "Parquet":
        with pq.ParquetFile(path) as reader:
            assert reader.schema_arrow.names == names
            count = 0
            for batch in reader.iter_batches(batch_size=8192):
                if not count:
                    for actual, ref in zip(
                        batch.slice(0, len(boundary)).to_pylist(), boundary
                    ):
                        assert {
                            k: v.isoformat() if isinstance(v, date) else v
                            for k, v in actual.items()
                        } == ref
                count += batch.num_rows
    else:
        with path.open(encoding=ds.export.encoding, newline="") as f:
            reader = csv.reader(f, delimiter=ds.export.delimiter)
            assert next(reader) == names
            count = 0
            for row in reader:
                assert len(row) == cols
                if count < len(boundary):
                    assert row == [
                        str(exporter.safe_cell(v if v is not None else ds.export.null))
                        for v in boundary[count].values()
                    ]
                count += 1
    assert count == rows
    ready, cancelled, observed = Event(), Event(), Event()
    part = path.with_suffix(".part")

    def work():
        try:
            exporter.write_file(ds, part, lambda n: ready.set(), cancelled.is_set)
        except InterruptedError:
            observed.set()
        finally:
            part.unlink(missing_ok=True)

    worker = Thread(target=work)
    worker.start()
    ready.wait(30)
    start = time.perf_counter()
    cancelled.set()
    worker.join()
    latency = (time.perf_counter() - start) * 1000
    result = dict(
        run=path.stem,
        template=template or rule or "Numeric",
        text_engine=ds.text_engine,
        locale=ds.locale,
        seed=ds.seed,
        rules=[c.rule for c in ds.columns],
        python=sys.version.split()[0],
        versions={k: version(k) for k in ("faker", "numpy", "pyarrow", "polars")},
        schema_sha256=hashlib.sha256(ds.model_dump_json().encode()).hexdigest(),
        commit=subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
        ).strip(),
        cpus=os.cpu_count(),
        cpu_limit=Path("/sys/fs/cgroup/cpu.max").read_text().strip()
        if Path("/sys/fs/cgroup/cpu.max").exists()
        else None,
        rows=rows,
        columns=cols,
        format=fmt,
        total_s=round(elapsed, 3),
        generation_s=round(generation, 3),
        writer_s=round(elapsed - generation, 3),
        rows_s=round(rows / elapsed),
        peak_rss_mib=round(peak, 1),
        bytes=path.stat().st_size,
        cancel_ms=round(latency, 2) if observed.is_set() else None,
    )
    if not keep:
        path.unlink()
    path.with_suffix(".json").write_text(json.dumps(result, indent=2))
    print(json.dumps(result), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--rows", type=int)
    parser.add_argument("--columns", type=int, default=20)
    parser.add_argument("--format", choices=["CSV", "Parquet"])
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--template", choices=TEMPLATES)
    mode.add_argument("--rule", choices=RULES)
    parser.add_argument("--text-engine", choices=["classic-v1", "vector-v2"])
    parser.add_argument("--repeat", type=int)
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--worker", action="store_true", help=argparse.SUPPRESS)
    a = parser.parse_args()
    if a.worker:
        measure(a.rows, a.columns, a.format, a.template, a.keep, a.rule, a.text_engine)
        sys.exit()
    if a.repeat is not None and a.repeat < 1:
        parser.error("repeat must be positive")
    cases = [(10000, 10, None), (100000, 20, None)]
    if a.all:
        cases += [(1000000, 20, None), (10000000, 20, None)]
        cases += [(100000, 20, t) for t in TEMPLATES]
    if a.template or a.rows or a.rule:
        cases = [(a.rows or 100000, a.columns, a.template)]
    for rows, cols, template in cases:
        formats = (
            [a.format]
            if a.format
            else (["CSV", "Parquet"] if template else ["Parquet"])
        )
        for fmt in formats:
            cmd = [
                sys.executable,
                __file__,
                "--worker",
                "--rows",
                str(rows),
                "--columns",
                str(cols),
                "--format",
                fmt,
            ]
            if template:
                cmd.extend(["--template", template])
            if a.rule:
                cmd.extend(["--rule", a.rule])
            if a.text_engine:
                cmd.extend(["--text-engine", a.text_engine])
            if a.keep:
                cmd.append("--keep")
            repeat = a.repeat or (3 if template else 1)
            if repeat > 1:
                subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
            rates = []
            for _ in range(repeat):
                result = subprocess.check_output(cmd, text=True)
                print(result.strip(), flush=True)
                rates.append(json.loads(result)["rows_s"])
            print(
                json.dumps(
                    dict(
                        template=template or a.rule or "Numeric",
                        rows=rows,
                        format=fmt,
                        median=statistics.median(rates),
                        low=min(rates),
                        high=max(rates),
                    )
                ),
                flush=True,
            )
