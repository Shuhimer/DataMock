# Development and verification

English · [한국어](ko/development.md)

Run the harness from the project root. Browser tests use the production frontend build and port 8000 by default.

| Command after `python scripts/harness.py` | Purpose |
|---|---|
| bootstrap | Create the virtual environment, install locked dependencies, build the UI, and install Chromium if needed |
| doctor | Inspect runtimes and dependencies |
| serve | Run the UI and API together |
| check backend | Run pytest |
| check frontend | Type-check, build with Vite, and run Playwright |
| check full | Run both suites |
| smoke | Check health, preview, generation, download, and deletion |
| benchmark | Generate and read back Parquet at the two smaller sizes |
| benchmark --all | Measure all four sizes through 10 million rows |

For frontend development, run FastAPI and start `npm run dev` from `frontend/`. Vite proxies API requests to port 8000. Verify the final production build served by FastAPI.

On Linux, the harness detects system Chromium, then the newest Chromium under `PLAYWRIGHT_BROWSERS_PATH`, and only downloads a browser when neither exists. Set `CHROMIUM_PATH` to select another executable. GitHub Actions installs the required browser system dependencies. Screenshots and Playwright results go in `.artifacts/`. The workflow runs CI on pushes and pull requests.

For a managed build proxy, point `DATAMOCK_BUILD_CA` at the public CA certificate bundle. Compose passes it to the build as a BuildKit secret. Without it, Compose passes an empty placeholder that the build ignores:

```sh
DATAMOCK_BUILD_CA=/etc/ssl/certs/ca-certificates.crt docker compose up -d --build --wait
```

Retaining all CSV and Parquet benchmark outputs requires several GB. Keep generated files and logs out of source control.

## Languages

Use English for source comments, documentation at canonical paths, and stable schema identifiers. UI text uses English keys with Korean and Japanese catalogs under `frontend/src/locales/`. When changing the user guide, update all three Markdown editions. The application bundles these guides for offline use. Keep interface language independent of the dataset locale and seed.
