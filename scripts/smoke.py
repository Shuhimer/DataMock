import json
import sys
import time
from pathlib import Path
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app.main import app

with TestClient(app) as client:
    assert client.get("/api/v1/health").json()["status"] == "ok"
    ds = json.loads((ROOT / "harness/fixtures/order.json").read_text())
    assert client.post("/api/v1/validate", json=ds).is_success
    preview = client.post("/api/v1/preview", json=ds).json()
    assert preview["rows"][0] == {"quantity": 1, "total": 2.5}
    key = client.post("/api/v1/jobs", json=ds).json()["id"]
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        status = client.get("/api/v1/jobs/" + key).json()["status"]
        if status in ("Completed", "Failed", "Cancelled"):
            break
        time.sleep(0.02)
    assert status == "Completed"
    data = client.get("/api/v1/jobs/" + key + "/download")
    assert data.is_success and len(data.text.splitlines()) == 121
    assert client.delete("/api/v1/jobs/" + key).is_success
    print("Health, schema, preview, generation, download and deletion passed.")
