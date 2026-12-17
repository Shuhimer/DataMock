"""Fixed logical pages decouple RNG consumption from output batch size."""

import hashlib
import math
import uuid
from datetime import date, datetime, timedelta, time
from functools import lru_cache
import numpy as np
import polars as pl
from faker import Faker
from .text_engine import vector_text, DEPARTMENTS
from .catalog import NUMERIC, PROVIDERS
from .expressions import Expression
from .schema import integer_range, ordered

PAGE = 1024


def stable(name):
    return int.from_bytes(
        hashlib.blake2s(name.encode(), digest_size=8).digest(), "little"
    )


def permutation(index, size, seed):
    stride = (seed % size) or 1
    while math.gcd(stride, size) != 1:
        stride += 1
    return (index * stride + (seed >> 16) % size) % size


def cast(v, t, precision):
    if v is None:
        return None
    if t == "Integer":
        return int(round(float(v)))
    if t in ("Float", "Decimal"):
        value = round(float(v), precision)
        if not math.isfinite(value):
            raise ValueError("Non-finite number")
        return value
    if t == "Boolean":
        if str(v).lower() in ("true", "1"):
            return True
        if str(v).lower() in ("false", "0"):
            return False
        raise ValueError("Expected true or false")
    if t == "Date":
        return date.fromisoformat(str(v)).isoformat()
    if t == "Datetime":
        return datetime.fromisoformat(str(v)).isoformat()
    if t == "Time":
        return time.fromisoformat(str(v)).isoformat()
    if t == "UUID":
        return str(uuid.UUID(str(v)))
    return str(v)


def values(c, rng, fake, start, n, prior, expr, seed):
    p, t, r = c.params, c.type, c.rule
    ids = range(start, start + n)
    if r == "Constant":
        return [p["value"]] * n
    if r == "Sequence":
        return np.arange(start, start + n) * p["step"] + p["start"]
    if r == "Prefix / Suffix":
        return [
            p["prefix"] + str(i + 1).zfill(int(p["width"])) + p["suffix"] for i in ids
        ]
    if r == "UUID":
        return [
            str(
                uuid.UUID(
                    bytes=hashlib.blake2b(
                        f"{seed}/{i}".encode(), digest_size=16
                    ).digest(),
                    version=4,
                )
            )
            for i in ids
        ]
    if r == "Formula":
        deps = sorted(expr.dependencies)
        return (
            [expr.fn(dict(zip(deps, row))) for row in zip(*(prior[d] for d in deps))]
            if deps
            else [expr.fn({})] * n
        )
    if r == "Reference Column":
        return prior[p["column"]]
    if r in ("Enumeration", "Weighted Enumeration"):
        if c.unique:
            options = list(dict.fromkeys(p["values"]))
            return [options[permutation(i, len(options), seed)] for i in ids]
        w = np.array(p["weights"]) if "weights" in p else None
        return rng.choice(p["values"], size=n, p=w / w.sum() if w is not None else None)
    if r in ("Date Range", "Datetime Range"):
        dt = t == "Datetime"
        parse = datetime.fromisoformat if dt else date.fromisoformat
        a, b = parse(p["start"]), parse(p["end"])
        maximum = int((b - a).total_seconds()) if dt else (b - a).days
        return [
            (a + timedelta(**{"seconds" if dt else "days": int(i)})).isoformat()
            for i in rng.integers(0, maximum + 1, n)
        ]
    if r == "Pattern":
        return [fake.bothify(p["pattern"]) for _ in ids]
    if r == "Faker Provider":
        methods = {
            "Email": lambda: fake.user_name() + "@example.com",
            "URL": lambda: "https://example.com/" + fake.slug(),
            "Product Name": lambda: fake.word() + " " + fake.word(),
            "Department": lambda: fake.random_element(DEPARTMENTS[fake.locales[0]]),
        }
        provider = methods[t] if t in methods else getattr(fake, PROVIDERS[t])
        return [provider() for _ in ids]
    if r == "Random":
        lo, hi = integer_range(c)
        if t == "Boolean":
            return rng.integers(0, 2, n)
        if t == "Time":
            return [
                str(timedelta(seconds=int(v))).zfill(8)
                for v in rng.integers(0, 86400, n)
            ]
        if t == "String":
            return [fake.lexify("?" * c.length) for _ in ids]
        if t == "Integer":
            if c.unique:
                return [lo + permutation(i, hi - lo + 1, seed) for i in ids]
            return rng.integers(lo, hi + 1, n)
        return rng.uniform(
            c.minimum if c.minimum is not None else 0,
            c.maximum if c.maximum is not None else 100,
            n,
        )
    methods = {
        "Uniform": "uniform",
        "Normal": "normal",
        "Lognormal": "lognormal",
        "Exponential": "exponential",
        "Poisson": "poisson",
        "Binomial": "binomial",
        "Beta": "beta",
        "Gamma": "gamma",
        "Weibull": "weibull",
        "Triangular": "triangular",
    }
    if r == "Bernoulli":
        return rng.binomial(1, p["p"], n)
    return getattr(rng, methods[r])(*p.values(), size=n)


