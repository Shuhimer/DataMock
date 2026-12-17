# Implementation plan for the 1.0 roadmap

English · [한국어](ko/implementation-plan.md) · [Roadmap](roadmap.md)

This is the original plan based on `c8b05b3`. See the [changelog](../CHANGELOG.md) and [measurements](benchmark.md) for all five outcomes. The implementation draws Faker dictionary components to limit repetition and retains the thread pool because the single-job target was met.

| Order | Roadmap item | Dependency and decision |
|---|---|---|
| 1 | §1 Benchmarks | Establish a repeatable baseline before changing the engine. |
| 2 | §3 Job recovery | Freeze the recovery and ownership rules before changing worker execution. |
| 3 | §4 Disk capacity | Reuse step 2's terminal states and cleanup paths. |
| 4 | §2 Text performance | Compare against step 1 and pass steps 2–3 before activating new workers. |
| 5 | §5 Workspace | Can run independently once browser behavior is captured. |

## 1. Establish representative benchmarks

1. Extend `scripts/benchmark.py` to load Employee, Customer and Process Measurement through `operations.template`. Override only row count, seed and output format. Keep the existing numeric sizes and quick CI command. Add the three 100,000-row cases to `python scripts/harness.py benchmark --all`. Forward proposed `--template`, `--format` and `--repeat` options through `scripts/harness.py`.
2. Run CSV and Snappy Parquet separately with seed 42, one warm-up and three measured fresh processes per case. Record median and range, CPU allocation, Python and dependency versions, commit, normalized schema hash, locale, column count and rule mix. Use a separate output path per run under `.artifacts/benchmark/`. Remove large trial files after readback unless explicitly retained.
3. Keep generation time, writer time, total throughput, peak RSS, bytes and cancellation latency. Count cancellation only if an active writer observes the signal. Read back all rows in batches and compare initial values with the preview and rows around 1,024 with engine output. Use matched single-rule runs to attribute costs to Faker, Pattern and String. Label mixed-template figures as end-to-end measurements.

**Acceptance.** Verify all six template/format pairs and the existing 100,000 × 20 numeric case. Publish the commands, conditions and raw result identifiers in the English and Korean benchmark guides. Label extrapolations explicitly. Rollback keeps the original numeric command and historical results.

## 2. Restore jobs without changing access rights

Implement persistence in `backend/app/jobs.py` and a small metadata module. Call recovery once from the lifespan in `main.py` before enabling requests. Keep REST and `mcp_server.py` on the same job manager.

- Write a versioned JSON record with job ID, status, timestamps, total and completed rows, display filename, result size, owner, access mode, selected user, MCP request ID and fingerprint. Exclude credentials, raw schemas and row data. Derive paths from validated job IDs. Recreate locks and events in memory.
- Write temporary metadata in the same directory, flush, sync and atomically replace. Persist Pending before acknowledging the request. Record Running at worker start. Close and rename the result from `.part` to `.ready`, then commit Completed before exposing downloads. Serialize cancel, publish and delete under the job lock. Clean up on submission failure.

| Startup condition | Expected result |
|---|---|
| Completed, matching file, within TTL | Restore with original expiry and authorization. |
| Pending or Running, even with a ready file | Mark interrupted as Failed, remove unpublished data and release the slot. |
| Missing or mismatched completed file | Return a failed state and deny download. |
| Invalid metadata, unknown version, legacy orphan or incompatible identity mode | Deny access, log a reason and isolate the record. Expire owned artifacts under the documented retention policy. |
| Expired or explicitly deleted | Remove the record, file and retry mapping. Repeated cleanup must be safe. |

**Acceptance.** Restart with a fresh app and the same directory in `test_export.py`, `test_deployment.py` and `test_integrations.py`. Verify file contents, cross-user denial, required Bearer authentication, identical retry IDs and conflicting payloads. Inject interruption between each publish step. Test expiry, deletion and two consecutive restarts. Update all restart guidance only after these pass. For rollback, drain jobs, preserve the volume and isolate metadata from legacy startup cleanup.

## 3. Check capacity before accepting exports

