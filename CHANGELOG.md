# Changelog

## Unreleased

- Benchmark three real templates and isolated text rules in fresh processes. [Measurements](docs/benchmark.md) include CSV and Parquet readback.
- Restore unexpired exports and MCP retries on the same volume. Interrupted jobs fail. Legacy outputs without metadata remain unavailable.
- Reserve estimated disk space before queuing. Report HTTP 507 on insufficient space and expose free bytes in standalone health checks.
- Ship Employee with `vector-v2`. Its 100,000-row Snappy Parquet median reached 181,197 rows/s on the measured host. Existing schemas default to `classic-v1`. [Migration guide](docs/user-guide.md#text-engine-and-export-recovery).
- Split the React workspace into a state hook, navigation, schema designer and dialogs. Preserve private sessions, undo, saved drafts and the existing Playwright scenarios.


- Pass an optional build CA bundle (`DATAMOCK_BUILD_CA`) through Docker Compose so builds behind TLS-intercepting proxies succeed.
- Let the harness use a preinstalled Playwright Chromium from `PLAYWRIGHT_BROWSERS_PATH` instead of downloading one.

- Support private identity, organizational directory, and per-user workspace storage adapters through an app factory.

- Add an optional model-assisted schema editor with proposal review, generated previews, and undo.
- Expose templates, validation, previews, and export jobs to authenticated MCP clients.

- Provide English, Korean, and Japanese interfaces, offline user guides, and data locales.
- Select the initial UI language from browser preferences and remember explicit overrides.
- Preserve blank XLSX rows and columns and report cells that exceed the Excel text limit.

## 1.0.0

- Version 1 schemas and a synthetic data engine with independent random streams
- Three template libraries, English and Korean editing, sample statistics, and charts
- Six file formats, single-process job management, and streaming writers
- Docker Compose deployment, development harness, pytest and Playwright suites, and benchmarks
