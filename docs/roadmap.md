# Roadmap

English · [한국어](ko/roadmap.md) · [Detailed implementation plan](implementation-plan.md)

This roadmap follows a review of the 1.0 code base in December 2026. Items are ordered by impact on users. Each item lists the evidence, the intended change, and how completion is verified. Completed items move to the changelog.

## 1. Measure realistic templates

**Evidence.** `scripts/benchmark.py` generates only normally distributed `Float` columns, so the published rates (about 210,000 rows/s for Parquet) describe the fastest path. One measurement of every bundled template at 100,000 rows to Parquet (cloud Linux container, Python 3.13, single run) showed:

| Template group | Rules | Rows/s |
|---|---|---:|
| Numeric and formula templates (Inventory, Wafer Measurement, Regression, …) | Normal, Poisson, Formula, Prefix / Suffix | 160,000–860,000 |
| Product | Includes one Faker Provider column | about 90,000 |
| Employee | Four Faker Provider columns | about 9,000 |
| Customer | Faker Provider columns | about 7,000 |

At these rates the default Employee template needs about 18 minutes for 10 million rows.

**Change.** Add the Employee, Customer, and Process Measurement templates to the benchmark, record rates by rule in `docs/benchmark.md`, and state which column kinds the headline numbers cover.

**Done when.** `benchmark --all` reports template results, and the benchmark guides in every language show them.

## 2. Faster text generation

**Evidence.** `backend/app/engine.py` calls Faker once per value in a Python loop for `Faker Provider`, `Pattern`, and random `String` columns. Jobs run in a `ThreadPoolExecutor`, so two concurrent CPU-bound jobs share one interpreter lock and do not run in parallel.

**Change.** Evaluate these options in order:

1. Build a per-page pool of Faker values and draw from it with NumPy indices from the column's random stream.
2. Run generation in worker processes instead of threads.

Determinism is a compatibility requirement. A fixed seed must keep producing identical output across runs and page boundaries. If option 1 changes the values a seed produces, document it as an incompatible change with a version and migration note, as `AGENTS.md` requires.

**Done when.** The Employee template reaches at least 100,000 rows/s, and tests confirm identical output for repeated runs with the same seed and paging.

## 3. Durable job state

**Evidence.** `backend/app/jobs.py` keeps job state in memory. After a restart, completed files remain on disk but cannot be downloaded and are removed only after the TTL.

**Change.** Write a small JSON state file next to each result. On startup, restore completed jobs within the TTL and mark interrupted jobs as failed. Remove `.part` files as today.

**Done when.** A test restarts the job manager and downloads a file completed before the restart. The README note that restarts invalidate job IDs is removed.

## 4. Disk space checks

**Evidence.** Jobs start without checking free space. A 10-million-row CSV is about 1.1 GB, two jobs can run at once, and results are kept for an hour by default. A full disk is reported only when the write fails, possibly minutes later.

**Change.** Estimate the output size from the column types and row count before accepting a job, and reject it with a clear error when free space is insufficient. Report free space for the artifacts directory in the health response.

**Done when.** Tests cover the rejection path, and the health response includes the free-space field.

## 5. Split the workspace component

**Evidence.** `frontend/src/main.tsx` has 893 lines and 22 `useState` hooks. Other modules stay under 420 lines.

**Change.** Move dataset, template, import, and save state into a dedicated module or hook. Keep the visible behavior unchanged.

**Done when.** `check full` passes without test changes, and no module exceeds about 400 lines.

## Maintenance

- Replace the deprecated `httpx`-based `TestClient` usage when updating dependencies.
- The 622 kB Preview chunk is already lazy-loaded and limited to the ECharts parts in use. No action is planned.
