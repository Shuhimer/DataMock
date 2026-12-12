import { useEffect, useMemo, useRef, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { RefreshCw, ArrowUpDown, BarChart3, Table2 } from "lucide-react";
import * as echarts from "echarts/core";
import {
  LineChart,
  BarChart,
  BoxplotChart,
  ScatterChart,
} from "echarts/charts";
import { TooltipComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
echarts.use([
  LineChart,
  BarChart,
  BoxplotChart,
  ScatterChart,
  TooltipComponent,
  GridComponent,
  CanvasRenderer,
]);
import { api, type DS, type Preview, type Translate } from "./model";
export function Chart({ data, ds, t, filtered = false }: { data: Preview; ds: DS; t: Translate; filtered?: boolean }) {
  const numeric = ds.columns
    .filter((c) => ["Integer", "Float", "Decimal"].includes(c.type))
    .map((c) => c.name);
  const dates = ds.columns
    .filter((c) => ["Date", "Datetime", "Time"].includes(c.type))
    .map((c) => c.name);
  const [field, choose] = useState(numeric[0] ?? ds.columns[0].name),
    [kind, mode] = useState(numeric.length ? "Histogram" : "Bar"),
    [other, second] = useState(numeric[1] ?? numeric[0]),
    [date, setDate] = useState(dates[0]);
  const target = useRef<HTMLDivElement>(null),
    stat = data.statistics[field];
  const isNum = numeric.includes(field);
  useEffect(() => {
    if (!target.current || !stat) return;
    const chart = echarts.init(target.current);
    let labels: any[] = [],
      values: any[] = [],
      type = "bar";
    const nums = data.rows.map((r) => r[field]).filter((v) => v != null);
    if (kind === "Histogram" && nums.length) {
      const lo = Math.min(...nums),
        hi = Math.max(...nums),
        step = (hi - lo || 1) / 10;
      labels = Array.from({ length: 10 }, (_, i) => (lo + i * step).toFixed(1));
      values = labels.map(() => 0);
      nums.forEach((x) => values[Math.min(9, Math.floor((x - lo) / step))]++);
    } else if (kind === "Box plot") {
      type = "boxplot";
      labels = [field];
      values = [[stat.min, stat.q1, stat.median, stat.q3, stat.max]];
    } else if (kind === "Scatter") {
      type = "scatter";
      values = data.rows
        .filter((r) => r[field] != null && r[other] != null)
        .map((r) => [r[field], r[other]]);
    } else if (kind === "Time series") {
      type = "line";
      const rows = data.rows
        .filter((r) => r[date] != null)
        .sort((a, b) => String(a[date]).localeCompare(String(b[date])));
      labels = rows.map((r) => r[date]);
      values = rows.map((r) => r[field]);
    } else {
      const freq = new Map();
      nums.forEach((x) => freq.set(String(x), (freq.get(String(x)) ?? 0) + 1));
      const items = [...freq].sort((a, b) => b[1] - a[1]).slice(0, 30);
      labels = items.map((x) => x[0]);
      values = items.map((x) => x[1]);
    }
    chart.setOption({
      animation: false,
      color: ["#319675"],
      tooltip: {},
      grid: { left: 65, right: 25, top: 15, bottom: 45 },
      xAxis: { type: type === "scatter" ? "value" : "category", data: labels },
      yAxis: { type: "value" },
      series: [{ type, data: values }],
    });
    function syncColors() {
      const style = getComputedStyle(document.documentElement);
      const axisLabel = { color: style.getPropertyValue("--muted").trim() };
      const lineStyle = { color: style.getPropertyValue("--line").trim() };
      chart.setOption({
        xAxis: { axisLabel, axisLine: { lineStyle } },
        yAxis: { axisLabel, splitLine: { lineStyle } },
      });
    }
    syncColors();
    const themeObserver = new MutationObserver(syncColors);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");
    systemTheme.addEventListener("change", syncColors);
    const obs = new ResizeObserver(() => chart.resize());
    obs.observe(target.current);
    return () => {
      obs.disconnect();
      themeObserver.disconnect();
      systemTheme.removeEventListener("change", syncColors);
      chart.dispose();
    };
  }, [data, field, kind, other, date, stat]);
  return (
    <section className="panel">
      <header>
        <h2>
          <BarChart3 />
          {t("Sample statistics")}
        </h2>
      </header>
      <div className="pad">
        <p>{t(filtered ? "Statistics and charts use the filtered sample rows." : "Statistics and charts use all sample rows, including rows hidden by filters.")}</p>
        <div className="toolbar">
          <select
            aria-label={t("Statistics column")}
            value={field}
            onChange={(e) => {
              choose(e.target.value);
              mode(numeric.includes(e.target.value) ? "Histogram" : "Bar");
            }}
          >
            {ds.columns.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
          <select
            aria-label={t("Chart")}
            value={kind}
            onChange={(e) => mode(e.target.value)}
          >
            {(isNum
              ? [
                  "Histogram",
                  "Box plot",
                  ...(numeric.length > 1 ? ["Scatter"] : []),
                  ...(dates.length ? ["Time series"] : []),
                ]
              : ["Bar"]
            ).map((v) => (
              <option key={v} value={v}>
                {t(v)}
              </option>
            ))}
          </select>
          {kind === "Scatter" && (
            <select
              aria-label={t("Y column")}
              value={other}
              onChange={(e) => second(e.target.value)}
            >
              {numeric.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          )}
          {kind === "Time series" && (
            <select
              aria-label={t("Time column")}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            >
              {dates.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          )}
        </div>
        <div className="metrics">
          {Object.entries(stat ?? {})
            .filter(([k]) => k !== "frequency")
            .map(([k, v]) => (
              <span key={k}>
                {t(k)}{" "}
                <b>
                  {typeof v === "number"
                    ? Number(v.toFixed(3)).toLocaleString()
                    : String(v)}
                </b>
              </span>
            ))}
        </div>
        <div
          role="img"
          aria-label={t(kind) + " · " + field}
          ref={target}
          style={{ height: 230 }}
        />
        {stat?.frequency && (
          <details>
            <summary>{t("Category frequency")}</summary>
            <table className="sample">
              <tbody>
                {Object.entries(stat.frequency).map(([value, n]) => (
                  <tr key={value}>
                    <td>{value}</td>
                    <td>{String(n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </div>
    </section>
  );
}
const emptyRows: Preview["rows"] = [];

export function PreviewView({ ds, t }: { ds: DS; t: Translate }) {
  const [filtered, setFiltered] = useState(false);
  const [result, set] = useState<Preview | null>(null),
    [limit, count] = useState(100),
    [tick, refresh] = useState(0),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [sorting, sort] = useState<SortingState>([]);
  useEffect(() => {
    let active = true;
    wait(true);
    error("");
    api("preview?limit=" + limit, ds)
      .then((r) => {
        if (active) set(r);
      })
      .catch((e) => {
        if (active) error(String(e));
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [ds, tick, limit]);
  const cols = useMemo(
    () =>
      ds.columns.map((c) => ({
        accessorKey: c.name,
        header: c.name,
        filterFn: "includesString" as const,
      })),
    [ds],
  );
  const table = useReactTable({
    data: result?.rows ?? emptyRows,
    columns: cols,
    state: { sorting },
    onSortingChange: sort,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
  const parent = useRef<HTMLDivElement>(null),
    rows = table.getRowModel().rows;
  const virt = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parent.current,
    estimateSize: () => 34,
    overscan: 8,
  });
  const items = virt.getVirtualItems();
  const hasFilters = table.getState().columnFilters.length > 0;
  return (
    <>
      <section className="panel">
        <header>
          <h2>
            <Table2 />
            {t("Sample data")}
          </h2>
          <div className="toolbar">
            <select
              aria-label={t("Sample rows")}
              value={limit}
              onChange={(e) => count(+e.target.value)}
            >
              {[100, 250, 500, 1000].map((n) => (
                <option key={n} value={n}>
                  {n} {t("rows")}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={() => refresh(tick + 1)}>
              <RefreshCw size={15} />
              {t("Regenerate")}
            </button>
          </div>
        </header>
        {err && <p role="alert">{err}</p>}
        {busy && (
          <p className="pad" role="status">
            {t("Generating sample…")}
          </p>
        )}
        <div ref={parent} className="scrollGrid" style={{height: Math.min(360, Math.max(120, rows.length * 34 + 90))}}>
          <table className="sample">
            <thead>
              {table.getHeaderGroups().map((g) => (
                <tr key={g.id}>
                  {g.headers.map((h, i) => (
                    <th key={h.id}>
                      <button onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <ArrowUpDown size={12} />
                      </button>
                      <small>{t(ds.columns[i].type)}</small>
                      <input
                        aria-label={t("Filter") + " " + h.id}
                        placeholder={t("Filter…")}
                        value={String(h.column.getFilterValue() ?? "")}
                        onChange={(e) =>
                          h.column.setFilterValue(e.target.value)
                        }
                      />
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {!rows.length && !busy && (
                <tr>
                  <td colSpan={cols.length}>{t("No matching rows")}</td>
                </tr>
              )}
              <tr style={{ height: items[0]?.start ?? 0 }} />
              {items.map((it) => (
                <tr key={rows[it.index].id}>
                  {rows[it.index].getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={
                        cell.getValue() == null
                          ? "null"
                          : result?.outliers[rows[it.index].index]?.includes(
                                cell.column.id,
                              )
                            ? "outlier"
                            : ""
                      }
                    >
                      {String(cell.getValue() ?? "NULL")}
                    </td>
                  ))}
                </tr>
              ))}
              <tr
                style={{
                  height: virt.getTotalSize() - (items.at(-1)?.end ?? 0),
                }}
              />
            </tbody>
          </table>
        </div>
        <div className="panelFoot">
          {hasFilters && <button onClick={() => table.resetColumnFilters()}>{t("Clear filters")}</button>}
          {rows.length.toLocaleString()} / {(result?.rows.length ?? 0).toLocaleString()}{" "}
          {t(
            "sample rows · Highlighted cells indicate missing values or injected outliers.",
          )}
        </div>
      </section>
      {result && <>
        <label className="pad">{t("Statistics scope")}
          <select aria-label={t("Statistics scope")} value={filtered ? "filtered" : "all"} onChange={e => setFiltered(e.target.value === "filtered")}>
            <option value="all">{t("All sample rows")}</option><option value="filtered">{t("Filtered rows")}</option>
          </select>
        </label>
        {filtered && !rows.length ? <p role="status">{t("No matching rows")}</p> :
          <Chart data={filtered ? filteredPreview(result, rows.map(row => row.index), ds) : result} ds={ds} t={t} filtered={filtered} />}
      </>}
    </>
  );
}

function filteredPreview(result: Preview, indices: number[], ds: DS): Preview {
  const rows = indices.map(index => result.rows[index]);
  const statistics: Record<string, any> = {};
  for (const column of ds.columns) {
    const values = rows.map(row => row[column.name]).filter(value => value != null);
    const item: Record<string, any> = { count: values.length, null_count: rows.length - values.length, unique: new Set(values).size };
    if (["Integer", "Float", "Decimal"].includes(column.type) && values.length) {
      const sorted = values.map(Number).sort((a, b) => a - b);
      const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
      const quantile = (q: number) => sorted[Math.floor((sorted.length - 1) * q + 0.5)];
      const middle = Math.floor(sorted.length / 2);
      Object.assign(item, { mean, sd: Math.sqrt(sorted.reduce((sum, value) => sum + (value - mean) ** 2, 0) / sorted.length),
        min: sorted[0], max: sorted[sorted.length - 1],
        median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
        q1: quantile(0.25), q3: quantile(0.75) });
    } else {
      const frequency: Record<string, number> = Object.create(null);
      values.forEach(value => { const key = String(value); frequency[key] = (frequency[key] || 0) + 1; });
      item.frequency = frequency;
    }
    statistics[column.name] = item;
  }
  return { rows, outliers: indices.map(index => result.outliers[index]), statistics };
}