1. Add an estimator beside `exporter.py`. Use rows, encoded widths, quoting, separators, headers, JSON keys, null text and format overhead. Sample bounded variable-width columns with an isolated RNG. Include XLSX temporary storage on its actual volume. Start with uncompressed estimates for Parquet. Compare estimates with observed peak usage across all six formats and document the safety margin and overestimates.
2. In `Jobs.start`, resolve retries first. Under the admission lock, read `shutil.disk_usage(self.files).free`, subtract outstanding reservations and the safety margin, then reserve the estimate before submission. Deduct bytes already written from each reservation. Release on submission failure, completion, cancellation or failure. Rebuild from live jobs after recovery.
3. Map insufficient space to HTTP 507 before the existing 429 handler. Return a stable error code in REST and MCP. Show a localized recovery action in `Export.tsx` and `locales/` for English, Korean and Japanese. Preserve the health status and add `free_bytes` to `GET /api/v1/health`. Return null if unavailable or hidden by deployment policy. Omit filesystem paths. Handle mid-write ENOSPC by failing the job and removing partial files.

**Acceptance.** Simulate exact fit, one byte short, failed probes, concurrent requests competing for one slot of disk space, retries and external disk consumption. A rejected job leaves no files or reservations. On probe failure, allow submission with a warning and retain write-time checks. If estimates block valid workloads, revert admission to warnings while retaining cleanup.

## 4. Accelerate text generation while preserving seeded data

1. Profile `engine.py` and `exporter.py` separately. Before changes, capture small reference fixtures for Faker Provider, Pattern and random String at rows 1,023–1,025 using seed 42 in each supported locale. Compare preview prefixes, full output and writer batches of 1,024 and 8,192 rows. Keep logical pages fixed at 1,024. Include nulls, duplicates, shuffle, unique values and dependent formulas.
2. Prototype per-page Faker pools with column-specific RNGs. Measure distinct values, frequency changes and collisions against the baseline. Bypass pooling for unique columns. If values change, keep the original path for existing schemas and require an explicit version choice, migration guide and compatibility tests before shipping the new mode. Discard the prototype if it undermines data quality.
3. If needed, compare threads and worker processes with one and two simultaneous jobs. The parent retains ownership, reservations, status and publication. Workers write partial files, check cancellation between pages and send bounded progress messages. Test worker crashes, cancellation, shutdown and aggregate peak RSS. Report single-job latency separately from combined throughput.

**Acceptance.** Use step 1's environment and protocol. Target a median of at least 100,000 rows/s for one 100,000-row Employee export to Snappy Parquet, including file close. Verify logical values across repeated runs. Publish Customer and numeric controls alongside it. If the target is missed, keep the item open and retain the compatible implementation.

## 5. Split the workspace in reviewable steps

1. Capture desktop and mobile behavior in all three languages. Record dataset edits, undo, template selection, JSON import and save, assistant approval, user selection, preview, export and dialog focus restoration.
2. Extract dataset transitions and revision handling from `frontend/src/main.tsx` into `useWorkspace.ts`. Move template, import and save operations behind typed callbacks. Keep local storage keys, private session isolation and stale response checks intact. Separate navigation and dialogs next, keeping the workspace as the single owner of shared state.

**Acceptance.** Run the unchanged Playwright suite and `check full`. Compare screenshots, keyboard order, focus, narrow-screen overflow and saved schemas. Keep each module near or below 400 lines. Revert individual extractions on regression. Keep styling changes separate.

## Release verification

- Run `python scripts/harness.py` with `bootstrap`, `doctor`, `check full`, `smoke`, `benchmark` and `benchmark --all` in order. Record command, commit, environment, outcomes and skipped cases under `.artifacts/`. Keep generated evidence out of Git.
- Build and start with `docker compose up --build -d`. Check health, export a file, restart with the same volume, download it using the original ID, verify contents and delete it. Repeat the retry and access checks via MCP and REST.
- Update README, architecture, deployment and user guides in their supported languages. Move verified items to CHANGELOG with measured results and remaining limits. Handle the TestClient deprecation in a separate dependency update. Leave the lazy-loaded ECharts bundle unchanged.
