import {
  BarChart3,
  BriefcaseBusiness,
  ChevronRight,
  Download,
  Factory,
  FileJson,
  FileUp,
  Layers3,
  ListTree,
  SquareTerminal,
  Table2,
  Users,
} from "lucide-react";
import { save } from "./model";
import { groups, type Workspace } from "./useWorkspace";
const groupIcons = [BriefcaseBusiness, BarChart3, Factory];
export function Navigation({ workspace }: { workspace: Workspace }) {
  const {
    mobile,
    drawer,
    t,
    names,
    screen,
    page,
    ds,
    modal,
    session,
    libraryOpen,
    file,
  } = workspace;
  const navIcons = [ListTree, Table2, Download];
  return (
    <>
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
    </>
  );
}
