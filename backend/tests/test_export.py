import csv
import json
import time
import pytest
import pyarrow.parquet as pq
from openpyxl import load_workbook
from fastapi.testclient import TestClient
from backend.app.schema import Dataset
from backend.app.exporter import EXT, write_file
from backend.app.main import app
from backend.app.engine import sample
from backend.app.jobs import jobs


@pytest.mark.parametrize("fmt", EXT)
def test_roundtrip(fmt, tmp_path):
    d = Dataset(
        name="test",
        rows=3111,
        shuffle=True,
        columns=[
            dict(name="x", type="Integer", rule="Sequence"),
            dict(name="v", type="Float", rule="Normal"),
        ],
        export={"format": fmt},
    )
    path = tmp_path / ("sample." + EXT[fmt])
    write_file(d, path, batch_size=1024)
    if fmt in ("CSV", "TSV"):
        with path.open() as f:
            rows = [
                dict(x=int(r["x"]), v=float(r["v"]))
                for r in csv.DictReader(f, delimiter="," if fmt == "CSV" else "\t")
            ]
    elif fmt == "Parquet":
        rows = pq.read_table(path).to_pylist()
        write_file(d, path, batch_size=4096)
        assert rows == pq.read_table(path).to_pylist()
    elif fmt == "JSON":
        rows = json.loads(path.read_text())
    elif fmt == "JSON Lines":
        rows = [json.loads(s) for s in path.read_text().splitlines()]
    else:
        book = load_workbook(path, read_only=True)
        values = iter(book.active.values)
        names = next(values)
        rows = [dict(zip(names, v)) for v in values]
        book.close()
    assert len(rows) == 3111
    assert rows[:100] == sample(d, 100)["rows"]


def test_sheet_safety(tmp_path):
    d = Dataset(
        name="test",
        rows=1,
        columns=[
            dict(name="x", type="String", rule="Constant", params={"value": "=1+1"})
        ],
    )
    path = tmp_path / "out.csv"
    write_file(d, path)
    assert "'=1+1" in path.read_text()
    d.export.format = "Excel XLSX"
    path = tmp_path / "out.xlsx"
    write_file(d, path)
    assert load_workbook(path).active["A2"].data_type == "s"
    d.rows = 1048576
    with pytest.raises(ValueError, match="Parquet"):
        write_file(d, path)


def terminal(client, key):
    for _ in range(1000):
        data = client.get("/api/v1/jobs/" + key).json()
        if data["status"] not in ("Pending", "Running"):
            return data
        time.sleep(0.01)
    raise AssertionError("job timed out")


def test_jobs():
    with TestClient(app) as client:
        d = Dataset(
            name="job",
            rows=200000,
            columns=[dict(name="x", type="Float", rule="Normal")],
        )
        key = client.post("/api/v1/jobs", json=d.model_dump()).json()["id"]
        path = jobs.items[key]["path"]
        client.post("/api/v1/jobs/" + key + "/cancel")
        assert terminal(client, key)["status"] == "Cancelled"
        assert not path.exists() and not path.with_suffix(".part").exists()
        d.rows = 10
        key = client.post("/api/v1/jobs", json=d.model_dump()).json()["id"]
        assert terminal(client, key)["status"] == "Completed"
        assert client.get("/api/v1/jobs/" + key + "/download").status_code == 200
        assert client.delete("/api/v1/jobs/" + key).status_code == 200
        assert client.get("/api/v1/jobs/" + key).status_code == 404
        d.columns[0].rule = "Formula"
        d.columns[0].params = {"expression": "1 / 0"}
        key = client.post("/api/v1/jobs", json=d.model_dump()).json()["id"]
        assert terminal(client, key)["status"] == "Failed"
        assert not jobs.items[key]["path"].with_suffix(".part").exists()


def test_parquet_typed_values(tmp_path):
    from decimal import Decimal
    from datetime import date

    schema = Dataset(
        name="typed",
        rows=1,
        columns=[
            dict(
                name="cost", type="Decimal", rule="Constant", params={"value": "1.20"}
            ),
            dict(
                name="day", type="Date", rule="Constant", params={"value": "2025-04-30"}
            ),
        ],
        export={"format": "Parquet"},
    )
    path = tmp_path / "typed.parquet"
    write_file(schema, path)
    table = pq.read_table(path)
    assert table.schema.field("cost").type.scale == 2
    assert table.to_pylist() == [{"cost": Decimal("1.20"), "day": date(2025, 4, 30)}]


def test_expired_job_file_is_removed():
    with TestClient(app) as client:
        d = Dataset(
            name="expires",
            rows=1,
            columns=[dict(name="x", type="Integer", rule="Sequence")],
        )
        key = client.post("/api/v1/jobs", json=d.model_dump()).json()["id"]
        assert terminal(client, key)["status"] == "Completed"
        path = jobs.items[key]["path"]
        with jobs.lock:
            jobs.items[key]["end"] = 1
        jobs.cleanup()
        assert not path.exists()
        assert client.get("/api/v1/jobs/" + key).status_code == 404


@pytest.mark.parametrize("header", [True, False])
def test_xlsx_preserves_blank_rows_and_columns(tmp_path, header):
    schema = Dataset(
        name="empty",
        rows=3,
        columns=[
            dict(name=name, type="Integer", rule="Sequence", null_ratio=1)
            for name in ("first", "last")
        ],
        export={"format": "Excel XLSX", "header": header},
    )
    path = tmp_path / "blank.xlsx"
    write_file(schema, path)
    workbook = load_workbook(path, read_only=True)
    try:
        expected = [("first", "last")] if header else []
        assert list(workbook.active.values) == expected + [(None, None)] * 3
    finally:
        workbook.close()


def test_xlsx_cell_text_limit(tmp_path):
    schema = Dataset(
        name="notes",
        rows=1,
        columns=[
            dict(
                name="note",
                type="String",
                rule="Constant",
                params={"value": "가" * 32767},
            )
        ],
        export={"format": "Excel XLSX"},
    )
    path = tmp_path / "notes.xlsx"
    write_file(schema, path)
    workbook = load_workbook(path, read_only=True)
    try:
        assert workbook.active["A2"].value == "가" * 32767
    finally:
        workbook.close()
    schema.columns[0].params["value"] += "나"
    with pytest.raises(ValueError, match="row 2, column note.*CSV or Parquet"):
        write_file(schema, path)
