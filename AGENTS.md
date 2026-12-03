# DataMock development guidelines

## Purpose and entry points

Keep the offline synthetic test data generator small and self-contained. The GUI uses React, TypeScript, Vite, Tailwind, TanStack Table and Virtual, ECharts, and Zod. Python 3.12, FastAPI, Pydantic, NumPy, Faker, Polars, PyArrow, and XlsxWriter run generation and export in one process.

- `backend/app/main.py` serves the API and static files.
- `schema.py` and `catalog.py` define the contract, default parameters, and compatible rules.
- `expressions.py`, `engine.py`, `exporter.py`, and `jobs.py` handle formulas, data pages, streaming output, and job state.
- `operations.py` shares generation operations across REST, the schema assistant, and the MCP server. Keep model calls in `assistant.py` and require explicit GUI approval before applying a proposal.
- `frontend/src/main.tsx` opens the workspace. Editors, Preview, and Export implement the three workflows.
- Store versioned JSON templates in `templates/` and small test inputs in `harness/fixtures/`.
- Use `scripts/harness.py` for setup, execution, and verification. Keep outputs in `.artifacts/`.

## Development rules

Preserve compatibility with existing schema files. Document a version and migration path for incompatible changes. Treat JSON as data. Expressions must never use eval, exec, or dynamic imports. Keep network calls, databases, external AI services, and full-dataset memory allocation out of generation. Check job state and remaining files on initialization, retries, and cancellation. Validate every job with Pydantic. When adding a rule, check type compatibility, GUI parameters, quality processing order, dependencies, and reproducibility together.

Write code comments and canonical documentation in English. Maintain localized interface strings and user guides for supported languages. Keep schema identifiers and user-provided values stable across language switches.

## Completion criteria

1. Verify setup with harness bootstrap and doctor.
2. Run check full and smoke. Inspect desktop and mobile screenshots for navigation, overflow, legibility, and keyboard behavior.
3. For generation changes, run benchmark and read back at least 100,000 rows × 20 columns. Use benchmark --all for larger sizes.
4. Verify the Compose build and health endpoint. Record failures and outstanding checks.
5. Exercise the real API and download flow. Keep simulated responses, unfinished controls, speculative performance claims, and generated files out of the release.
