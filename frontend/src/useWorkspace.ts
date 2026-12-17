import { useEffect, useRef, useState } from "react";
import {
  api,
  blank,
  dataset,
  newColumnName,
  type Catalog,
  type DS,
  type Translate,
} from "./model";
import { initialLanguage, translate } from "./i18n";
import type { Session } from "./Deployment";
type Template = { group: string; schema: DS };
export const groups = ["General Business", "Data Analysis", "Manufacturing"];
export function useWorkspace(session: Session) {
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
  function chooseTemplate(v: Template) {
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
      chooseTemplate({ schema: next, group: "Custom" });
    } catch (e) {
      error(String(e));
    }
  }

  async function saveWorkspace() {
    const saved = await api(
      "workspace",
      { dataset: ds, selected_user: selected, revision },
      "PUT",
    );
    setRevision(saved.revision);
  }
  function commit(next: DS) {
    if (editBase?.name === "Untitled dataset" && idx === null) {
      source("Custom");
      draft?.setItem("origin", "Custom");
    }
    change(next);
  }
  return {
    add,
    appearance,
    catalog,
    change,
    commit,
    dialog,
    drag,
    drawer,
    ds,
    edit,
    editBase,
    err,
    file,
    filter,
    group,
    idx,
    importFile,
    lang,
    language,
    library,
    libraryOpen,
    menu,
    mobile,
    modal,
    move,
    mutate,
    names,
    origin,
    page,
    previous,
    privateMode,
    query,
    remember,
    rowMenu,
    saveWorkspace,
    screen,
    search,
    select,
    selected,
    session,
    t,
    theme,
    chooseTemplate,
    valid,
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
