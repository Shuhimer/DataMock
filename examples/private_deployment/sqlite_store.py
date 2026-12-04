"""Optional one-workspace-per-user adapter using the Python standard library."""

import asyncio
import sqlite3
from contextlib import closing
from pathlib import Path
from backend.app.deployment import RevisionConflict, Workspace


class SQLiteWorkspaceStore:
    def __init__(self, path: Path):
        self.path = path
        with closing(sqlite3.connect(path)) as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS workspaces "
                "(owner TEXT PRIMARY KEY, revision INTEGER NOT NULL, document TEXT NOT NULL)"
            )
            db.commit()

    async def load(self, owner: str) -> Workspace | None:
        def read():
            with closing(sqlite3.connect(self.path)) as db:
                row = db.execute(
                    "SELECT document FROM workspaces WHERE owner = ?", (owner,)
                ).fetchone()
                return Workspace.model_validate_json(row[0]) if row else None

        return await asyncio.to_thread(read)

    async def save(self, owner: str, workspace: Workspace) -> int:
        def write():
            revision = workspace.revision + 1
            document = workspace.model_copy(
                update={"revision": revision}
            ).model_dump_json()
            with closing(sqlite3.connect(self.path)) as db, db:
                if workspace.revision == 0:
                    cursor = db.execute(
                        "INSERT INTO workspaces VALUES (?, ?, ?) ON CONFLICT(owner) DO NOTHING",
                        (owner, revision, document),
                    )
                else:
                    cursor = db.execute(
                        "UPDATE workspaces SET revision=?, document=? WHERE owner=? AND revision=?",
                        (revision, document, owner, workspace.revision),
                    )
                if cursor.rowcount != 1:
                    raise RevisionConflict()
            return revision

        return await asyncio.to_thread(write)
