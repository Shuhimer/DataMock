import asyncio
import csv
import io
import json
import socket
import threading
import time
import uuid

import httpx
import uvicorn
from fastapi.testclient import TestClient
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from backend.app.assistant import Chat, generate_proposal
from backend.app.main import app
from backend.app.jobs import ROOT
from backend.app.schema import Dataset


def fixture():
    return json.loads((ROOT / "harness/fixtures/order.json").read_text())


def test_disabled_integrations(monkeypatch):
    for key in ("DATAMOCK_MODEL", "DATAMOCK_MODEL_URL", "DATAMOCK_MCP_TOKEN"):
        monkeypatch.delenv(key, raising=False)
    with TestClient(app) as client:
        assert not client.get("/api/v1/agent/status").json()["enabled"]
        assert client.post("/api/mcp", json={}).status_code == 503
        assert (
            client.post(
                "/api/v1/agent/chat", json={"dataset": fixture(), "message": "test"}
            ).status_code
            == 503
        )
        assert client.post("/api/v1/preview?limit=1", json=fixture()).is_success


def test_agent_corrects_invalid_tool_arguments(monkeypatch):
    monkeypatch.setenv("DATAMOCK_MODEL_URL", "http://provider.test/v1")
    monkeypatch.setenv("DATAMOCK_MODEL", "test")
    calls = []

    def provider(request):
        messages = json.loads(request.content)["messages"]
        calls.append(messages)
        name, args = [
            ("get_template", {"name": "Employee"}),
            ("propose_schema", {"message": "invalid", "changes": {"rows": 0}}),
            ("propose_schema", {"message": "review", "changes": {"rows": 200}}),
        ][len(calls) - 1]
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "tool_calls": [
                                {
                                    "id": f"call-{len(calls)}",
                                    "type": "function",
                                    "function": {
                                        "name": name,
                                        "arguments": json.dumps(args),
                                    },
                                }
                            ]
                        }
                    }
                ]
            },
        )

    async def check():
        body = Chat(dataset=Dataset(**fixture()), message="200 rows")
        async with httpx.AsyncClient(transport=httpx.MockTransport(provider)) as client:
            result = await generate_proposal(body, client)
        assert result["candidate"]["rows"] == 200
        assert body.dataset.rows == 120
        assert len(result["preview"]["rows"]) == 100
        assert "error" in json.loads(calls[-1][-1]["content"])

    asyncio.run(check())


def test_real_mcp_client(monkeypatch):
    token = uuid.uuid4().hex
    monkeypatch.setenv("DATAMOCK_MCP_TOKEN", token)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [sock]}, daemon=True
        )
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                time.sleep(0.025)
            assert server.started
            asyncio.run(client_flow(f"http://127.0.0.1:{port}", token))
        finally:
            server.should_exit = True
            thread.join(10)


async def client_flow(base, token):
    async with (
        httpx.AsyncClient(base_url=base, trust_env=False) as plain,
        httpx.AsyncClient(
            base_url=base, headers={"Authorization": "Bearer " + token}, trust_env=False
        ) as authorized,
    ):
        assert (await plain.post("/api/mcp", json={})).status_code == 401
        async with (
            streamable_http_client(base + "/api/mcp", http_client=authorized) as (
                read,
                write,
                _,
            ),
            ClientSession(read, write) as client,
        ):
            await client.initialize()
            names = [t.name for t in (await client.list_tools()).tools]
            assert len(names) == 9 and "get_catalog" in names

            async def call(tool_name, **kwargs):
                result = await client.call_tool(tool_name, kwargs)
                assert not result.isError, result.content
                return result.structuredContent

            assert "types" in await call("get_catalog")
            await call("list_templates")
            assert (await call("get_template", name="Employee"))["name"] == "Employee"
            ds = fixture()
            checked = await call("validate_schema", dataset=ds)
            assert checked["valid"]
            preview = await call("preview_dataset", dataset=ds, limit=1)
            assert preview["rows"] == [{"quantity": 1, "total": 2.5}]
            request_id = str(uuid.uuid4())
            key = (await call("start_export", dataset=ds, request_id=request_id))["id"]
            assert (
                key
                == (await call("start_export", dataset=ds, request_id=request_id))["id"]
            )
            conflict = await client.call_tool(
                "start_export", {"dataset": {**ds, "rows": 8}, "request_id": request_id}
            )
            assert conflict.isError
            for _ in range(100):
                if (await call("get_export_status", job_id=key))[
                    "status"
                ] == "Completed":
                    break
                await asyncio.sleep(0.025)
            path = (await call("get_download_info", job_id=key))["path"]
            assert (await plain.get(path)).status_code == 401
            assert (await plain.delete(f"/api/v1/jobs/{key}")).status_code == 401
            rows = list(csv.DictReader(io.StringIO((await authorized.get(path)).text)))
            assert len(rows) == ds["rows"] and float(rows[0]["total"]) == 2.5
            assert (await authorized.delete(f"/api/v1/jobs/{key}")).is_success
            large = await call(
                "start_export",
                dataset={**ds, "rows": 1000000},
                request_id=str(uuid.uuid4()),
            )
            await call("cancel_export", job_id=large["id"])
            for _ in range(100):
                if (await call("get_export_status", job_id=large["id"]))[
                    "status"
                ] == "Cancelled":
                    break
                await asyncio.sleep(0.025)
            assert (await call("get_export_status", job_id=large["id"]))[
                "status"
            ] == "Cancelled"
