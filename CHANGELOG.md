# Changelog

## Unreleased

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
