"""Stable, optional adapters for a private DataMock deployment."""

from typing import Protocol
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from .schema import Dataset


class Person(BaseModel):
    id: str = Field(min_length=1, max_length=256)
    name: str = Field(min_length=1)
    department: str = ""


class Department(BaseModel):
    id: str = Field(min_length=1, max_length=256)
    name: str = Field(min_length=1)


class Identity(Protocol):
    async def current_user(self, request: Request) -> Person | None: ...


class Directory(Protocol):
    async def search(self, actor: Person, query: str, department: str) -> list[Person]:
        """Return up to 50 visible matches, optionally filtered by department."""
        ...

    async def departments(self, actor: Person, parent: str | None) -> list[Department]:
        """List visible child departments. None identifies the directory root."""
        ...

    async def can_select(self, actor: Person, person_id: str) -> bool: ...


class Workspace(BaseModel):
    dataset: Dataset
    selected_user: str | None = Field(default=None, min_length=1, max_length=256)
    revision: int = Field(default=0, ge=0)


class RevisionConflict(Exception):
    """Raised when another writer saved a newer revision."""


class WorkspaceStore(Protocol):
    async def load(self, owner: str) -> Workspace | None: ...

    async def save(self, owner: str, workspace: Workspace) -> int:
        """Atomically compare revision (0 for insert), write, and return the new revision."""
        ...


async def actor(request: Request) -> Person:
    provider = request.app.state.identity
    if provider is None:
        return Person(id="local", name="Local")
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        if origin and origin != f"{request.url.scheme}://{request.url.netloc}":
            raise HTTPException(403, "Cross-origin write denied")
    user = await provider.current_user(request)
    if user is None:
        raise HTTPException(401, "Sign in through your identity provider")
    expected = request.headers.get("x-datamock-subject")
    if expected is not None and expected != user.id.encode().hex():
        raise HTTPException(409, "Your account changed. Reload the workspace.")
    return user


async def check_selection(request: Request, user: Person, selected: str | None):
    directory = request.app.state.directory
    if selected is not None and (
        directory is None or not await directory.can_select(user, selected)
    ):
        raise HTTPException(403, "User selection is no longer available")


router = APIRouter()


@router.get("/session")
async def session(request: Request, response: Response, user: Person = Depends(actor)):
    state = request.app.state
    response.headers["Cache-Control"] = "no-store"
    return {
        "user": user if state.identity is not None else None,
        "directory": state.directory is not None,
        "workspaces": state.workspaces is not None,
    }


@router.get("/directory", response_model=list[Person])
async def directory(
    request: Request,
    q: str = Query("", max_length=200),
    department: str = Query("", max_length=256),
    user: Person = Depends(actor),
):
    provider = request.app.state.directory
    if provider is None:
        raise HTTPException(404, "Directory unavailable")
    return (await provider.search(user, q, department))[:50]


@router.get("/directory/departments", response_model=list[Department])
async def departments(
    request: Request,
    parent: str | None = Query(None, max_length=256),
    user: Person = Depends(actor),
):
    provider = request.app.state.directory
    if provider is None:
        raise HTTPException(404, "Directory unavailable")
    return await provider.departments(user, parent)


def workspace_store(request: Request):
    store = request.app.state.workspaces
    if store is None:
        raise HTTPException(404, "Workspace storage unavailable")
    return store


@router.get("/workspace", response_model=Workspace | None)
async def load_workspace(request: Request, user: Person = Depends(actor)):
    return await workspace_store(request).load(user.id)


@router.put("/workspace")
async def save_workspace(
    body: Workspace, request: Request, user: Person = Depends(actor)
):
    store = workspace_store(request)
    await check_selection(request, user, body.selected_user)
    try:
        return {"revision": await store.save(user.id, body)}
    except RevisionConflict:
        raise HTTPException(409, "Workspace changed. Reload before saving.")
