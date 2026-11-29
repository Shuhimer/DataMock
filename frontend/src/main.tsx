import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Braces,
  BriefcaseBusiness,
  CalendarDays,
  ChevronRight,
  Columns3,
  Copy,
  Database,
  Download,
  Ellipsis,
  Eye,
  Factory,
  FileJson,
  FileUp,
  Globe2,
  GripVertical,
  Hash,
  Layers3,
  ListTree,
  Menu,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  Shuffle,
  SlidersHorizontal,
  SquareTerminal,
  Sun,
  Table2,
  Tags,
  ToggleLeft,
  Trash2,
  Type,
  Users,
} from "lucide-react";
import {
  api,
  blank,
  dataset,
  newColumnName,
  save,
  type DS,
  type Catalog,
  type Translate,
} from "./model";
import { Editor } from "./Editors";
import { Dialog } from "./Dialog";
import { Signal } from "./Signal";
import { lazy, Suspense } from "react";
import { term } from "./i18n";
const PreviewView = lazy(() =>
  import("./Preview").then((m) => ({ default: m.PreviewView })),
);
import { ExportView } from "./Export";
import "./style.css";
type Template = { group: string; schema: DS };
const groups = ["General Business", "Data Analysis", "Manufacturing"];
const groupIcons = [BriefcaseBusiness, BarChart3, Factory];
const groupKo = ["일반 비즈니스", "데이터 분석", "제조"];
const templateKo: Record<string, string> = {
  Employee: "직원",
  Customer: "고객",
  Product: "제품",
  "Sales Transaction": "판매 거래",
  Inventory: "재고",
  "Regression Dataset": "회귀 데이터셋",
  "Classification Dataset": "분류 데이터셋",
  "Time Series": "시계열",
  "Correlated Variables": "상관 변수",
  "Data Quality Test Dataset": "데이터 품질 테스트",
  "Manufacturing Lot": "생산 로트",
  "Equipment Sensor": "설비 센서",
  "Process Measurement": "공정 측정",
  "Material Batch": "자재 배치",
  "Wafer Measurement": "웨이퍼 측정",
  "Quality Inspection": "품질 검사",
};
function App() {
  const [ds, store] = useState<DS | null>(null),
    [catalog, metadata] = useState<Catalog>({ types: {}, rules: {} }),
    [library, templates] = useState<Template[]>([]),
    [screen, page] = useState(0),
    [dialog, modal] = useState(""),
    [idx, index] = useState<number | null>(null),
    [err, error] = useState(""),
    [lang, language] = useState(localStorage.getItem("lang") || "en"),
    [theme, appearance] = useState(localStorage.getItem("theme") || "system"),
    [mobile, drawer] = useState(false),
    [group, filter] = useState(""),
    [search, query] = useState(""),
    [valid, validation] = useState(false),
    [rowMenu, menu] = useState<number | null>(null),
    [origin, source] = useState(
      localStorage.getItem("origin") || "General Business",
    ),
    [editBase, base] = useState<DS | null>(null);
  const file = useRef<HTMLInputElement>(null),
    drag = useRef<number | null>(null);
  const t: Translate = (en, ko) => (lang === "ko" ? ko : en);
  function change(next: DS) {
    store(next);
    localStorage.setItem("datamock", JSON.stringify(next));
    error("");
  }
  function useTemplate(v: Template) {
    change(structuredClone(v.schema));
    source(v.group);
    localStorage.setItem("origin", v.group);
    modal("");
    page(0);
    drawer(false);
  }
  useEffect(() => {
    Promise.all([api("templates"), api("types"), api("generators")])
      .then(([list, types, rules]) => {
        templates(list);
        metadata({ types, rules });
        let initial = list.find(
          (v: Template) => v.schema.name === "Employee",
        ).schema;
        try {
          initial = dataset.parse(
            JSON.parse(localStorage.getItem("datamock") || "null"),
          );
        } catch {}
        store(initial);
      })
      .catch((e) => error(String(e)));
  }, []);
  useEffect(() => {
    localStorage.setItem("lang", lang);
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    localStorage.setItem("theme", theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (!ds) return;
    let live = true;
    validation(false);
    api("validate", ds)
      .then(() => {
        if (live) validation(true);
      })
      .catch((e) => {
        if (live) error(String(e));
      });
    return () => {
      live = false;
    };
  }, [ds]);
  useEffect(() => {
    if (rowMenu === null) return;
    const close = () => menu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [rowMenu]);
  const names = [
    t("Schema Designer", "스키마 디자이너"),
    t("Data Preview", "데이터 미리보기"),
    t("Generate & Export", "생성 및 내보내기"),
  ];
  const navIcons = [ListTree, Table2, Download];
  function libraryOpen(g = "") {
    filter(g);
    query("");
    modal("library");
    drawer(false);
  }
  function edit(i: number | null, next = ds) {
    base(next);
    index(i);
    modal("edit");
    menu(null);
  }
  function mutate(cols: DS["columns"]) {
    if (ds) change({ ...ds, columns: cols });
    menu(null);
  }
  function move(a: number, b: number) {
    if (!ds || b < 0 || b >= ds.columns.length) return;
    const arr = [...ds.columns];
    arr.splice(b, 0, arr.splice(a, 1)[0]);
    mutate(arr);
  }
  function add() {
    if (!ds) return;
    const c = blank();
    c.name = newColumnName(ds.columns, "column_");
    edit(ds.columns.length, { ...ds, columns: [...ds.columns, c] });
  }
  async function importFile(f: File) {
    try {
      const next = dataset.parse(
        (await api("validate", JSON.parse(await f.text()))).schema,
      );
      useTemplate({ schema: next, group: "Custom" });
    } catch (e) {
      error(String(e));
    }
  }
  const ITheme = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <div className="shell">
      {mobile && (
        <button
          className="scrim"
          onClick={() => drawer(false)}
          aria-label="Close navigation"
        />
      )}
      <aside className={mobile ? "open" : ""}>
        <div className="brand">
          <span className="brandIcon">
            <Layers3 size={24} strokeWidth={2.1} />
          </span>
          <div>
            DataMock<small>Synthetic Data Studio</small>
          </div>
        </div>
        <div className="sideBody">
          <div className="navLabel">{t("WORKSPACE", "워크스페이스")}</div>
          <nav>
            {names.map((v, i) => {
              const Icon = navIcons[i];
              return (
                <button
                  key={i}
                  className={screen === i ? "active" : ""}
                  onClick={() => {
                    page(i);
                    drawer(false);
                  }}
                >
                  <Icon size={17} />
                  {v}
                  {screen === i && <span className="activeDot" />}
                </button>
              );
            })}
          </nav>
          <div className="sideRule" />
          <div className="navLabel">
            {t("TEMPLATE LIBRARY", "템플릿 라이브러리")}
          </div>
          <nav>
            {groups.map((g, i) => {
              const Icon = groupIcons[i];
              return (
                <button key={g} onClick={() => libraryOpen(g)}>
                  <Icon size={17} />
                  {t(g, groupKo[i])}
                  <ChevronRight size={13} className="end" />
                </button>
              );
            })}
          </nav>
          <div className="sideRule" />
          <div className="navLabel">{t("SCHEMA FILES", "스키마 파일")}</div>
          <nav>
            <button onClick={() => file.current?.click()}>
              <FileUp size={17} />
              {t("Import schema", "스키마 가져오기")}
            </button>
            <button disabled={!ds} onClick={() => ds && save(ds)}>
              <FileJson size={17} />
              {t("Save schema", "스키마 저장")}
            </button>
          </nav>
        </div>
        <div className="sideBottom">
          <span className="localIcon">
            <SquareTerminal size={17} />
          </span>
          <div>
            <strong>{t("Local engine", "로컬 엔진")}</strong>
            <small>
              <i />
              {ds ? t("Online", "연결됨") : t("Connecting", "연결 중")}
            </small>
          </div>
          <code>v1.0</code>
        </div>
      </aside>
      <div className="workspace">
        <div className="topbar">
          <div className="crumb">
            <button
              className="mobileBtn icon"
              onClick={() => drawer(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <PanelLeft size={15} />
            <span>{t("Workspace", "워크스페이스")}</span>
            <ChevronRight size={12} />
            <b>{names[screen]}</b>
          </div>
          <div className="toolbar">
            <label className="compact">
              <Globe2 size={15} />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => language(e.target.value)}
              >
                <option value="en">EN</option>
                <option value="ko">한국어</option>
              </select>
            </label>
            <span className="verticalRule" />
            <label className="compact">
              <ITheme size={16} />
              <select
                aria-label="Theme"
                value={theme}
                onChange={(e) => appearance(e.target.value)}
              >
                <option value="system">{t("System", "시스템")}</option>
                <option value="light">{t("Light", "라이트")}</option>
                <option value="dark">{t("Dark", "다크")}</option>
              </select>
            </label>
          </div>
        </div>
        <main>
          <div className="heading">
            <div>
              <div className="eyebrow">
                <span className="shortLine" />
                {t("DATA WORKSPACE", "데이터 워크스페이스")}
              </div>
              <h1>{names[screen]}</h1>
              <p>
                {
                  [
                    t(
                      "Define your columns, configure generators, and shape your dataset.",
                      "컬럼과 생성 규칙을 설정해 원하는 데이터셋을 구성하세요.",
                    ),
                    t(
                      "Inspect sample records and explore column distributions.",
                      "샘플 레코드와 컬럼별 분포를 확인하세요.",
                    ),
                    t(
                      "Generate your dataset and download it in your preferred format.",
                      "데이터셋을 생성하고 원하는 형식으로 다운로드하세요.",
                    ),
                  ][screen]
                }
              </p>
            </div>
            {screen === 0 && (
              <button
                className="primary"
                disabled={!ds}
                onClick={() => {
                  if (!ds) return;
                  edit(null, {
                    ...ds,
                    name: "Untitled dataset",
                    description: "",
                    columns: [blank()],
                    rows: 1000,
                    seed: 42,
                    duplicate_ratio: 0,
                    shuffle: false,
                    export: { ...ds.export, filename: "dataset" },
                  });
                }}
              >
                <Plus size={16} />
                {t("New dataset", "새 데이터셋")}
              </button>
            )}
          </div>
          {err && <div role="alert">{err}</div>}
          {!ds ? (
            <section className="panel pad">
              {t(
                "Connecting to the generation engine…",
                "생성 엔진에 연결하는 중…",
              )}
            </section>
          ) : (
            <>
              <section className="hero">
                <Signal />
                <div className="heroContent">
                  <div className="eyebrow">
                    <span className="liveDot" />
                    {t("ACTIVE DATASET", "활성 데이터셋")}
                  </div>
                  <h2>{ds.name}</h2>
                  <div className="heroMeta">
                    <span>
                      <Database />
                      {origin === "Custom"
                        ? t("Custom schema", "사용자 스키마")
                        : t(origin, groupKo[groups.indexOf(origin)])}
                    </span>
                    <i />{" "}
                    <span>
                      <Columns3 />
                      {ds.columns.length} {t("columns", "컬럼")}
                    </span>
                  </div>
                </div>
                <div className="heroTag">
                  <Activity size={12} /> {t("SYNTHETIC", "합성 데이터")}
                </div>
              </section>
              {screen === 0 ? (
                <>
                  <section className="settings panel">
                    <header>
                      <h2>
                        <SlidersHorizontal />
                        {t("Dataset configuration", "데이터셋 구성")}
                      </h2>
                      <button className="textBtn" onClick={() => edit(null)}>
                        <Settings2 size={14} />
                        {t("Edit settings", "설정 편집")}
                      </button>
                    </header>
                    <div className="configGrid">
                      {[
                        [
                          Table2,
                          t("Row count", "행 수"),
                          ds.rows.toLocaleString(),
                        ],
                        [
                          Shuffle,
                          t("Random seed", "난수 시드"),
                          String(ds.seed),
                        ],
                        [
                          Globe2,
                          t("Data locale", "데이터 로캘"),
                          ds.locale === "en_US"
                            ? t("English (US)", "영어 (미국)")
                            : t("Korean (KR)", "한국어 (한국)"),
                        ],
                      ].map(([Icon, label, value]: any) => (
                        <button
                          className="config"
                          onClick={() => edit(null)}
                          key={label}
                        >
                          <span className="configLabel">
                            <Icon size={14} />
                            {label}
                          </span>
                          <b>{value}</b>
                        </button>
                      ))}
                    </div>
                  </section>
                  <section className="panel columns">
                    <header>
                      <h2>
                        <Columns3 />
                        {t("Column schema", "컬럼 스키마")}
                        <em>{ds.columns.length}</em>
                      </h2>
                      <div className="toolbar">
                        <button onClick={() => page(1)}>
                          <Eye size={15} />
                          {t("Preview", "미리보기")}
                        </button>
                        <button className="primary" onClick={add}>
                          <Plus size={15} />
                          {t("Add column", "컬럼 추가")}
                        </button>
                      </div>
                    </header>
                    <div className="tableWrap">
                      <table className="schemaTable">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>{t("Column name", "컬럼 이름")}</th>
                            <th>{t("Data type", "데이터 타입")}</th>
                            <th>{t("Generator", "생성 규칙")}</th>
                            <th aria-label="Actions" />
                          </tr>
                        </thead>
                        <tbody>
                          {ds.columns.map((c, i) => {
                            const typeIcon =
                              c.type === "Boolean"
                                ? ToggleLeft
                                : c.type.includes("Date")
                                  ? CalendarDays
                                  : ["Integer", "Float", "Decimal"].includes(
                                        c.type,
                                      )
                                    ? Hash
                                    : c.type === "Category"
                                      ? Tags
                                      : c.type === "Name"
                                        ? Users
                                        : Type;
                            const Ic = typeIcon;
                            return (
                              <tr
                                key={i}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => {
                                  if (drag.current !== null)
                                    move(drag.current, i);
                                  drag.current = null;
                                }}
                              >
                                <td
                                  draggable
                                  onDragStart={() => {
                                    drag.current = i;
                                  }}
                                >
                                  <span className="rowNum">
                                    {String(i + 1).padStart(2, "0")}
                                  </span>
                                  <GripVertical size={13} />
                                </td>
                                <td>
                                  <button
                                    className="nameBtn"
                                    onClick={() => edit(i)}
                                  >
                                    {c.name}
                                  </button>
                                </td>
                                <td>
                                  <span
                                    className={
                                      "typeTag " +
                                      (["Integer", "Decimal", "Float"].includes(
                                        c.type,
                                      )
                                        ? "amber"
                                        : c.type === "Boolean"
                                          ? "mint"
                                          : c.type.includes("Date")
                                            ? "rose"
                                            : [
                                                  "Name",
                                                  "Email",
                                                  "Department",
                                                  "Job Title",
                                                ].includes(c.type)
                                              ? "violet"
                                              : "blue")
                                    }
                                  >
                                    <Ic size={12} />
                                    {term(c.type, t)}
                                  </span>
                                </td>
                                <td>
                                  <span className="generator">
                                    <span /> {term(c.rule, t)}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    className="icon"
                                    aria-label={"Edit " + c.name}
                                    onClick={() => edit(i)}
                                  >
                                    <SlidersHorizontal size={14} />
                                  </button>
                                  <button
                                    className="icon"
                                    aria-label={"Actions " + c.name}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      menu(rowMenu === i ? null : i);
                                    }}
                                  >
                                    <Ellipsis size={17} />
                                  </button>
                                  {rowMenu === i && (
                                    <div className="rowMenu">
                                      {[
                                        [
                                          Copy,
                                          t("Duplicate", "복제"),
                                          () => {
                                            const a = [...ds.columns];
                                            a.splice(i + 1, 0, {
                                              ...structuredClone(c),
                                              name: newColumnName(
                                                a,
                                                c.name + "_",
                                              ),
                                            });
                                            mutate(a);
                                          },
                                        ],
                                        [
                                          ArrowUp,
                                          t("Move up", "위로"),
                                          () => move(i, i - 1),
                                        ],
                                        [
                                          ArrowDown,
                                          t("Move down", "아래로"),
                                          () => move(i, i + 1),
                                        ],
                                        [
                                          Trash2,
                                          t("Delete", "삭제"),
                                          () => {
                                            if (ds.columns.length > 1)
                                              mutate(
                                                ds.columns.filter(
                                                  (_, j) => i !== j,
                                                ),
                                              );
                                          },
                                        ],
                                      ].map(([Action, label, fn]: any) => (
                                        <button
                                          key={label}
                                          disabled={
                                            Action === Trash2 &&
                                            ds.columns.length === 1
                                          }
                                          onClick={fn}
                                        >
                                          <Action size={14} />
                                          {label}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="panelFoot">
                      <span className="statusDot" />
                      {valid
                        ? t("Schema validated", "스키마 검증 완료")
                        : t("Checking schema", "스키마 확인 중")}
                      <span className="end">JSON · v{ds.schema_version}</span>
                    </div>
                  </section>
                </>
              ) : screen === 1 ? (
                <Suspense
                  fallback={
                    <p role="status">
                      {t("Loading preview…", "미리보기 로딩 중…")}
                    </p>
                  }
                >
                  <PreviewView ds={ds} t={t} />
                </Suspense>
              ) : (
                <ExportView ds={ds} set={change} t={t} />
              )}
              <div className="disclosure">
                <Braces size={14} />
                {t(
                  "Synthetic test data only. Generated identities may coincide with real people.",
                  "테스트용 합성 데이터입니다. 생성된 값이 실제 개인정보와 우연히 일치할 수 있습니다.",
                )}
              </div>
            </>
          )}
        </main>
      </div>
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          if (e.target.files?.[0]) importFile(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {dialog === "edit" && editBase && (
        <Editor
          ds={editBase}
          index={idx}
          catalog={catalog}
          commit={(next) => {
            if (editBase.name === "Untitled dataset" && idx === null) {
              source("Custom");
              localStorage.setItem("origin", "Custom");
            }
            change(next);
          }}
          close={() => modal("")}
          t={t}
        />
      )}
      {dialog === "library" && (
        <Dialog
          title={t("Template library", "템플릿 라이브러리")}
          close={() => modal("")}
        >
          <div className="pad">
            <div className="toolbar">
              <select
                aria-label="Category"
                value={group}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">{t("All categories", "전체 분류")}</option>
                {groups.map((g, i) => (
                  <option key={g} value={g}>
                    {t(g, groupKo[i])}
                  </option>
                ))}
              </select>
              <label className="search">
                <Search size={15} />
                <input
                  placeholder={t("Search templates…", "템플릿 검색…")}
                  value={search}
                  onChange={(e) => query(e.target.value)}
                />
              </label>
            </div>
            <div className="templateList">
              {library
                .filter(
                  (v) =>
                    (!group || v.group === group) &&
                    (v.schema.name + templateKo[v.schema.name])
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                )
                .map((v) => (
                  <button key={v.schema.name} onClick={() => useTemplate(v)}>
                    <span className="templateIcon">
                      <Database size={17} />
                    </span>
                    <span>
                      <b>{t(v.schema.name, templateKo[v.schema.name])}</b>
                      <small>
                        {v.schema.columns.length} {t("columns", "컬럼")} ·{" "}
                        {t(v.group, groupKo[groups.indexOf(v.group)])}
                      </small>
                    </span>
                    <ArrowRight size={16} className="end" />
                  </button>
                ))}
            </div>
            {!library.some(
              (v) =>
                (!group || v.group === group) &&
                (v.schema.name + templateKo[v.schema.name])
                  .toLowerCase()
                  .includes(search.toLowerCase()),
            ) && (
              <p>{t("No matching templates", "일치하는 템플릿이 없습니다.")}</p>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
