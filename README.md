# DataMock

[한국어](README.ko.md) · [日本語](README.ja.md)

DataMock is a local synthetic data generator for developers and data teams. Use it to test an ETL pipeline with missing values, check whether a validator catches outliers, or load-test an import with millions of rows. You define the schema in a browser and can repeat the test with the same seed. Generation runs offline and requires no account.

[Installation](#run-with-docker) · [Architecture](docs/architecture.md) · [User guide](docs/user-guide.md) · [한국어 사용 가이드](docs/ko/user-guide.md) · [Benchmarks](docs/benchmark.md)

![DataMock Schema Designer showing the Process Measurement template with 12 columns, 1,000 rows, seed 42, and per-column generation rules.](docs/images/schema-designer.png)

## From schema to test file

The **Process Measurement** template illustrates how columns can depend on one another. It samples temperature from a normal distribution with a mean of 180 and a standard deviation of 4, then calculates thickness from both temperature and pressure.

| In the workspace | What you can do |
|---|---|
| **Schema Designer** | Set `thickness = temperature * 0.1 + pressure * 0.3`. Add outliers to temperature to see their effect downstream, or add them only to thickness to simulate a measurement fault. |
| **Data Preview** | Inspect a 100-row sample. Plot temperature against thickness to check their relationship before generating the full file. |
| **Generate & Export** | Write the requested rows to CSV, TSV, JSON, JSON Lines, Parquet, or XLSX. Save the versioned JSON schema to repeat the run with the same engine and dependency versions. |

<details>
<summary>See the temperature–thickness scatter plot</summary>

![Data Preview scatter plot with temperature on the horizontal axis and calculated thickness on the vertical axis, based on 100 generated rows.](docs/images/measurement-scatter.png)

</details>

## How it works

One Docker container serves the React interface and runs a single FastAPI process. Preview and export use the same generation engine, and seeded logical pages.

```mermaid
flowchart TD
    UI["React workspace in the browser"] -->|Schema and seed| API["FastAPI and Pydantic validation"]
    UI -.-> Assistant["Optional schema assistant"]
    Assistant <--> Model["Configured tool-calling model"]
    Assistant --> Engine
    Client["External MCP client"] --> MCP["Token-protected MCP endpoint"]
    MCP --> Engine
    MCP --> Job
    API -->|Preview| Engine["Seeded generation in pages of 1,024 rows"]
    API -->|Export| Job["Background file job"]
    Job --> Engine
    Engine --> Sample["Polars sample statistics"]
    Sample -->|Rows and chart data| UI
    Engine --> Writer["Streaming file writer"]
    Writer --> File["Local file available for download"]
```

With row shuffling disabled, the preview matches the beginning of the export. The engine resolves column dependencies before generating values. Each column has its own random stream. The browser polls export progress and can cancel a running job. Completed exports survive a restart on the same volume until expiry. Interrupted jobs fail and can be submitted again. The Employee template uses the faster vector-v2 text engine. Older saved schemas retain classic-v1. [Architecture and API details](docs/architecture.md)

## AI Assistant and MCP

Describe a dataset in **AI Assistant** to review a schema diff and a generated preview before applying it. Configure an OpenAI-compatible model on the server to enable the assistant. External clients such as Codex can connect independently through **Streamable HTTP MCP** at `/api/mcp` to discover templates, validate schemas, preview data, and export files. Both paths share the local engine. [Integration setup and tool reference](docs/integrations.md)

## Run with Docker

Install Git and Docker Desktop or Docker Engine with the Compose plugin. Clone the repository and start the application:

```sh
git clone https://github.com/Shuhimer/DataMock.git
cd DataMock
```

Run:

```sh
docker compose up -d --build --wait
```

Open **http://localhost:8000**. The first build downloads dependencies and needs internet access. The running application generates data offline. Use `docker compose down` to stop the application and `docker compose up -d` to start it again.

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
4. Open **Data Preview** to sort and filter the sample and inspect its distribution and choose whether statistics cover all sampled rows or filtered rows.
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

[User guide](docs/user-guide.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md) · [Benchmarks](docs/benchmark.md) · [Roadmap](docs/roadmap.md)

## Private deployments

Connect an existing SSO, organizational directory, and workspace database from a private Python entry point. The public image and frontend can be reused across deployments. [Private deployments](docs/private-deployment.md)
