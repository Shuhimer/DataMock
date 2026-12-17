# AI Assistant and MCP clients

Both integrations are optional. The GUI, preview, and export engine work without a model or an integration token. MCP clients bring their own reasoning model. The in-app assistant calls an OpenAI-compatible chat completions endpoint configured by the operator.

## Configure the in-app assistant

Copy `.env.example` to `.env`. Set the base URL (including the provider's API prefix), model identifier, and an optional API key. For example, if a local tool-calling model serves port 8088:

```dotenv
DATAMOCK_MODEL_URL=http://127.0.0.1:8088/v1
DATAMOCK_MODEL=my-local-model
DATAMOCK_MODEL_KEY=
```

These example addresses assume DataMock runs directly on the same machine as the model. Inside Docker, use a model service name on a shared network or a host gateway reachable from the container. On Docker Desktop, for example, the host gateway is `host.docker.internal`. Keep credentials in the server environment. Restart the server or run `docker compose up -d --build` after changing Compose settings.

Open **AI Assistant**, describe the dataset in your interface language, and review the proposed changes. The assistant can read templates and request clarification. A candidate must pass the schema contract and generate a real preview before it can be applied. Review the changed fields and sample plot, choose **Apply proposal**, then use **Generate & Export**. Reopen the assistant to undo the last proposal before another edit. The conversation is local to the open dialog. The app checks the original schema before applying, including changes saved in another tab.

The configured model receives the request, recent conversation, schema (including column names, formulas, and generator constants), and generator metadata. Sample rows and export files are generated locally. For fully offline use, configure a local model. Model suggestions may vary across runs. Save the reviewed JSON schema and seed to reproduce a dataset. A request is limited to four model turns, up to three tool calls per turn, and a 60-second deadline.

REST clients can inspect `GET /api/v1/agent/status` and post `{dataset, message, language, history}` to `/api/v1/agent/chat`. A reply contains a message and either a normalized candidate with its preview or a null candidate. An unavailable model returns HTTP 502 or 504. Missing configuration returns 503.

## Connect Codex or another MCP client

1. Generate a random integration secret locally, for example with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Set it as `DATAMOCK_MCP_TOKEN` in the server environment and restart. Store the same value in the environment of the client process.
2. Open **AI Assistant → Connect an MCP client** and copy the configuration. DataMock fills in the current service origin. For a local Compose installation, the Codex entry is:

   ```toml
   [mcp_servers.datamock]
   url = "http://127.0.0.1:8000/api/mcp"
   bearer_token_env_var = "DATAMOCK_MCP_TOKEN"
   ```

3. Initialize a Streamable HTTP connection, discover tools, and call `list_templates`. The endpoint requires a Bearer token even on localhost. It is disabled until configured.
4. For example, request the **Sales Transaction** template, preview 10 rows, then start a CSV export. Poll the job and fetch the relative download path from the same origin using the same Authorization header.

| Tool | Input and result |
|---|---|
| get_catalog | Types, valid generators, parameter defaults and the dataset JSON Schema |
| list_templates / get_template | Available names and groups / full schema for an exact name |
| validate_schema | A dataset, validated and normalized |
| preview_dataset | A dataset and optional limit (1–1,000), returning sample rows, outliers and statistics |
| start_export | A dataset and client-generated UUID request_id, returning a job ID |
| get_export_status / cancel_export | Integration job ID, returning current status |
| get_download_info | Completed integration job ID, returning filename, format and relative download path |

Use a new request ID for each intended export. Retrying the same ID and dataset returns the original job while its record is retained. Reusing it with different settings returns a tool error. Integration jobs share the application's concurrency, row, cancellation and retention limits. REST status, download, cancel, and delete operations for those jobs require the integration token. Binary files are downloaded over HTTP. Job records and retry mappings survive restarts on the same volume and expire together. A retry of an interrupted job returns its Failed status. Use a new UUID to regenerate it. If the tool reports `INSUFFICIENT_DISK_SPACE`, remove old exports or request fewer rows.

This release targets one trusted local user. Existing GUI REST routes remain local, including the assistant endpoint. A shared MCP token identifies one integration trust boundary. Keep the service bound to loopback; for another machine, use a trusted tunnel to the local endpoint. Publishing the whole API requires access control and TLS at the deployment boundary.

## Verification

`python scripts/harness.py check full` includes an official MCP SDK client against a real HTTP server. To exercise the model-dependent browser flow, run the suite with `DATAMOCK_LIVE_MODEL_TEST=1` and an operator-configured tool-calling model. Select an unused `DATAMOCK_TEST_PORT` when testing a new build alongside another running instance.