def pages(ds, limit=None):
    cols = ordered(ds.columns)
    expressions = {
        c.name: Expression(c.params["expression"]) for c in cols if c.rule == "Formula"
    }
    fake = (
        Faker(ds.locale)
        if any(
            c.rule in ("Faker Provider", "Pattern")
            or (c.type == "String" and c.rule == "Random")
            for c in cols
        )
        else None
    )
    remaining = min(ds.rows, limit or ds.rows)
    count = math.ceil(ds.rows / PAGE)
    source_rows = ds.rows - math.floor(ds.rows * ds.duplicate_ratio)

    @lru_cache(maxsize=2)
    def source_page(page):
        start = page * PAGE
        n = min(PAGE, source_rows - start)
        data, flags = {}, {}
        for c in cols:
            seed = stable(c.name) ^ ds.seed
            rng = np.random.default_rng([seed, page])
            if fake:
                fake.seed_instance(seed ^ stable(str(page)))
            try:
                raw = (
                    vector_text(c, ds.locale, rng, n)
                    if ds.text_engine == "vector-v2"
                    else None
                )
                if raw is None:
                    raw = values(
                        c, rng, fake, start, n, data, expressions.get(c.name), seed
                    )
                if c.type in NUMERIC and not any(v is None for v in raw):
                    nums = np.asarray(raw, dtype=float)
                    if c.minimum is not None or c.maximum is not None:
                        nums = np.clip(nums, c.minimum, c.maximum)
                    out = (
                        rng.random(n) < c.outlier_ratio
                        if c.outlier_ratio
                        else np.zeros(n, dtype=bool)
                    )
                    if out.any():
                        nums[out] += np.maximum(10, np.abs(nums[out]) * 5)
                    if not np.isfinite(nums).all():
                        raise ValueError("Non-finite numeric result")
                    if c.type == "Integer" and (np.abs(nums) >= 2**53).any():
                        raise ValueError("Integer exceeds exact numeric range")
                    arr = (
                        np.rint(nums).astype("int64").tolist()
                        if c.type == "Integer"
                        else np.round(nums, c.precision).tolist()
                    )
                else:
                    arr = [cast(v, c.type, c.precision) for v in raw]
                    out = np.zeros(n, dtype=bool)
                    if c.type in NUMERIC:
                        for i, v in enumerate(arr):
                            if v is None:
                                continue
                            if c.minimum is not None:
                                v = max(c.minimum, v)
                            if c.maximum is not None:
                                v = min(c.maximum, v)
                            if c.outlier_ratio and rng.random() < c.outlier_ratio:
                                v += max(10, abs(v) * 5)
                                out[i] = True
                            arr[i] = cast(v, c.type, c.precision)
                if c.null_ratio:
                    for i in np.flatnonzero(rng.random(n) < c.null_ratio):
                        arr[i] = None
                        out[i] = False
                data[c.name], flags[c.name] = arr, out
            except (ValueError, TypeError, ArithmeticError) as exc:
                raise ValueError(f"{c.name}: {exc}") from exc
        return data, flags

    names = [c.name for c in ds.columns]
    for sequence in range(count):
        page = (
            permutation(sequence, count, ds.seed + stable("shuffle"))
            if ds.shuffle
            else sequence
        )
        start = page * PAGE
        n = min(PAGE, ds.rows - start)
        indices = np.arange(start, start + n)
        if ds.shuffle:
            np.random.default_rng([ds.seed, page, 987]).shuffle(indices)
        indices = indices[:remaining]
        source_indices = indices * source_rows // ds.rows
        first = int(source_indices.min()) // PAGE
        last = int(source_indices.max()) // PAGE
        data, flags = source_page(first)
        if first != last:
            other, more_flags = source_page(last)
            data = {k: data[k] + other[k] for k in names}
            flags = {k: np.concatenate((flags[k], more_flags[k])) for k in names}
        offsets = source_indices - first * PAGE
        yield (
            {k: [data[k][i] for i in offsets] for k in names},
            {k: flags[k][offsets].tolist() for k in names},
        )
        remaining -= len(indices)
        if remaining == 0:
            break


def sample(ds, limit):
    rows, marks = [], []
    for data, flags in pages(ds, limit):
        rows.extend(dict(zip(data, row)) for row in zip(*data.values()))
        marks.extend(
            [k for k, v in flags.items() if v[i]]
            for i in range(len(next(iter(data.values()))))
        )
    frame = pl.DataFrame(rows, infer_schema_length=None)
    stats = {}
    for c in ds.columns:
        s = frame[c.name].drop_nulls()
        item = {
            "count": len(s),
            "null_count": len(rows) - len(s),
            "unique": s.n_unique(),
        }
        if c.type in NUMERIC and len(s):
            item.update(
                mean=s.mean(),
                sd=s.std(ddof=0),
                min=s.min(),
                max=s.max(),
                median=s.median(),
                q1=s.quantile(0.25),
                q3=s.quantile(0.75),
            )
        else:
            from collections import Counter

            item["frequency"] = dict(Counter(map(str, s.to_list())).most_common())
        stats[c.name] = item
    return {"rows": rows, "outliers": marks, "statistics": stats, "scope": "sample"}
