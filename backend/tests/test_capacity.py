import errno
import pytest
from backend.app import capacity, jobs
from backend.app.main import create_app
from backend.tests.test_recovery import data
from fastapi.testclient import TestClient


def test_admission(tmp_path, monkeypatch):
    manager = jobs.Jobs(tmp_path)
    size = capacity.estimate(data()) + capacity.MARGIN
    monkeypatch.setattr(capacity, "free_bytes", lambda path: size - 1)
    with TestClient(create_app(job_manager=manager)) as client:
        assert client.get("/api/v1/health").json()["free_bytes"] == size - 1
        result = client.post("/api/v1/jobs", json=data().model_dump())
        assert result.status_code == 507 and result.json()["detail"] == capacity.CODE
        assert not list(tmp_path.iterdir())
        monkeypatch.setattr(capacity, "free_bytes", lambda path: size)
        monkeypatch.setattr(manager.pool, "submit", lambda *args: None)
        key = manager.start(data(), "retry")
        assert manager.start(data(), "retry") == key
        with pytest.raises(capacity.CapacityError):
            manager.start(data())
        manager.run(manager.items[key], data())
        manager.start(data())


def test_external_writer(tmp_path, monkeypatch):
    def full(ds, path, *args):
        path.touch()
        raise OSError(errno.ENOSPC, "full")

    monkeypatch.setattr(jobs, "write_file", full)
    monkeypatch.setattr(capacity, "free_bytes", lambda path: None)
    manager = jobs.Jobs(tmp_path)
    key = manager.start(data())
    manager.pool.shutdown()
    assert manager.state(key)["error"] == capacity.CODE
    assert not list(tmp_path.glob("*.part"))
    with pytest.raises(RuntimeError):
        manager.start(data())
    assert list(manager.items) == [key]


@pytest.mark.parametrize(
    "fmt", ["CSV", "TSV", "JSON", "JSON Lines", "Parquet", "Excel XLSX"]
)
def test_estimate_on_disk(tmp_path, fmt):
    from backend.app import operations, exporter
    from backend.app.schema import Dataset

    ds = Dataset.model_validate(operations.template("Employee"))
    ds.export.format = fmt
    ds.rows = 4096
    path = tmp_path / "result"
    peak = 0

    def measure(_):
        nonlocal peak
        peak = max(peak, sum(p.stat().st_size for p in tmp_path.iterdir()))

    limit = capacity.estimate(ds)
    exporter.write_file(ds, path, measure)
    measure(None)
    assert 0 < peak <= limit
