import json
import pytest
import pyarrow.parquet as pq
from backend.app import engine, operations
from backend.app.jobs import ROOT
from backend.app.schema import Dataset
from backend.app.exporter import write_file


@pytest.mark.parametrize("locale", ["ko_KR", "en_US", "ja_JP"])
def test_pages(locale, tmp_path):
    schema = operations.template("Employee")
    assert schema.pop("text_engine") == "vector-v2"
    schema["columns"].extend(
        [
            dict(name="pattern", type="String", rule="Pattern"),
            dict(name="random", type="String", rule="Random"),
        ]
    )
    classic = Dataset.model_validate(dict(schema, locale=locale, rows=1025))
    rows = [
        dict(zip(data, row))
        for data, _ in engine.pages(classic)
        for row in zip(*data.values())
    ]
    assert (
        rows[-3:]
        == json.loads((ROOT / "harness/fixtures/classic-pages.json").read_text())[
            locale
        ]
    )
    schema["columns"][1]["null_ratio"] = 0.1
    ds = Dataset.model_validate(
        dict(
            schema,
            locale=locale,
            rows=9300,
            shuffle=True,
            duplicate_ratio=0.1,
            text_engine="vector-v2",
            export={"format": "Parquet"},
        )
    )
    preview = operations.preview(ds, 100)["rows"]
    tables = []
    for batch_size in (1024, 8192):
        path = tmp_path / str(batch_size)
        write_file(ds, path, batch_size=batch_size)
        tables.append(pq.read_table(path))
    assert tables[0].equals(tables[1])
    values = tables[0].to_pylist()
    assert json.loads(json.dumps(values[:100], default=str)) == preview
    assert all(
        v["email"].endswith("@example.com") and len(v["random"]) == 12 for v in values
    )
    assert len(set(v["email"] for v in values)) == 8370
    assert 700 < sum(v["full_name"] is None for v in values) < 1200
