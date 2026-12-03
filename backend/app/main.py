import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import APIRouter, FastAPI, HTTPException, Query, Request, Depends
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask
from urllib.parse import quote
import os
from fastapi.staticfiles import StaticFiles
from starlette.routing import Route
from . import operations
from .assistant import router as assistant_router
from .mcp_server import create_server, MCPTransport, token_valid
from .schema import Dataset
from .jobs import ROOT, jobs


@asynccontextmanager
async def lifespan(app):
    jobs.cleanup(startup=True)

    async def sweep():
        while True:
            await asyncio.sleep(30)
            await asyncio.to_thread(jobs.cleanup)

    task = asyncio.create_task(sweep())
    try:
        server = create_server()
        async with server.session_manager.run():
            app.state.mcp_manager = server.session_manager
            yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(title="DataMock", version="1.0.0", lifespan=lifespan)
api = APIRouter(prefix="/api/v1")


@api.get("/health")
def health():
    return {"status": "ok"}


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
def start(ds: Dataset):
    try:
        return {"id": jobs.start(ds)}
    except RuntimeError as exc:
        raise HTTPException(429, str(exc))
    except ValueError as exc:
        raise HTTPException(422, str(exc))


def existing(key):
    try:
        return jobs.state(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")


def authorize_job(key: str, request: Request):
    try:
        protected = jobs.is_integration_job(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")
    if protected and not token_valid(request.headers.get("authorization", "")):
        raise HTTPException(
            401, "Bearer token required", headers={"WWW-Authenticate": "Bearer"}
        )


@api.get("/jobs/{key}", dependencies=[Depends(authorize_job)])
def status(key: str):
    return existing(key)


@api.post("/jobs/{key}/cancel", dependencies=[Depends(authorize_job)])
def cancel(key: str):
    try:
        jobs.cancel(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")
    return existing(key)


@api.get("/jobs/{key}/download", dependencies=[Depends(authorize_job)])
def download(key: str):
    try:
        filename, stream = jobs.open_result(key)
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


@api.delete("/jobs/{key}", dependencies=[Depends(authorize_job)])
def delete(key: str):
    try:
        jobs.delete(key)
    except KeyError:
        raise HTTPException(404, "Unknown or expired job")
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    return {"deleted": True}


api.include_router(assistant_router)
app.include_router(api)
app.router.routes.append(
    Route("/api/mcp", MCPTransport(), methods=["GET", "POST", "DELETE"])
)
if (ROOT / "frontend/dist").is_dir():
    app.mount(
        "/", StaticFiles(directory=ROOT / "frontend/dist", html=True), name="workspace"
    )
