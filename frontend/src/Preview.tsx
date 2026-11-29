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
import { term } from "./i18n";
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
function Chart({ data, ds, t }: { data: Preview; ds: DS; t: Translate }) {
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
          {t("Sample statistics", "샘플 통계")}
        </h2>
      </header>
      <div className="pad">
        <div className="toolbar">
          <select
            aria-label="Statistics column"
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
            aria-label="Chart"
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
                {term(v, t)}
              </option>
            ))}
          </select>
          {kind === "Scatter" && (
            <select
              aria-label="Y column"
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
              aria-label="Time column"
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
                {term(k, t)}{" "}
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
          aria-label={term(kind, t) + " · " + field}
          ref={target}
          style={{ height: 230 }}
        />
        {stat?.frequency && (
          <details>
            <summary>{t("Category frequency", "범주별 빈도")}</summary>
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
export function PreviewView({ ds, t }: { ds: DS; t: Translate }) {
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
    data: result?.rows ?? [],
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
  return (
    <>
      <section className="panel">
        <header>
          <h2>
            <Table2 />
            {t("Sample data", "샘플 데이터")}
          </h2>
          <div className="toolbar">
            <select
              aria-label="Sample rows"
              value={limit}
              onChange={(e) => count(+e.target.value)}
            >
              {[100, 250, 500, 1000].map((n) => (
                <option key={n} value={n}>
                  {n} {t("rows", "행")}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={() => refresh(tick + 1)}>
              <RefreshCw size={15} />
              {t("Regenerate", "다시 생성")}
            </button>
          </div>
        </header>
        {err && <p role="alert">{err}</p>}
        {busy && (
          <p className="pad" role="status">
            {t("Generating sample…", "샘플 생성 중…")}
          </p>
        )}
        <div ref={parent} className="scrollGrid">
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
                      <small>{ds.columns[i].type}</small>
                      <input
                        aria-label={"Filter " + h.id}
                        placeholder={t("Filter…", "필터…")}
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
                  <td colSpan={cols.length}>
                    {t("No matching rows", "일치하는 행이 없습니다.")}
                  </td>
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
          {rows.length.toLocaleString()}{" "}
          {t(
            "sample rows · Highlighted cells indicate missing values or injected outliers.",
            "개 샘플 행 · 색상으로 결측치와 주입된 이상치를 표시합니다.",
          )}
        </div>
      </section>
      {result && <Chart data={result} ds={ds} t={t} />}
    </>
  );
}
