# Private deployment adapters

Keep a pinned DataMock checkout or image and a separate repository for your SSO, directory, and storage integration. The same frontend bundle discovers available features from `GET /api/v1/session`. Calling `create_app()` starts the standalone edition.

## Start the private host

Place a composition module like the following in your internal repository. Supply your existing identity and directory clients and provision a writable directory for the database. The SQLite example uses only Python's standard library. Copy the example into your internal package or provide your own implementation for an existing database.

```python
# company_datamock/app.py
import os
from pathlib import Path
from backend.app.main import create_app
from company_datamock.adapters import CompanyIdentity, CompanyDirectory
from company_datamock.sqlite_store import SQLiteWorkspaceStore

app = create_app(
    identity=CompanyIdentity(),
    directory=CompanyDirectory(),
    workspaces=SQLiteWorkspaceStore(Path(os.environ["WORKSPACE_DATABASE"])),
)
```

Build the public image from the pinned revision and give it a local tag with `docker build -t datamock-base:approved .`. From the **private repository**, extend it with your package:

```dockerfile
FROM datamock-base:approved
COPY --chown=datamock:datamock company_datamock /opt/datamock/company_datamock
CMD ["python", "-m", "uvicorn", "company_datamock.app:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
```

If the adapters need drivers, install their pinned dependencies in the private image and restore the runtime user to `datamock`. Mount a persistent writable volume and set `WORKSPACE_DATABASE=/opt/datamock/.artifacts/workspaces.sqlite` for the example. Private settings and secrets belong to the private host. Pin the public commit or image digest with each internal release.

## Adapter contracts

- **Identity.current_user(request)** returns a validated `Person(id, name, department)` or `None`. Use a stable subject ID with a unique issuer namespace if needed. Your SSO layer owns login, logout, token validation, and cookie lifecycle. A gateway-based deployment should authenticate browser navigation before forwarding to DataMock, strip incoming identity headers, and restrict upstream access to the gateway. Forward the original host and HTTPS scheme from the trusted proxy for same-origin checks.
- **Directory.departments(actor, parent)** lists visible child departments. The root has a null parent. **Directory.search(actor, query, department)** returns up to 50 permitted people; an empty department searches across visible departments. Pass stable department IDs. **Directory.can_select(actor, person_id)** rechecks current permission when saving or starting an export.
- **WorkspaceStore.load(owner)** returns the current workspace or null. **save(owner, workspace)** atomically compares the supplied revision, writes the schema and optional selected user, and returns the new revision. The initial revision is zero. Raise `RevisionConflict` on a stale write. SQL, transactions, and migrations stay in the adapter. [SQLite reference implementation](../examples/private_deployment/sqlite_store.py)
- Implementations may initialize and close shared clients by passing an async context manager function `adapter_lifespan(app)` to the factory. Server-side contract definitions are in [deployment.py](../backend/app/deployment.py).

Directory and workspace adapters can each be omitted. Both require an identity provider when enabled. In private mode unsaved changes are held in the tab. Open **Private workspace** to browse departments, select someone, or save your workspace. On reload the app fetches the signed-in user's last saved schema. A conflict leaves the current edits available for JSON export before reload.

## Ownership and deployment limits

The signed-in actor owns each browser export. The selected directory user is optional business metadata on the workspace and job. Selection grants no access to the file. Directory metadata stays outside the portable dataset schema, generated rows, and assistant requests. Other users receive 404 when requesting an owner's job. Private workspaces have one saved schema per identity.

MCP continues to use a separate shared service credential. Holders of the same token share access to integration jobs. Keep that credential server-side and disable MCP when a service identity is unsuitable. Health checks are public. Generation runs in one process with one artifacts directory per instance. Saving a workspace in SQL does not persist the job queue or recover running exports.

## Upgrade rehearsal

Run `python scripts/harness.py check full` against each candidate public revision. The suite exercises both the stock application and a separate private host using the same compiled UI. It tests account isolation, directory selection, optimistic concurrency, persistence across app instances, and owner-only job access. Run your internal adapter tests against the actual SSO gateway, organization directory, and database before promoting a new public revision.

Use a separate protected output volume for each identity domain. Job records contain owner and selected-user IDs. Keep the volume outside the web root. Changing the identity provider requires a fresh volume if subject IDs can be reassigned. The private health endpoint returns null for `free_bytes`.
