# DataMock

English · [한국어](README.ko.md) · [日本語](README.ja.md)

Design a schema in your browser, inspect a sample, and export synthetic test data. A single local FastAPI process serves the React interface and runs generation jobs. Once installed, DataMock works offline without an account.

## Run with Docker

Install Docker Desktop or Docker Engine with Compose. From the project directory, run:

```sh
docker compose up -d --build --wait
```

Open **http://localhost:8000**. The first build needs internet access. Use `docker compose down` to stop the application and `docker compose up -d` to start it again.

To transfer a built image to an offline machine, use `docker save` and `docker load`. If you have the Linux/AMD64 image archive tagged `data-mock-datamock`, run:

```sh
docker load -i datamock-linux-amd64.tar.gz
docker run --rm -p 127.0.0.1:8000:8000 data-mock-datamock
```

Open the same address and press Ctrl+C in the terminal to stop the container. Downloaded schemas and datasets stay in your browser's download directory.

## Generate your first dataset

1. Choose **Manufacturing → Process Measurement**.
2. Open **Edit settings** and choose the row count, random seed, and data locale.
3. Click a column name to configure its generator, distribution parameters, formula, or null ratio. Select **Apply changes**.
4. Open **Data Preview** to sort and filter the sample and inspect its distribution.
5. Under **Generate & Export**, choose a format, click **Generate file**, then **Download file**.
6. Use **Save schema** to keep the settings as JSON. Use **Import schema** to reproduce the dataset.

The interface supports English, Korean, and Japanese. On your first visit, it uses the first supported language in your browser preferences and defaults to English. The language selector saves an explicit choice for later visits. **Data locale** separately controls generated values such as names and addresses.

## Features

- 25 data types, 11 probability distributions, localized Faker data, formulas, and column references
- 16 editable business, analysis, and manufacturing templates
- Reproducible seeds, nulls, outliers, duplicate rows, shuffling, and uniqueness checks
- Up to 1,000 preview rows, a virtualized table, sample statistics, and five chart types
- CSV, TSV, JSON, JSON Lines, Parquet, and XLSX export with progress reporting, cancellation, and file deletion

## Development

Use Python 3.12 or later, Node.js 24, and npm. Run these commands from the project root:

```sh
python scripts/harness.py bootstrap
python scripts/harness.py doctor
python scripts/harness.py check full
python scripts/harness.py smoke
python scripts/harness.py serve
```

The running application exposes interactive API documentation at `/docs`, its OpenAPI specification at `/openapi.json`, and the dataset schema at `/api/v1/schema`. The image includes the interface, icons, charts, and user guide.

## Configuration and repository layout

Copy `.env.example` to `.env` to configure Compose. Defaults are port 8000 on the loopback interface, 10 million rows per job, two concurrent jobs, and 3,600 seconds of file retention. Local artifacts go in `.artifacts/`. Compose stores generated files in a named volume under `.artifacts/jobs/`.

| Directory | Contents |
|---|---|
| `backend/app/`, `backend/tests/` | REST API, schema validation, generation, expressions, streaming writers, jobs, and tests |
| `frontend/src/`, `frontend/tests/` | React workspace, translations, and Playwright tests |
| `templates/` | Versioned JSON templates |
| `harness/`, `scripts/` | Development commands, fixtures, and benchmarks |
| `docs/`, `.github/workflows/` | Guides, measurements, and CI |

[User guide](docs/user-guide.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Benchmarks](docs/benchmark.md)
