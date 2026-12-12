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
import { initialLanguage, languages, translate, type Language } from "./i18n";
const Assistant = lazy(() =>
  import("./Assistant").then((m) => ({ default: m.Assistant })),
);
const UserGuide = lazy(() => import("./UserGuide"));
const PreviewView = lazy(() =>
  import("./Preview").then((m) => ({ default: m.PreviewView })),
);
import { ExportView } from "./Export";
import "./style.css";
import { WorkspaceDialog, type Session } from "./Deployment";
import { bindSession } from "./model";
type Template = { group: string; schema: DS };
const groups = ["General Business", "Data Analysis", "Manufacturing"];
const groupIcons = [BriefcaseBusiness, BarChart3, Factory];
function App({ session }: { session: Session }) {
  const [selected, select] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const privateMode = !!session.user;
  const draft = privateMode ? null : localStorage;

  const [ds, store] = useState<DS | null>(null),
    [catalog, metadata] = useState<Catalog>({ types: {}, rules: {} }),
    [library, templates] = useState<Template[]>([]),
    [screen, page] = useState(0),
    [dialog, modal] = useState(""),
    [idx, index] = useState<number | null>(null),
    [err, error] = useState(""),
    [lang, language] = useState(initialLanguage),
    [theme, appearance] = useState(localStorage.getItem("theme") || "system"),
    [mobile, drawer] = useState(false),
    [group, filter] = useState(""),
    [search, query] = useState(""),
    [valid, validation] = useState(false),
    [rowMenu, menu] = useState<number | null>(null),
    [origin, source] = useState(draft?.getItem("origin") || "General Business"),
    [editBase, base] = useState<DS | null>(null);
  const [previous, remember] = useState<DS | null>(null);
  const file = useRef<HTMLInputElement>(null),
    drag = useRef<number | null>(null);
  const t: Translate = (key) => translate(lang, key);
  function change(next: DS) {
    remember(null);
    store(next);
    draft?.setItem("datamock", JSON.stringify(next));
    error("");
  }
  function useTemplate(v: Template) {
    change(structuredClone(v.schema));
    source(v.group);
    draft?.setItem("origin", v.group);
    modal("");
    page(0);
    drawer(false);
  }
  useEffect(() => {
    Promise.all([
      api("templates"),
      api("types"),
      api("generators"),
      session.workspaces ? api("workspace") : null,
    ])
      .then(([list, types, rules, saved]) => {
        templates(list);
        metadata({ types, rules });
        let initial = list.find(
          (v: Template) => v.schema.name === "Employee",
        ).schema;
        try {
          initial = dataset.parse(
            JSON.parse(draft?.getItem("datamock") || "null"),
          );
        } catch {}
        if (saved) {
          initial = dataset.parse(saved.dataset);
          select(saved.selected_user);
          setRevision(saved.revision);
          source("Custom");
        }
        store(initial);
      })
      .catch((e) => error(String(e)));
  }, []);
  useEffect(() => {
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
  useEffect(() => {
    if (!mobile) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        drawer(false);
        document.querySelector<HTMLButtonElement>(".mobileBtn")?.focus();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mobile]);
  const names = [
    t("Schema Designer"),
    t("Data Preview"),
    t("Generate & Export"),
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
          aria-label={t("Close navigation")}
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
          <div className="navLabel">{t("WORKSPACE")}</div>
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
            <button
              disabled={!ds}
              onClick={() => {
                modal("assistant");
                drawer(false);
              }}
            >
              <SquareTerminal size={17} />
              {t("AI Assistant")}
            </button>
            {(session.directory || session.workspaces) && (
              <button
                disabled={!ds}
                onClick={() => {
                  modal("workspace");
                  drawer(false);
                }}
              >
                <Users size={17} />
                {t("Private workspace")}
              </button>
            )}
          </nav>
          <div className="sideRule" />
          <div className="navLabel">{t("TEMPLATE LIBRARY")}</div>
          <nav>
            {groups.map((g, i) => {
              const Icon = groupIcons[i];
              return (
                <button key={g} onClick={() => libraryOpen(g)}>
                  <Icon size={17} />
                  {t(g)}
                  <ChevronRight size={13} className="end" />
                </button>
              );
            })}
          </nav>
          <div className="sideRule" />
          <div className="navLabel">{t("SCHEMA FILES")}</div>
          <nav>
            <button onClick={() => file.current?.click()}>
              <FileUp size={17} />
              {t("Import schema")}
            </button>
            <button disabled={!ds} onClick={() => ds && save(ds)}>
              <FileJson size={17} />
              {t("Save schema")}
            </button>
          </nav>
        </div>
        <div className="sideBottom">
          <span className="localIcon">
            <SquareTerminal size={17} />
          </span>
          <div>
            <strong>{t("Local engine")}</strong>
            <small>
              <i />
              {ds ? t("Online") : t("Connecting")}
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
              aria-label={t("Open navigation")}
            >
              <Menu size={20} />
            </button>
            <PanelLeft size={15} />
            <span>{t("Workspace")}</span>
            <ChevronRight size={12} />
            <b>{names[screen]}</b>
          </div>
          <div className="toolbar">
            <label className="compact">
              <Globe2 size={15} />
              <select
                aria-label={t("Language")}
                value={lang}
                onChange={(e) => {
                  const choice = e.target.value as Language;
                  localStorage.setItem("lang", choice);
                  language(choice);
                }}
              >
                {Object.entries(languages).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <span className="verticalRule" />
            <label className="compact">
              <ITheme size={16} />
              <select
                aria-label={t("Theme")}
                value={theme}
                onChange={(e) => appearance(e.target.value)}
              >
                <option value="system">{t("System")}</option>
                <option value="light">{t("Light")}</option>
                <option value="dark">{t("Dark")}</option>
              </select>
            </label>
          </div>
        </div>
        <main>
          <div className="heading">
            <div>
              <div className="eyebrow">
                <span className="shortLine" />
                {t("DATA WORKSPACE")}
              </div>
              <h1>{names[screen]}</h1>
              <p>
                {
                  [
                    t(
                      "Define your columns, configure generators, and shape your dataset.",
                    ),
                    t(
                      "Inspect sample records and explore column distributions.",
                    ),
                    t(
                      "Generate your dataset and download it in your preferred format.",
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
                {t("New dataset")}
              </button>
            )}
          </div>
          {err && <div role="alert">{err}</div>}
          {!ds ? (
            <section className="panel pad">
              {t("Connecting to the generation engine…")}
            </section>
          ) : (
            <>
              <section className="hero">
                <Signal />
                <div className="heroContent">
                  <div className="eyebrow">
                    <span className="liveDot" />
                    {t("ACTIVE DATASET")}
                  </div>
                  <h2>{ds.name}</h2>
                  <div className="heroMeta">
                    <span>
                      <Database />
                      {origin === "Custom" ? t("Custom schema") : t(origin)}
                    </span>
                    <i />{" "}
                    <span>
                      <Columns3 />
                      {ds.columns.length} {t("columns")}
                    </span>
                  </div>
                </div>
                <div className="heroTag">
                  <Activity size={12} /> {t("SYNTHETIC")}
                </div>
              </section>
              {screen === 0 ? (
                <>
                  <section className="settings panel">
                    <header>
                      <h2>
                        <SlidersHorizontal />
                        {t("Dataset configuration")}
                      </h2>
                      <button className="textBtn" onClick={() => edit(null)}>
                        <Settings2 size={14} />
                        {t("Edit settings")}
                      </button>
                    </header>
                    <div className="configGrid">
                      {[
                        [Table2, t("Row count"), ds.rows.toLocaleString()],
                        [Shuffle, t("Random seed"), String(ds.seed)],
                        [
                          Globe2,
                          t("Data locale"),
                          ds.locale === "en_US"
                            ? t("English (US)")
                            : ds.locale === "ko_KR"
                              ? t("Korean (KR)")
                              : t("Japanese (JP)"),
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
                        {t("Column schema")}
                        <em>{ds.columns.length}</em>
                      </h2>
                      <div className="toolbar">
                        <button onClick={() => page(1)}>
                          <Eye size={15} />
                          {t("Preview")}
                        </button>
                        <button className="primary" onClick={add}>
                          <Plus size={15} />
                          {t("Add column")}
                        </button>
                      </div>
                    </header>
                    <div className="tableWrap">
                      <table className="schemaTable">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>{t("Column name")}</th>
                            <th>{t("Data type")}</th>
                            <th>{t("Generator")}</th>
                            <th aria-label={t("Actions")} />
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
                                    {t(c.type)}
                                  </span>
                                </td>
                                <td>
                                  <span className="generator">
                                    <span /> {t(c.rule)}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    className="icon"
                                    aria-label={t("Edit") + " " + c.name}
                                    onClick={() => edit(i)}
                                  >
                                    <SlidersHorizontal size={14} />
                                  </button>
                                  <button
                                    className="icon"
                                    aria-label={t("Actions") + " " + c.name}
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
                                          t("Duplicate"),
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
                                          t("Move up"),
                                          () => move(i, i - 1),
                                        ],
                                        [
                                          ArrowDown,
                                          t("Move down"),
                                          () => move(i, i + 1),
                                        ],
                                        [
                                          Trash2,
                                          t("Delete"),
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
                      {valid ? t("Schema validated") : t("Checking schema")}
                      <span className="end">JSON · v{ds.schema_version}</span>
                    </div>
                  </section>
                </>
              ) : screen === 1 ? (
                <Suspense
                  fallback={<p role="status">{t("Loading preview…")}</p>}
                >
                  <PreviewView ds={ds} t={t} />
                </Suspense>
              ) : (
                <ExportView
                  selected={selected}
                  jobKey={session.user ? "job:" + session.user.id : "job"}
                  ds={ds}
                  set={change}
                  t={t}
                />
              )}
              <div className="disclosure">
                <button className="textBtn" onClick={() => modal("guide")}>
                  {t("User guide")}
                </button>
                <Braces size={14} />
                {t(
                  "Synthetic test data only. Generated identities may coincide with real people.",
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
              draft?.setItem("origin", "Custom");
            }
            change(next);
          }}
          close={() => modal("")}
          t={t}
        />
      )}
      {dialog === "workspace" && ds && (
        <WorkspaceDialog
          session={session}
          selected={selected}
          select={select}
          close={() => modal("")}
          t={t}
          save={async () => {
            const saved = await api(
              "workspace",
              { dataset: ds, selected_user: selected, revision },
              "PUT",
            );
            setRevision(saved.revision);
          }}
        />
      )}
      {dialog === "assistant" && ds && (
        <Suspense fallback={<p role="status">{t("Loading…")}</p>}>
          <Assistant
            privateMode={privateMode}
            ds={ds}
            lang={lang}
            t={t}
            close={() => modal("")}
            apply={(next) => {
              change(next);
              remember(ds);
            }}
            undo={previous ? () => change(previous) : undefined}
          />
        </Suspense>
      )}
      {dialog === "guide" && (
        <Dialog
          title={t("User guide")}
          closeLabel={t("Close")}
          close={() => modal("")}
        >
          <Suspense fallback={<p>{t("Loading…")}</p>}>
            <UserGuide lang={lang} />
          </Suspense>
        </Dialog>
      )}
      {dialog === "library" && (
        <Dialog
          closeLabel={t("Close")}
          title={t("Template library")}
          close={() => modal("")}
        >
          <div className="pad">
            <div className="toolbar">
              <select
                aria-label={t("Category")}
                value={group}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">{t("All categories")}</option>
                {groups.map((g, i) => (
                  <option key={g} value={g}>
                    {t(g)}
                  </option>
                ))}
              </select>
              <label className="search">
                <Search size={15} />
                <input
                  placeholder={t("Search templates…")}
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
                    (v.schema.name + t(v.schema.name))
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                )
                .map((v) => (
                  <button key={v.schema.name} onClick={() => useTemplate(v)}>
                    <span className="templateIcon">
                      <Database size={17} />
                    </span>
                    <span>
                      <b>{t(v.schema.name)}</b>
                      <small>
                        {v.schema.columns.length} {t("columns")} · {t(v.group)}
                      </small>
                    </span>
                    <ArrowRight size={16} className="end" />
                  </button>
                ))}
            </div>
            {!library.some(
              (v) =>
                (!group || v.group === group) &&
                (v.schema.name + t(v.schema.name))
                  .toLowerCase()
                  .includes(search.toLowerCase()),
            ) && <p>{t("No matching templates")}</p>}
          </div>
        </Dialog>
      )}
    </div>
  );
}
function SessionGate() {
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current: Session | undefined;
    let sequence = 0;
    async function refresh() {
      const version = ++sequence;
      try {
        const next: Session = await api("session");
        if (version !== sequence) return;
        if (current && current.user?.id !== next.user?.id) {
          location.reload();
          return;
        }
        bindSession(next.user?.id);
        current = next;
        setSession(next);
        setError("");
      } catch (e) {
        if (version === sequence) {
          setSession(undefined);
          setError(String(e));
        }
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      sequence++;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return session ? (
    <App session={session} />
  ) : (
    <p role="status">{error || translate(initialLanguage(), "Loading…")}</p>
  );
}
createRoot(document.getElementById("root")!).render(<SessionGate />);
