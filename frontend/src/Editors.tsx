import { useState } from "react";
import { term } from "./i18n";
import { Dialog } from "./Dialog";
import { api, type DS, type Col, type Catalog, type Translate } from "./model";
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
            {term(v, t)}
          </option>
        ))}
      </select>
    </label>
  );
  const setRule = (rule: string, type = c?.type) =>
    edit({ type, rule, params: structuredClone(catalog.rules[rule]) });
  async function apply() {
    wait(true);
    error("");
    try {
      const result = await api("validate", draft);
      commit(result.schema);
      close();
    } catch (e) {
      error(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      title={
        c
          ? t("Column settings", "컬럼 설정")
          : t("Dataset settings", "데이터셋 설정")
      }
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
              {field(t("Column name", "컬럼 이름"), c.name, (v) =>
                edit({ name: v }),
              )}
              {select(
                t("Data type", "데이터 타입"),
                c.type,
                Object.keys(catalog.types),
                (v) => {
                  const rules = catalog.types[v];
                  setRule(rules.includes(c.rule) ? c.rule : rules.at(-1)!, v);
                },
              )}
              {select(
                t("Generator", "생성 규칙"),
                c.rule,
                catalog.types[c.type],
                setRule,
              )}
              {Object.entries(catalog.rules[c.rule]).map(([key, def]) => {
                const updateParam = (v: unknown) =>
                  edit({ params: { ...c.params, [key]: v } });
                if (Array.isArray(def))
                  return (
                    <label key={c.rule + key}>
                      {term(key, t)} · {t("one per line", "한 줄에 하나")}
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
                      {term(key, t)}
                      <select
                        value={String(c.params[key] ?? "")}
                        onChange={(e) => updateParam(e.target.value)}
                      >
                        <option value="">
                          {t("Select column", "컬럼 선택")}
                        </option>
                        {draft.columns
                          .filter((_, i) => i !== index)
                          .map((v) => (
                            <option key={v.name}>{v.name}</option>
                          ))}
                      </select>
                    </label>
                  );
                return field(
                  term(key, t),
                  String(c.params[key] ?? def),
                  (v) => updateParam(typeof def === "number" ? Number(v) : v),
                  typeof def === "number" ? "number" : "text",
                );
              })}
              {c.rule === "Formula" && (
                <small className="span2">
                  {t(
                    "Reference a column by name. Functions",
                    "컬럼 이름으로 참조합니다. 지원 함수",
                  )}{" "}
                  · abs, round, min, max, sqrt, coalesce, add_seconds
                </small>
              )}
              <h3 className="span2">{t("Data quality", "데이터 품질")}</h3>
              {field(
                t("Null ratio (0–1)", "결측 비율 (0–1)"),
                c.null_ratio,
                (v) => edit({ null_ratio: Number(v) }),
                "number",
              )}
              {["Integer", "Float", "Decimal"].includes(c.type) && (
                <>
                  {field(
                    t("Outlier ratio (0–1)", "이상치 비율 (0–1)"),
                    c.outlier_ratio,
                    (v) => edit({ outlier_ratio: Number(v) }),
                    "number",
                  )}
                  {field(
                    t("Minimum (clipping)", "최솟값 (클리핑)"),
                    c.minimum ?? "",
                    (v) => edit({ minimum: v === "" ? null : Number(v) }),
                    "number",
                  )}
                  {field(
                    t("Maximum (clipping)", "최댓값 (클리핑)"),
                    c.maximum ?? "",
                    (v) => edit({ maximum: v === "" ? null : Number(v) }),
                    "number",
                  )}
                  {field(
                    t("Decimal precision", "소수 자릿수"),
                    c.precision,
                    (v) => edit({ precision: Number(v) }),
                    "number",
                  )}
                </>
              )}
              {c.type === "String" &&
                c.rule === "Random" &&
                field(
                  t("String length", "문자열 길이"),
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
                {t("Unique values", "고유값")}
              </label>
            </>
          ) : (
            <>
              {field(t("Dataset name", "데이터셋 이름"), draft.name, (v) =>
                update("name", v),
              )}
              {field(t("Description", "설명"), draft.description, (v) =>
                update("description", v),
              )}
              {field(
                t("Row count", "행 수"),
                draft.rows,
                (v) => update("rows", Number(v)),
                "number",
              )}
              {field(
                t("Random seed", "난수 시드"),
                draft.seed,
                (v) => update("seed", Number(v)),
                "number",
              )}
              {select(
                t("Data locale", "데이터 로캘"),
                draft.locale,
                ["en_US", "ko_KR"],
                (v) => update("locale", v),
              )}
              {field(
                t("Duplicate row ratio (0–1)", "중복 행 비율 (0–1)"),
                draft.duplicate_ratio,
                (v) => update("duplicate_ratio", Number(v)),
                "number",
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.shuffle}
                  onChange={(e) => update("shuffle", e.target.checked)}
                />
                {t("Shuffle rows", "행 섞기")}
              </label>
            </>
          )}
        </div>
        {err && <p role="alert">{err}</p>}
        <footer>
          <button type="button" onClick={close}>
            {t("Cancel", "취소")}
          </button>
          <button className="primary" disabled={busy}>
            {t("Apply changes", "변경 적용")}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
