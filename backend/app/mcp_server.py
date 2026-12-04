"""Stateless Streamable HTTP tools. Binary exports use the protected REST route."""

import hmac
import os
from uuid import UUID
from typing import Any
from starlette.concurrency import run_in_threadpool

from mcp.server.fastmcp import FastMCP
from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from . import operations
from .jobs import Jobs
from .schema import Dataset


def token_valid(authorization: str):
    token = os.getenv("DATAMOCK_MCP_TOKEN", "")
    return bool(token) and hmac.compare_digest(
        authorization.encode(), ("Bearer " + token).encode()
    )


class MCPTransport:
    async def __call__(self, scope, receive, send):
        if not os.getenv("DATAMOCK_MCP_TOKEN"):
            response = JSONResponse({"detail": "MCP is disabled"}, status_code=503)
        elif not token_valid(Headers(scope=scope).get("authorization", "")):
            response = JSONResponse(
                {"detail": "Bearer token required"},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
        else:
            return await scope["app"].state.mcp_manager.handle_request(
                scope, receive, send
            )
        await response(scope, receive, send)


def integration_state(jobs: Jobs, job_id: str):
    if not jobs.is_integration_job(job_id):
        raise ValueError("Unknown integration job")
    return jobs.state(job_id)


def create_server(jobs: Jobs):
    server = FastMCP("DataMock", stateless_http=True, json_response=True)

    @server.tool()
    def get_catalog() -> dict[str, Any]:
        """Discover supported types, generators, default parameters and the dataset contract."""
        return {**operations.catalog(), "schema": Dataset.model_json_schema()}

    @server.tool()
    def list_templates() -> list[dict[str, Any]]:
        """List built-in templates by name and group."""
        return [
            {"name": t["schema"]["name"], "group": t["group"]}
            for t in operations.templates()
        ]

    @server.tool()
    def get_template(name: str) -> dict[str, Any]:
        """Get a versioned dataset schema by exact template name."""
        return operations.template(name)

    @server.tool()
    async def validate_schema(dataset: Dataset) -> dict[str, Any]:
        """Validate and normalize a proposed dataset."""
        return await run_in_threadpool(operations.validate, dataset)

    @server.tool()
    async def preview_dataset(dataset: Dataset, limit: int = 100) -> dict[str, Any]:
        """Generate up to 1000 sample rows with statistics and outlier flags."""
        return await run_in_threadpool(operations.preview, dataset, limit)

    @server.tool()
    def start_export(dataset: Dataset, request_id: UUID) -> dict[str, Any]:
        """Start a background export. Reuse the same UUID when retrying the same request."""
        return {"id": jobs.start(dataset, str(request_id))}

    @server.tool()
    def get_export_status(job_id: str) -> dict[str, Any]:
        """Read job status, row count, elapsed time and throughput."""
        return integration_state(jobs, job_id)

    @server.tool()
    def cancel_export(job_id: str) -> dict[str, Any]:
        """Request cancellation of an integration job."""
        integration_state(jobs, job_id)
        jobs.cancel(job_id)
        return jobs.state(job_id)

    @server.tool()
    def get_download_info(job_id: str) -> dict[str, Any]:
        """Get the completed export path relative to the service origin. Send the same Bearer header."""
        state = integration_state(jobs, job_id)
        if state["status"] != "Completed":
            raise ValueError("File is not ready")
        return {
            "filename": state["filename"],
            "path": f"/api/v1/jobs/{job_id}/download",
            "format": state["filename"].rsplit(".", 1)[-1],
            "authorization": "Bearer",
        }

    server.streamable_http_app()
    return server
