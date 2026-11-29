import csv
import json
from contextlib import ExitStack
from datetime import date, datetime
from decimal import Decimal
import pyarrow as pa
import pyarrow.parquet as pq
import xlsxwriter
from .engine import pages

EXT = {
    "CSV": "csv",
    "TSV": "tsv",
    "JSON": "json",
    "JSON Lines": "jsonl",
    "Parquet": "parquet",
    "Excel XLSX": "xlsx",
}


def safe_cell(v):
    if isinstance(v, str) and (
        v.startswith(("\t", "\r", "\n")) or v.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return "'" + v
    return v


def export_check(ds):
    if ds.export.format == "Excel XLSX" and (
        ds.rows + int(ds.export.header) > 1048576 or len(ds.columns) > 16384
    ):
        raise ValueError("Excel worksheet limit exceeded. Use CSV or Parquet.")


def write_file(
    ds, path, progress=lambda n: None, cancel=lambda: False, batch_size=8192
):
    export_check(ds)
    opt = ds.export
    fmt = opt.format
    names = [c.name for c in ds.columns]
    types = {
        "Integer": pa.int64(),
        "Float": pa.float64(),
        "Decimal": pa.float64(),
        "Boolean": pa.bool_(),
        "Date": pa.date32(),
        "Datetime": pa.timestamp("us"),
        "Time": pa.time64("us"),
    }
    schema = pa.schema(
        [
            (
                c.name,
                pa.decimal128(38, c.precision)
                if c.type == "Decimal"
                else types.get(c.type, pa.string()),
            )
            for c in ds.columns
        ]
    )
    done = 0
    with ExitStack() as stack:
        if fmt == "Parquet":
            writer = stack.enter_context(
                pq.ParquetWriter(path, schema, compression=opt.compression)
            )
            buffered = []
            buffered_rows = 0
        elif fmt == "Excel XLSX":
            book = stack.enter_context(
                xlsxwriter.Workbook(
                    str(path),
                    {
                        "constant_memory": True,
                        "strings_to_formulas": False,
                        "strings_to_urls": False,
                        "tmpdir": str(path.parent),
                    },
                )
            )
            sheet = book.add_worksheet()
            # XlsxWriter retains blank cells when they have an explicit format.
            cell_format = book.add_format()
            if opt.header:
                sheet.write_row(0, 0, names)
        else:
            stream = stack.enter_context(
                path.open(
                    "w",
                    newline="",
                    encoding=opt.encoding if fmt in ("CSV", "TSV") else "utf-8",
                )
            )
            if fmt in ("CSV", "TSV"):
                writer = csv.writer(
                    stream, delimiter=opt.delimiter if fmt == "CSV" else "\t"
                )
                if opt.header:
                    writer.writerow(names)
            if fmt == "JSON":
                stream.write("[")
        for data, _ in pages(ds):
            if cancel():
                raise InterruptedError("Cancelled")
            n = len(next(iter(data.values())))
            for c in ds.columns:
                if c.type == "Decimal" and fmt == "Parquet":
                    data[c.name] = [
                        Decimal(str(v)) if v is not None else None for v in data[c.name]
                    ]
                if c.type not in ("Date", "Datetime", "Time"):
                    continue
                from datetime import time

                parser = {
                    "Date": date.fromisoformat,
                    "Datetime": datetime.fromisoformat,
                    "Time": time.fromisoformat,
                }[c.type]
                if fmt == "Parquet":
                    data[c.name] = [parser(v) if v else None for v in data[c.name]]
                elif c.type != "Time":
                    pattern = (
                        opt.date_format if c.type == "Date" else opt.datetime_format
                    )
                    data[c.name] = [
                        parser(v).strftime(pattern) if v else None for v in data[c.name]
                    ]
            if fmt == "Parquet":
                buffered.append(pa.Table.from_pydict(data, schema=schema))
                buffered_rows += n
                if buffered_rows >= batch_size:
                    writer.write_table(pa.concat_tables(buffered))
                    buffered, buffered_rows = [], 0
            else:
                for i, row in enumerate(zip(*data.values())):
                    if fmt in ("JSON", "JSON Lines"):
                        if fmt == "JSON" and (done or i):
                            stream.write(",")
                        stream.write(
                            json.dumps(
                                dict(zip(names, row)),
                                ensure_ascii=False,
                                allow_nan=False,
                            )
                        )
                        if fmt == "JSON Lines":
                            stream.write("\n")
                    else:
                        cells = [opt.null if v is None else v for v in row]
                        if fmt == "Excel XLSX":
                            excel_row = done + i + int(opt.header)
                            result = sheet.write_row(excel_row, 0, cells, cell_format)
                            if result == -2:
                                column = next(
                                    name
                                    for name, cell in zip(names, cells)
                                    if isinstance(cell, str) and len(cell) > 32767
                                )
                                raise ValueError(
                                    f"Excel row {excel_row + 1}, column {column}: text exceeds "
                                    "the 32,767-character cell limit. Use CSV or Parquet."
                                )
                            if result != 0:
                                raise ValueError(
                                    f"Unable to write Excel row {excel_row + 1}"
                                )
                        else:
                            writer.writerow(map(safe_cell, cells))
            done += n
            progress(done)
        if fmt == "Parquet" and buffered:
            writer.write_table(pa.concat_tables(buffered))
        if fmt == "JSON":
            stream.write("]")
    return done
