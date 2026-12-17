# Architecture

English · [한국어](ko/architecture.md)

FastAPI validates requests with Pydantic and sends the schema to the generation engine. The engine produces pages in dependency order for either sample analysis or a streaming file writer. A bounded thread pool handles file jobs. One server process maintains an in-memory index of versioned JSON job records on the output volume.

The browser can compute statistics for the filtered sample, while the server returns statistics for the full sample. Filtering does not alter the export schema.

## Schema contract

The Dataset model in `backend/app/schema.py` defines version 1 JSON. It includes the name, description, row count, seed, data locale, columns, generator parameters, quality rules, and export settings. Validation derives dependencies from expressions and references. The API supplies generator defaults and the list of rules for each type. The frontend validates imports on the server and reads the normalized response with Zod.

## Reproducibility

NumPy generators use the dataset seed, a hash of the column name, and a fixed logical page number. Each page contains up to 1,024 rows. Faker also receives a column- and page-specific seed. With identical settings and engine and dependency versions, a preview matches the first logical rows of an export when row shuffling is disabled. Adding an independent column preserves the others' random streams. File buffers and Parquet row groups can vary independently of logical pages. Compression and file metadata can change the resulting bytes.

## Generation order

1. Resolve dependencies and topologically sort the columns. Reject unknown names and cycles.
2. Generate each column. References read upstream values after quality adjustments.
3. Clip numeric bounds. For a selected outlier, add the greater of 10 or five times the absolute value. Apply rounding and decimal precision.
4. Apply an independent null mask and remove outlier flags from null cells. Both configured ratios are sampling probabilities.
5. Generate the requested number of rows minus `floor(rows × duplicate_ratio)` source rows. Repeat deterministic source indices to reach the requested total. Generators can also produce natural duplicates.
6. When shuffle is enabled, permute pages and reorder rows inside each page. This algorithm samples a subset of all possible row permutations.

The expression interpreter compiles allowlisted AST nodes for arithmetic, comparisons, conditionals, string concatenation, date offsets, and null handling. It rejects attribute access, dynamic function calls, indexing, and arbitrary Python code.

## Jobs and API

Jobs progress from Pending to Running and then Completed, Failed, or Cancelled. Writers rename finished files atomically and remove partial files on failure or cancellation. Workers check for cancellation at page boundaries. The client polls job status over HTTP. Startup restores unexpired completed jobs with matching file sizes, access mode, owner and MCP retry information. Interrupted jobs become Failed. Legacy files without metadata cannot be downloaded. Startup cleanup removes partial files, and a periodic sweep expires old files and job records. Run one Uvicorn worker.

| Path under `/api/v1` | Method | Purpose |
|---|---|---|
| /health, /types, /generators, /templates, /schema | GET | Health and metadata |
| /validate | POST | Validate and normalize a schema |
| /preview, /statistics | POST | Return sample rows or statistics with a limit of 1–1,000 |
| /jobs | POST | Start an export |
| /jobs/{id} | GET, DELETE | Query status or delete a finished job and its file |
| /jobs/{id}/cancel | POST | Request cancellation |
| /jobs/{id}/download | GET | Download the finished file |

## Private hosts

The app factory wires optional identity, directory, and workspace adapters into request handlers. Every host owns its job registry. Private browser jobs carry the authenticated owner's ID and optional organizational metadata. The generation engine receives only the dataset schema. The shared frontend reads capabilities from the session endpoint. [Private host setup and adapter contracts](private-deployment.md)

| Path under `/api/v1` | Method | Purpose |
|---|---|---|
| /session | GET | Identify the current user and available private features |
| /directory/departments | GET | List visible children of a department |
| /directory | GET | Search visible users by query and department ID |
| /workspace | GET, PUT | Load or save the owner's versioned workspace |

## Storage admission

A lock protects the capacity check and job reservation. The estimate includes 64 KiB per export, 20% variable overhead, format-specific widths, bounded Faker samples and XLSX temporary space. It reserves uncompressed Parquet sizes and leaves 16 MiB free per volume. Written bytes reduce outstanding reservations. HTTP 507 carries `INSUFFICIENT_DISK_SPACE`. Health reports physical `free_bytes` before reservations, or null in private mode or on probe failure. If probing fails, submission continues with a server warning. External writers and variable formula lengths may still exhaust storage. Keep one instance per volume.
