"""Loopback-only integration test host. Never use this identity fixture in deployment."""

from tempfile import TemporaryDirectory
from pathlib import Path
from backend.app.deployment import Person, Department
from backend.app.jobs import Jobs
from backend.app.main import create_app
from examples.private_deployment.sqlite_store import SQLiteWorkspaceStore


class TestIdentity:
    async def current_user(self, request):
        subject = request.cookies.get("fixture_user")
        if subject in ("alice", "bob"):
            return Person(id=subject, name=subject.title())


class TestDirectory:
    async def search(self, actor, query, department):
        person = Person(
            id=actor.id + "-peer", name=actor.name + " Peer", department="QA"
        )
        if query.lower() in person.name.lower() and department.lower() in "qa":
            return [person]
        return []

    async def departments(self, actor, parent):
        return [] if parent else [Department(id="qa", name="Quality Assurance")]

    async def can_select(self, actor, person_id):
        return person_id == actor.id + "-peer"


def make_host(path):
    return create_app(
        identity=TestIdentity(),
        directory=TestDirectory(),
        workspaces=SQLiteWorkspaceStore(path),
        job_manager=Jobs(path.parent / "jobs"),
    )


def browser_host():
    tmp = TemporaryDirectory(dir=Path(__file__).resolve().parents[2] / ".artifacts")
    app = make_host(Path(tmp.name) / "browser.sqlite")
    app.state.fixture_dir = tmp
    return app
