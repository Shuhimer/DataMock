import {
  Activity,
  Braces,
  ChevronRight,
  Columns3,
  Database,
  Globe2,
  Menu,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Sun,
} from "lucide-react";
import { lazy, Suspense, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { api, blank, bindSession } from "./model";
import type { Session } from "./Deployment";
import { initialLanguage, translate, languages, type Language } from "./i18n";
import { useWorkspace } from "./useWorkspace";
import { Designer } from "./Designer";
import { Navigation } from "./Navigation";
import { WorkspaceDialogs } from "./WorkspaceDialogs";
import { Signal } from "./Signal";
const PreviewView = lazy(() =>
  import("./Preview").then((m) => ({ default: m.PreviewView })),
);
import { ExportView } from "./Export";
import "./style.css";
function App({ session }: { session: Session }) {
  const workspace = useWorkspace(session);
  const {
    theme,
    drawer,
    t,
    names,
    screen,
    lang,
    language,
    appearance,
    ds,
    edit,
    err,
    origin,
    modal,
    selected,
    change,
  } = workspace;
  const ITheme = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <div className="shell">
      <Navigation workspace={workspace} />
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
                <Designer ds={ds} workspace={workspace} />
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
      <WorkspaceDialogs workspace={workspace} />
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
