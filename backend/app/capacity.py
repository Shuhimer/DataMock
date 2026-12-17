"""Advisory byte estimates. Keep admission independent of the export RNG."""

import json
import logging
import shutil
from functools import lru_cache

from faker import Faker

from .catalog import PROVIDERS


@lru_cache(maxsize=64)
def provider_width(locale, kind):
    # Admission sampling must never touch a generation stream.
    fake = Faker(locale)
    fake.seed_instance(42)
    method = getattr(fake, PROVIDERS[kind])
    return max(len(method().encode()) for _ in range(16))


MARGIN = 16 * 1024**2
CODE = "INSUFFICIENT_DISK_SPACE"


class CapacityError(RuntimeError):
    def __init__(self):
        super().__init__(CODE)


def free_bytes(folder):
    try:
        return shutil.disk_usage(folder).free
    except OSError:
        logging.warning("Cannot determine export volume capacity")
        return None


def estimate(ds):
    o = ds.export
    fmt = o.format
    header = 0
    row = 2
    for c in ds.columns:
        p = c.params
        width = {
            "Integer": 12,
            "Float": 16,
            "Decimal": 20,
            "Boolean": 5,
            "UUID": 36,
            "Date": 10,
            "Time": 8,
            "Datetime": 19,
            "Paragraph": 500,
            "Sentence": 150,
            "Address": 128,
            "String": c.length if c.rule == "Random" else 48,
        }.get(c.type, 48)
        if c.rule == "Faker Provider" and c.type in (
            "Name",
            "City",
            "Company",
            "Address",
            "Job Title",
            "Paragraph",
            "Sentence",
        ):
            width = max(width, provider_width(ds.locale, c.type))
        if c.rule == "Constant":
            width = len(json.dumps(p["value"], ensure_ascii=False).encode())
        elif "values" in p:
            width = max(
                len(json.dumps(v, ensure_ascii=False).encode()) for v in p["values"]
            )
        elif c.rule == "Prefix / Suffix":
            width = len((p["prefix"] + p["suffix"]).encode()) + max(
                p["width"], len(str(ds.rows))
            )
        elif c.rule == "Pattern":
            width = len(p["pattern"].encode())
        if c.type in ("Date", "Datetime") and fmt != "Parquet":
            pattern = o.date_format if c.type == "Date" else o.datetime_format
            width = max(width, len(pattern.encode()))
        if fmt == "Parquet":
            row += {
                "Integer": 8,
                "Float": 8,
                "Decimal": 16,
                "Boolean": 1,
                "Date": 4,
                "Datetime": 8,
                "Time": 8,
            }.get(c.type, width + 4)
        elif fmt.startswith("JSON"):
            row += width + len(c.name) + 8
        else:
            if c.null_ratio:
                width = max(width, len(o.null.encode()))
            if o.header:
                header += len(c.name) + 2
            if fmt == "Excel XLSX":
                row += 2 * (width + 64)
            else:
                row += width + len(o.delimiter.encode()) + 2
    return 65536 + header + int(row * ds.rows * 1.2)


def check(folder, jobs, needed):
    free = free_bytes(folder)
    if free is None:
        return
    for job in jobs:
        if job["end"] is None:
            try:
                written = job["path"].with_suffix(".part").stat().st_size
            except FileNotFoundError:
                written = 0
            free -= max(0, job["reserved"] - written)
    if free < needed + MARGIN:
        raise CapacityError()
