import asyncio
import os
from contextlib import AsyncExitStack, asynccontextmanager, suppress
from urllib.parse import quote

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
from starlette.routing import Route

from . import capacity, operations
from .assistant import router as assistant_router
from .deployment import (
    Directory,
    Identity,
    Person,
    WorkspaceStore,
    actor,
    check_selection,
)
from .deployment import router as deployment_router
from .jobs import ROOT, Jobs
from .jobs import jobs as default_jobs
from .mcp_server import MCPTransport, create_server, token_valid
from .schema import Dataset


@asynccontextmanager
async def lifespan(app):
    jobs = app.state.jobs
    jobs.mode = "private" if app.state.identity is not None else "local"
    jobs.cleanup(startup=True)

    async def sweep():
        while True:
            await asyncio.sleep(30)
            await asyncio.to_thread(jobs.cleanup)

    task = asyncio.create_task(sweep())
    try:
        server = create_server(jobs)
        async with AsyncExitStack() as resources:
            if app.state.adapter_lifespan is not None:
                await resources.enter_async_context(app.state.adapter_lifespan(app))
            await resources.enter_async_context(server.session_manager.run())
            app.state.mcp_manager = server.session_manager
            yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


api = APIRouter(prefix="/api/v1")


def health(request: Request):
    state = request.app.state
    return {
        "status": "ok",
        "free_bytes": capacity.free_bytes(state.jobs.files)
        if state.identity is None
        else None,
    }


@api.get("/types")
def types():
    return operations.catalog()["types"]


@api.get("/generators")
def generators():
    return operations.catalog()["generators"]


@api.get("/schema")
def schema():
    return Dataset.model_json_schema()


@api.get("/templates")
def templates():
    return operations.templates()


def checked_sample(ds, limit):
    try:
        return operations.preview(ds, limit)
    except (ValueError, ArithmeticError, TypeError) as exc:
        raise HTTPException(422, str(exc))


@api.post("/validate")
def validate(ds: Dataset):
    try:
        return operations.validate(ds)
    except (ValueError, ArithmeticError, TypeError) as exc:
        raise HTTPException(422, str(exc))


@api.post("/preview")
def preview(ds: Dataset, limit: int = Query(100, ge=1, le=1000)):
    return checked_sample(ds, limit)


@api.post("/statistics")
def statistics(ds: Dataset, limit: int = Query(100, ge=1, le=1000)):
    return checked_sample(ds, limit)["statistics"]


@api.post("/jobs", status_code=202)
async def start(
    ds: Dataset,
    request: Request,
    selected_user: str | None = Query(None, min_length=1, max_length=256),
    user: Person = Depends(actor),
):
    await check_selection(request, user, selected_user)
    try:
        return {
            "id": await run_in_threadpool(
                request.app.state.jobs.start,
                ds,
                owner=user.id,
                selected_user=selected_user,
            )
        }
    except capacity.CapacityError as exc:
        raise HTTPException(507, str(exc))
    except RuntimeError as exc:
        raise HTTPException(429, str(exc))
    except ValueError as exc:
        raise HTTPException(422, str(exc))


def existing(request, key):
    try:
        return request.app.state.jobs.state(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")


async def authorize_job(key: str, request: Request):
    jobs = request.app.state.jobs
    try:
        protected, owner = jobs.access(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")
    if not protected:
        user = await actor(request)
        if owner != user.id:
            raise HTTPException(404, "Unknown or expired job")
    if protected and not token_valid(request.headers.get("authorization", "")):
        raise HTTPException(
            401, "Bearer token required", headers={"WWW-Authenticate": "Bearer"}
        )


job_routes = APIRouter(prefix="/api/v1")


@job_routes.get("/jobs/{key}", dependencies=[Depends(authorize_job)])
def status(key: str, request: Request):
    return existing(request, key)


@job_routes.post("/jobs/{key}/cancel", dependencies=[Depends(authorize_job)])
def cancel(key: str, request: Request):
    try:
        request.app.state.jobs.cancel(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")
    return existing(request, key)


@job_routes.get("/jobs/{key}/download", dependencies=[Depends(authorize_job)])
def download(key: str, request: Request):
    try:
        filename, stream = request.app.state.jobs.open_result(key)
    except (KeyError, FileNotFoundError):
        raise HTTPException(404, "Unknown or expired file")
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    # Hold the descriptor through transmission, including concurrent expiry.
    headers = {
        "Content-Disposition": "attachment; filename*=UTF-8''" + quote(filename),
        "Content-Length": str(os.fstat(stream.fileno()).st_size),
    }
    return StreamingResponse(
        iter(lambda: stream.read(256 * 1024), b""),
        headers=headers,
        media_type="application/octet-stream",
        background=BackgroundTask(stream.close),
    )


@job_routes.delete("/jobs/{key}", dependencies=[Depends(authorize_job)])
def delete(key: str, request: Request):
    try:
        request.app.state.jobs.delete(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    return {"deleted": True}


api.include_router(assistant_router)
api.include_router(deployment_router)


def create_app(
    *,
    identity: Identity | None = None,
    directory: Directory | None = None,
    workspaces: WorkspaceStore | None = None,
    job_manager: Jobs | None = None,
    adapter_lifespan=None,
):
    if identity is None and (directory is not None or workspaces is not None):
        raise ValueError("Private adapters require an identity provider")
    app = FastAPI(title="DataMock", version="1.0.0", lifespan=lifespan)
    if identity is not None:

        @app.middleware("http")
        async def private_cache_policy(request, call_next):
            response = await call_next(request)
            if request.url.path.startswith("/api/"):
                response.headers["Cache-Control"] = "no-store"
            return response

    app.state.adapter_lifespan = adapter_lifespan
    app.state.identity = identity
    app.state.directory = directory
    app.state.workspaces = workspaces
    app.state.jobs = job_manager if job_manager is not None else Jobs()
    app.add_api_route("/api/v1/health", health, methods=["GET"])
    app.include_router(api, dependencies=[Depends(actor)])
    app.include_router(job_routes)
    app.router.routes.append(
        Route("/api/mcp", MCPTransport(), methods=["GET", "POST", "DELETE"])
    )
    if (ROOT / "frontend/dist").is_dir():
        app.mount(
            "/",
            StaticFiles(directory=ROOT / "frontend/dist", html=True),
            name="workspace",
        )
    return app


app = create_app(job_manager=default_jobs)
