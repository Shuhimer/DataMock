import json
import uuid
import pytest
from fastapi.testclient import TestClient
from backend.app.jobs import Jobs
from backend.app.main import create_app
from backend.app.schema import Dataset
from backend.tests.private_host import make_host


def data():
    return Dataset(
        name="restart",
        rows=2,
        columns=[dict(name="x", type="Integer", rule="Sequence")],
    )


def finished(folder, request_id=None):
    jobs = Jobs(folder)
    key = jobs.start(data(), request_id)
    jobs.pool.shutdown()
    assert jobs.state(key)["status"] == "Completed"
    return key


def test_restore(tmp_path, monkeypatch):
    monkeypatch.setenv("DATAMOCK_MCP_TOKEN", "test")
    request = str(uuid.uuid4())
    key = finished(tmp_path, request)
    url = f"/api/v1/jobs/{key}/download"
    for _ in range(2):
        jobs = Jobs(tmp_path)
        with TestClient(create_app(job_manager=jobs)) as client:
            assert client.get(url).status_code == 401
            response = client.get(url, headers={"Authorization": "Bearer test"})
            assert response.content == (tmp_path / f"{key}.ready").read_bytes()
            assert jobs.start(data(), request) == key
            with pytest.raises(ValueError):
                jobs.start(data().model_copy(update={"rows": 4}), request)
    jobs.delete(key)
    assert not list(tmp_path.iterdir())


def test_private(tmp_path):
    path = tmp_path / "db"
    with TestClient(make_host(path)) as c:
        c.cookies.set("fixture_user", "alice")
        key = c.post("/api/v1/jobs", json=data().model_dump()).json()["id"]
        c.app.state.jobs.pool.shutdown()
    with TestClient(make_host(path)) as c:
        url = f"/api/v1/jobs/{key}/download"
        c.cookies.set("fixture_user", "bob")
        assert c.get(url).status_code == 404
        c.cookies.set("fixture_user", "alice")
        assert c.get(url).status_code == 200
    with TestClient(create_app(job_manager=Jobs(tmp_path / "jobs"))) as c:
        assert c.get(url).status_code == 404


@pytest.mark.parametrize(
    "state", ["Pending", "Running", "missing", "truncated", "invalid", "expired"]
)
def test_interruption(tmp_path, state):
    key = finished(tmp_path)
    meta = tmp_path / f"{key}.json"
    ready = meta.with_suffix(".ready")
    info = json.loads(meta.read_text())
    if state in ("Pending", "Running"):
        info.update(status=state, end=None)
        meta.with_suffix(".part").touch()
    elif state == "missing":
        ready.unlink()
    elif state == "truncated":
        ready.write_bytes(b"")
    elif state == "expired":
        info["end"] = 1.0
    else:
        info["version"] = 999
    meta.write_text(json.dumps(info))
    jobs = Jobs(tmp_path)
    jobs.cleanup(startup=True)
    if state in ("expired", "invalid"):
        assert key not in jobs.items
    else:
        assert jobs.state(key)["status"] == "Failed"
        assert not ready.exists() and not meta.with_suffix(".part").exists()
