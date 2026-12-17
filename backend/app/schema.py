import math
import os
from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
from .catalog import BASE, PROVIDERS, RULES, NUMERIC, rules_for
from .expressions import Expression


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Column(Model):
    name: str = Field(pattern=r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")
    type: str
    rule: str
    params: dict = Field(default_factory=dict)
    dependencies: list[str] = Field(default_factory=list)
    null_ratio: float = Field(0, ge=0, le=1)
    outlier_ratio: float = Field(0, ge=0, le=1)
    unique: bool = False
    minimum: float | None = None
    maximum: float | None = None
    precision: int = Field(2, ge=0, le=12)
    length: int = Field(12, ge=1, le=1024)

    @model_validator(mode="after")
    def check(self):
        def require(condition, message):
            if not condition:
                raise ValueError(f"{self.name}: {message}")

        require(self.type in BASE + list(PROVIDERS), "Unknown data type")
        require(self.rule in rules_for(self.type), "Incompatible generator")
        defaults = RULES[self.rule]
        require(not self.params.keys() - defaults.keys(), "Unknown generator parameter")
        p = {**defaults, **self.params}
        for k, default in defaults.items():
            v = p[k]
            if k == "value":
                require(type(v) in (str, int, float, bool), "Constant must be scalar")
            elif isinstance(default, (int, float)):
                require(
                    type(v) in (float, int) and math.isfinite(v), f"{k} must be finite"
                )
                if isinstance(default, int):
                    require(int(v) == v, f"{k} must be an integer")
            else:
                require(isinstance(v, type(default)), f"Invalid {k}")
        for k in ("sd", "scale", "shape", "alpha", "beta"):
            if k in p:
                require(p[k] > 0, f"{k} must be positive")
        if "rate" in p:
            require(0 <= p["rate"] <= 1e12, "rate outside 0..1e12")
        if "p" in p:
            require(0 <= p["p"] <= 1, "p outside 0..1")
        if "n" in p:
            require(0 <= p["n"] <= 2**31 - 1, "n outside supported range")
        if "width" in p:
            require(0 <= p["width"] <= 64, "width outside 0..64")
        if "high" in p:
            require(p["low"] < p["high"], "low must be below high")
        if "mode" in p:
            require(
                p["left"] <= p["mode"] <= p["right"] and p["left"] < p["right"],
                "Require left ≤ mode ≤ right and left < right",
            )
        if "values" in p:
            require(
                0 < len(p["values"]) <= 10000
                and all(isinstance(v, str) for v in p["values"]),
                "values must be a nonempty string list",
            )
        if "weights" in p:
            w = p["weights"]
            require(
                len(w) == len(p["values"])
                and all(
                    type(v) in (int, float) and math.isfinite(v) and v >= 0 for v in w
                )
                and 0 < sum(w) < math.inf,
                "weights must match values and have a positive finite sum",
            )
        if self.rule.endswith(" Range"):
            parser = (
                date.fromisoformat if self.type == "Date" else datetime.fromisoformat
            )
            a, b = parser(p["start"]), parser(p["end"])
            if self.type == "Datetime":
                require(
                    a.tzinfo is None and b.tzinfo is None,
                    "use local timestamps without a timezone",
                )
            require(a <= b, "start exceeds end")
        require(
            self.minimum is None
            or self.maximum is None
            or self.minimum <= self.maximum,
            "minimum exceeds maximum",
        )
        require(
            not self.outlier_ratio or self.type in NUMERIC,
            "outliers require numeric type",
        )
        if self.unique:
            require(
                not self.null_ratio and not self.outlier_ratio,
                "unique conflicts with null/outlier ratios",
            )
        if self.rule == "Random" and self.type in NUMERIC:
            low = self.minimum if self.minimum is not None else 0
            high = self.maximum if self.maximum is not None else 100
            require(low <= high, "random minimum exceeds maximum")
            if self.type == "Integer":
                require(math.ceil(low) <= math.floor(high), "empty integer interval")
        if self.type == "Integer":
            require(
                all(v is None or v.is_integer() for v in (self.minimum, self.maximum)),
                "integer bounds must be integral",
            )
        if self.rule == "Sequence":
            require(
                max(abs(p["start"]), abs(p["step"])) < 2**53,
                "sequence exceeds exact integer range",
            )
        self.dependencies = (
            sorted(Expression(p["expression"]).dependencies)
            if self.rule == "Formula"
            else [p["column"]]
            if self.rule == "Reference Column"
            else []
        )
        self.params = p
        return self


class Export(Model):
    format: Literal["CSV", "TSV", "JSON", "JSON Lines", "Parquet", "Excel XLSX"] = "CSV"
    filename: str = Field("dataset", pattern=r"^[\w .-]{1,96}$")
    delimiter: str = Field(",", min_length=1, max_length=1, pattern=r"^[^\r\n\x00\"]$")
    encoding: Literal["utf-8", "utf-8-sig"] = "utf-8"
    header: bool = True
    compression: Literal["snappy", "gzip", "zstd", "none"] = "snappy"
    date_format: str = "%Y-%m-%d"
    datetime_format: str = "%Y-%m-%dT%H:%M:%S"
    null: str = ""


class Dataset(Model):
    schema_version: Literal[1] = 1
    text_engine: Literal["classic-v1", "vector-v2"] = "classic-v1"
    name: str = Field(min_length=1, max_length=100)
    description: str = Field("", max_length=1000)
    rows: int = Field(1000, ge=1, le=int(os.getenv("DATAMOCK_MAX_ROWS", "10000000")))
    seed: int = Field(42, ge=0, le=2**53 - 1)
    locale: Literal["en_US", "ko_KR", "ja_JP"] = "en_US"
    columns: list[Column] = Field(min_length=1, max_length=16384)
    duplicate_ratio: float = Field(0, ge=0, lt=1)
    shuffle: bool = False
    export: Export = Field(default_factory=Export)

    @model_validator(mode="after")
    def check(self):
        names = [c.name for c in self.columns]
        if len(names) != len(set(names)):
            raise ValueError("Duplicate column names")
        ordered(self.columns)
        for c in self.columns:
            if (
                c.rule == "Sequence"
                and abs(c.params["start"] + (self.rows - 1) * c.params["step"]) >= 2**53
            ):
                raise ValueError(f"{c.name}: sequence exceeds exact numeric range")
            if c.unique:
                if self.duplicate_ratio:
                    raise ValueError(f"{c.name}: unique conflicts with duplicate rows")
                if c.rule not in (
                    "Sequence",
                    "Prefix / Suffix",
                    "UUID",
                    "Enumeration",
                    "Weighted Enumeration",
                    "Random",
                ):
                    raise ValueError(
                        f"{c.name}: generator does not guarantee uniqueness"
                    )
                if c.minimum is not None or c.maximum is not None:
                    if c.rule != "Random":
                        raise ValueError(f"{c.name}: bounds may break uniqueness")
                if c.rule == "Sequence" and c.params["step"] == 0:
                    raise ValueError("Unique sequence requires nonzero step")
                if "values" in c.params and (
                    len(set(c.params["values"])) < self.rows
                    or c.rule == "Weighted Enumeration"
                ):
                    raise ValueError(
                        "Insufficient unique values or weighted unique unsupported"
                    )
                if c.rule == "Random" and (
                    c.type != "Integer"
                    or self.rows > integer_range(c)[1] - integer_range(c)[0] + 1
                ):
                    raise ValueError(
                        "Unique random requires a sufficiently large integer interval"
                    )
        return self


def integer_range(c):
    return math.ceil(c.minimum if c.minimum is not None else 0), math.floor(
        c.maximum if c.maximum is not None else 100
    )


def ordered(columns):
    remain = {c.name: (c, set(c.dependencies)) for c in columns}
    names = set(remain)
    result = []
    for name, (_, deps) in remain.items():
        if deps - names:
            raise ValueError(f"{name}: unknown reference {sorted(deps - names)}")
    while remain:
        ready = [
            name for name, (_, deps) in remain.items() if not deps.intersection(remain)
        ]
        if not ready:
            raise ValueError(f"Circular reference: {', '.join(remain)}")
        for name in ready:
            result.append(remain.pop(name)[0])
    return result
