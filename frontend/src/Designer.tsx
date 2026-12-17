import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Columns3,
  Copy,
  Ellipsis,
  Eye,
  Globe2,
  GripVertical,
  Hash,
  Plus,
  Settings2,
  Shuffle,
  SlidersHorizontal,
  Table2,
  Tags,
  ToggleLeft,
  Trash2,
  Type,
  Users,
} from "lucide-react";
import { newColumnName, type DS } from "./model";
import type { Workspace } from "./useWorkspace";
export function Designer({ workspace, ds }: { workspace: Workspace; ds: DS }) {
  const { t, edit, page, add, move, drag, rowMenu, menu, mutate, valid } =
    workspace;
  return (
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
            <button className="config" onClick={() => edit(null)} key={label}>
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
                      : ["Integer", "Float", "Decimal"].includes(c.type)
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
                      if (drag.current !== null) move(drag.current, i);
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
                      <button className="nameBtn" onClick={() => edit(i)}>
                        {c.name}
                      </button>
                    </td>
                    <td>
                      <span
                        className={
                          "typeTag " +
                          (["Integer", "Decimal", "Float"].includes(c.type)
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
                                  name: newColumnName(a, c.name + "_"),
                                });
                                mutate(a);
                              },
                            ],
                            [ArrowUp, t("Move up"), () => move(i, i - 1)],
                            [ArrowDown, t("Move down"), () => move(i, i + 1)],
                            [
                              Trash2,
                              t("Delete"),
                              () => {
                                if (ds.columns.length > 1)
                                  mutate(ds.columns.filter((_, j) => i !== j));
                              },
                            ],
                          ].map(([Action, label, fn]: any) => (
                            <button
                              key={label}
                              disabled={
                                Action === Trash2 && ds.columns.length === 1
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
  );
}
