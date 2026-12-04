from fastapi.testclient import TestClient
import pytest
from backend.app.main import create_app
from backend.tests.private_host import make_host


def test_private_workspace(tmp_path):
    path = tmp_path / "private.sqlite"
    with TestClient(make_host(path)) as client:
        base = "/api/v1/"
        assert client.get(base + "health").status_code == 200
        for route in ("templates", "session", "directory", "workspace", "agent/status"):
            assert client.get(base + route).status_code == 401
        client.cookies.set("fixture_user", "alice")
        assert client.get(base + "session").json()["directory"]
        rows = client.get(base + "directory?q=peer&department=qa").json()
        assert [row["id"] for row in rows] == ["alice-peer"]
        ds = client.get(base + "templates").json()[0]["schema"]
        ds["rows"] = 1
        payload = {"dataset": ds, "selected_user": "alice-peer"}
        assert client.put(base + "workspace", json=payload).json()["revision"] == 1
        assert client.put(base + "workspace", json=payload).status_code == 409
        assert (
            client.put(base + "workspace", json={**payload, "revision": 1}).json()[
                "revision"
            ]
            == 2
        )
        url = (
            base
            + "jobs/"
            + client.post(base + "jobs?selected_user=alice-peer", json=ds).json()["id"]
        )
        assert client.get(url).json()["selected_user"] == "alice-peer"
        client.cookies.set("fixture_user", "bob")
        assert client.get(base + "workspace").json() is None
        assert (
            client.get(
                base + "templates",
                headers={"X-DataMock-Subject": "alice".encode().hex()},
            ).status_code
            == 409
        )
        assert client.put(base + "workspace", json=payload).status_code == 403
        assert (
            client.post(base + "jobs?selected_user=alice-peer", json=ds).status_code
            == 403
        )
        for method, suffix in (
            ("GET", ""),
            ("GET", "/download"),
            ("POST", "/cancel"),
            ("DELETE", ""),
        ):
            assert client.request(method, url + suffix).status_code == 404
    with TestClient(make_host(path)) as client:
        client.cookies.set("fixture_user", "alice")
        assert client.get("/api/v1/workspace").json()["revision"] == 2


def test_private_adapters_require_identity():
    with pytest.raises(ValueError):
        create_app(workspaces=object())
