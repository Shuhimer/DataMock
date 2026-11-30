# Benchmarks

English · [한국어](ko/benchmark.md)

Measurements used Codex Cloud Linux x86-64, Python 3.12.14, seed 42, and normally distributed numeric columns rounded to two decimal places. Each size ran in a fresh process. Timing ends when the writer closes the file. The benchmark then reads the entire file and checks its row and column counts. Parquet uses Snappy and 8,192-row groups. CSV uses UTF-8 with headers.

| Format | Rows × columns | Total s | Generation s | Writing s | Rows/s | Peak RSS MiB | File MiB | Cancel ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| CSV | 10,000 × 10 | 0.052 | 0.023 | 0.029 | 190,513 | 121.6 | 0.57 | 1.89 |
| CSV | 100,000 × 20 | 0.991 | 0.333 | 0.658 | 100,866 | 123.7 | 11.35 | 3.73 |
| CSV | 1,000,000 × 20 | 9.273 | 3.052 | 6.221 | 107,839 | 121.7 | 113.49 | 3.60 |
| CSV | 10,000,000 × 20 | 95.971 | 31.773 | 64.198 | 104,198 | 123.1 | 1134.87 | 11.62 |
| Parquet | 10,000 × 10 | 0.033 | 0.026 | 0.007 | 307,278 | 138.4 | 0.36 | 2.36 |
| Parquet | 100,000 × 20 | 0.470 | 0.331 | 0.139 | 212,741 | 135.9 | 6.61 | 4.16 |
| Parquet | 1,000,000 × 20 | 4.541 | 3.095 | 1.446 | 220,214 | 138.2 | 65.57 | 4.88 |
| Parquet | 10,000,000 × 20 | 48.114 | 32.653 | 15.461 | 207,841 | 175.1 | 655.55 | 4.58 |

Generation time covers the production of logical pages. Writing time is the remainder, including serialization, compression, opening, and closing. Peak RSS is the operating system's process high-water mark immediately after export. Cancellation is measured in a separate run from the signal after the first page write until the worker exits and deletes the partial file. HTTP polling and rendering latency are outside that interval.

Each combination was measured once. Some development checks ran concurrently on the host. Faker addresses, long strings, complex expressions, and concurrent jobs need separate measurements. Raw files and measurements go in `.artifacts/benchmark/`.

## Reproduce the measurements

```sh
python scripts/harness.py benchmark --all
.venv/bin/python scripts/benchmark.py --all --format CSV
.venv/bin/python scripts/benchmark.py --rows 100000 --columns 20 --format Parquet
```
