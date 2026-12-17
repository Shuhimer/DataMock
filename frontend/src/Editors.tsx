import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { api, type DS, type Col, type Catalog, type Translate } from "./model";
const distributions = new Set(["Uniform", "Normal", "Lognormal", "Exponential", "Poisson", "Binomial", "Bernoulli", "Beta", "Gamma", "Weibull", "Triangular"]);
export function Editor({
  ds,
  index,
  catalog,
  commit,
  close,
  t,
}: {
  ds: DS;
  index: number | null;
  catalog: Catalog;
  commit: (d: DS) => void;
  close: () => void;
  t: Translate;
}) {
  const [draft, set] = useState<DS>(structuredClone(ds)),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  const c = index === null ? null : draft.columns[index];
  const [sample, setSample] = useState<number[]>([]);
  const [sampleError, setSampleError] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  useEffect(() => {
    if (!c || !distributions.has(c.rule)) { setSample([]); setSampleLoading(false); return; }
    let active = true;
    setSample([]);
    setSampleError(false);
    setSampleLoading(true);
    const timer = setTimeout(() => {
      api("preview?limit=250", draft).then(result => {
        if (active) setSample(result.rows.map((row: Record<string, unknown>) => row[c.name])
          .filter((value: unknown): value is number => typeof value === "number" && Number.isFinite(value)));
      }).catch(() => { if (active) setSampleError(true); }).finally(() => { if (active) setSampleLoading(false); });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [draft, index]);
  const update = (key: string, val: any) => set({ ...draft, [key]: val });
  const edit = (patch: Partial<Col>) => {
    if (index !== null)
      update(
        "columns",
        draft.columns.map((v, i) => (i === index ? { ...v, ...patch } : v)),
      );
  };
  const field = (
    label: string,
    value: string | number,
    change: (v: string) => void,
    type = "text",
  ) => (
    <label key={label}>
      {label}
      <input
        type={type}
        step="any"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
  const select = (
    label: string,
    value: string,
    opts: string[],
    change: (v: string) => void,
  ) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {opts.map((v) => (
          <option key={v} value={v}>
            {t(v)}
          </option>
        ))}
      </select>
    </label>
  );
  const setRule = (rule: string, type = c?.type) =>
    edit({ type, rule, params: structuredClone(catalog.rules[rule]) });
  async function apply() {
    error("");
    if ([draft.duplicate_ratio, ...(c ? [c.null_ratio, c.outlier_ratio] : [])].some(v => !Number.isFinite(v) || v < 0 || v > 1)) {
      error(t("Percentages must be between 0 and 100."));
      return;
    }
    wait(true);
    try {
      const result = await api("validate", draft);
      commit(result.schema);
      close();
    } catch (e) {
      const message = String(e);
      const known = ["must be positive", "low must be below high", "minimum exceeds maximum", "Duplicate column names", "Invalid formula syntax", "Circular reference", "unique conflicts with duplicate rows", "unique conflicts with null/outlier ratios"];
      const match = known.find(part => message.includes(part));
      if (match) {
        error(t(match) + " (" + message + ")");
        return;
      }
      if (message.includes("greater than 0") || message.includes("greater than or equal to 0")) {
        error(t("Check that numeric values meet the required minimum.") + " " + message);
      } else if (message.includes("less than or equal to")) {
        error(t("Check that numeric values meet the required maximum.") + " " + message);
      } else {
        error(message);
      }
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      closeLabel={t("Close")}
      title={c ? t("Column settings") : t("Dataset settings")}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <div className="formGrid">
          {c ? (
            <>
              {field(t("Column name"), c.name, (v) => edit({ name: v }))}
              {select(
                t("Data type"),
                c.type,
                Object.keys(catalog.types),
                (v) => {
                  const rules = catalog.types[v];
                  setRule(rules.includes(c.rule) ? c.rule : rules.at(-1)!, v);
                },
              )}
              {select(t("Generator"), c.rule, catalog.types[c.type], setRule)}
              {Object.entries(catalog.rules[c.rule]).map(([key, def]) => {
                const updateParam = (v: unknown) =>
                  edit({ params: { ...c.params, [key]: v } });
                if (Array.isArray(def))
                  return (
                    <label key={c.rule + key}>
                      {t(key)} · {t("one per line")}
                      <textarea
                        value={(c.params[key] as (string | number)[]).join(
                          "\n",
                        )}
                        onChange={(e) =>
                          updateParam(
                            e.target.value
                              .split("\n")
                              .map((v) =>
                                key === "weights" && v.trim() !== ""
                                  ? Number(v)
                                  : v,
                              ),
                          )
                        }
                      />
                    </label>
                  );
                if (key === "column")
                  return (
                    <label key={key}>
                      {t(key)}
                      <select
                        value={String(c.params[key] ?? "")}
                        onChange={(e) => updateParam(e.target.value)}
                      >
                        <option value="">{t("Select column")}</option>
                        {draft.columns
                          .filter((_, i) => i !== index)
                          .map((v) => (
                            <option key={v.name}>{v.name}</option>
                          ))}
                      </select>
                    </label>
                  );
                return field(
                  t(key),
                  String(c.params[key] ?? def),
                  (v) => updateParam(typeof def === "number" ? Number(v) : v),
                  typeof def === "number" ? "number" : "text",
                );
              })}
              {c.rule === "Formula" && (
                <small className="span2">
                  {t("Reference a column by name. Functions")} · abs, round,
                  min, max, sqrt, coalesce, add_seconds
                </small>
              )}
              {distributions.has(c.rule) && <DistributionSample values={sample} error={sampleError} loading={sampleLoading} t={t} />}
              <h3 className="span2">{t("Data quality")}</h3>
              {field(
                t("Null percentage (0–100)"),
                Number((c.null_ratio * 100).toFixed(8)),
                (v) => edit({ null_ratio: Number(v) / 100 }),
                "number",
              )}
              {["Integer", "Float", "Decimal"].includes(c.type) && (
                <>
                  {field(
                    t("Outlier percentage (0–100)"),
                    Number((c.outlier_ratio * 100).toFixed(8)),
                    (v) => edit({ outlier_ratio: Number(v) / 100 }),
                    "number",
                  )}
                  {field(
                    t("Minimum (clipping)"),
                    c.minimum ?? "",
                    (v) => edit({ minimum: v === "" ? null : Number(v) }),
                    "number",
                  )}
                  {field(
                    t("Maximum (clipping)"),
                    c.maximum ?? "",
                    (v) => edit({ maximum: v === "" ? null : Number(v) }),
                    "number",
                  )}
                  {field(
                    t("Decimal precision"),
                    c.precision,
                    (v) => edit({ precision: Number(v) }),
                    "number",
                  )}
                </>
              )}
              {c.type === "String" &&
                c.rule === "Random" &&
                field(
                  t("String length"),
                  c.length,
                  (v) => edit({ length: Number(v) }),
                  "number",
                )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={c.unique}
                  onChange={(e) => edit({ unique: e.target.checked })}
                />
                {t("Unique values")}
              </label>
            </>
          ) : (
            <>
              {field(t("Dataset name"), draft.name, (v) => update("name", v))}
              {field(t("Description"), draft.description, (v) =>
                update("description", v),
              )}
              {field(
                t("Row count"),
                draft.rows,
                (v) => update("rows", Number(v)),
                "number",
              )}
              {field(
                t("Random seed"),
                draft.seed,
                (v) => update("seed", Number(v)),
                "number",
              )}
              {select(
                t("Data locale"),
                draft.locale,
                ["en_US", "ko_KR", "ja_JP"],
                (v) => update("locale", v),
              )}
              {select(
                t("Text engine"),
                draft.text_engine ?? "classic-v1",
                ["classic-v1", "vector-v2"],
                (v) => update("text_engine", v),
              )}
              <small>{t("Changing the text engine changes seeded text values.")}</small>
              {field(
                t("Duplicate row percentage (0–100)"),
                Number((draft.duplicate_ratio * 100).toFixed(8)),
                (v) => update("duplicate_ratio", Number(v) / 100),
                "number",
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.shuffle}
                  onChange={(e) => update("shuffle", e.target.checked)}
                />
                {t("Shuffle rows")}
              </label>
            </>
          )}
        </div>
        {err && <p role="alert">{err}</p>}
        <footer>
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="primary" disabled={busy}>
            {t("Apply changes")}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

function DistributionSample({ values, error, loading, t }: { values: number[]; error: boolean; loading: boolean; t: Translate }) {
  if (error) return <p className="span2" role="status">{t("Sample unavailable. Check the dataset settings.")}</p>;
  if (loading) return <p className="span2" role="status">{t("Generating sample…")}</p>;
  if (!values.length) return <p className="span2" role="status">{t("No numeric values in sample.")}</p>;
  const min = Math.min(...values), max = Math.max(...values);
  const width = (max - min || 1) / 12;
  const bins = Array.from({ length: 12 }, () => 0);
  values.forEach(value => bins[Math.min(11, Math.floor((value - min) / width))]++);
  const peak = Math.max(...bins);
  return <div className="span2 distributionSample">
    <span>{t("Distribution preview")} · {values.length} {t("rows")}</span>
    <div className="distributionBars" role="img" aria-label={t("Histogram of generated sample")}>
      {bins.map((count, i) => <div key={i} style={{ height: (100 * count / peak) + "%" }} title={String(count)} />)}
    </div>
    <small>{min.toLocaleString()} – {max.toLocaleString()}</small>
  </div>;
}
