import { ArrowRight, Database, Search } from "lucide-react";
import { lazy, Suspense } from "react";
import { groups, type Workspace } from "./useWorkspace";
import { WorkspaceDialog } from "./Deployment";
import { Editor } from "./Editors";
import { Dialog } from "./Dialog";
const Assistant = lazy(() =>
  import("./Assistant").then((m) => ({ default: m.Assistant })),
);
const UserGuide = lazy(() => import("./UserGuide"));
export function WorkspaceDialogs({ workspace }: { workspace: Workspace }) {
  const {
    file,
    importFile,
    dialog,
    editBase,
    idx,
    catalog,
    commit,
    modal,
    t,
    ds,
    session,
    selected,
    select,
    saveWorkspace,
    privateMode,
    lang,
    change,
    remember,
    previous,
    group,
    filter,
    search,
    query,
    library,
    chooseTemplate,
  } = workspace;
  return (
    <>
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
          commit={commit}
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
          save={saveWorkspace}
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
                  <button key={v.schema.name} onClick={() => chooseTemplate(v)}>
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
    </>
  );
}
