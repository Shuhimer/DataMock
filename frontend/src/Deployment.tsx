import { useEffect, useState } from "react";
import { api, type Translate } from "./model";
import { Dialog } from "./Dialog";

type Person = { id: string; name: string; department: string };
export type Session = {
  user: Person | null;
  directory: boolean;
  workspaces: boolean;
};

export function WorkspaceDialog({
  session,
  selected,
  select,
  save,
  close,
  t,
}: {
  session: Session;
  selected: string | null;
  select: (id: string | null) => void;
  save: () => Promise<void>;
  close: () => void;
  t: Translate;
}) {
  type Department = { id: string; name: string };
  const [query, setQuery] = useState("");
  const [trail, setTrail] = useState<Department[]>([]);
  const [children, setChildren] = useState<Department[]>([]);
  const department = trail[trail.length - 1]?.id ?? "";
  useEffect(() => {
    if (!session.directory) return;
    let active = true;
    setChildren([]);
    api(
      "directory/departments" +
        (department ? "?" + new URLSearchParams({ parent: department }) : ""),
    )
      .then((list) => {
        if (active) setChildren(list);
      })
      .catch((e) => {
        if (active) setError(String(e));
      });
    return () => {
      active = false;
    };
  }, [department, session.directory]);
  const [people, setPeople] = useState<Person[]>([]),
    [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!session.directory) return;
    let active = true;
    setPeople([]);
    const timer = setTimeout(() => {
      api("directory?" + new URLSearchParams({ q: query, department }))
        .then((list) => {
          if (active) setPeople(list);
        })
        .catch((e) => {
          if (active) setError(String(e));
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, department, session.directory]);
  return (
    <Dialog
      title={t("Private workspace")}
      closeLabel={t("Close")}
      close={close}
    >
      <div className="pad formGrid">
        <p>{session.user?.name}</p>
        {session.directory && (
          <>
            <label>
              {t("Department filter")}
              <select
                value=""
                onChange={(e) => {
                  const child = children.find((d) => d.id === e.target.value);
                  if (child) setTrail([...trail, child]);
                }}
              >
                <option value="">
                  {trail.map((d) => d.name).join(" / ") || t("All departments")}
                </option>
                {children.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            {trail.length > 0 && (
              <button onClick={() => setTrail(trail.slice(0, -1))}>
                {t("Parent department")}
              </button>
            )}
            <label>
              {t("Search users")}
              <input value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              {t("Selected user")}
              <select
                value={selected ?? ""}
                onChange={(e) => select(e.target.value || null)}
              >
                <option value="">{t("No selection")}</option>
                {selected && !people.some((p) => p.id === selected) && (
                  <option value={selected}>{selected}</option>
                )}
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {[p.name, p.department].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {session.workspaces && (
          <button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              setError("");
              try {
                await save();
                close();
              } catch (e) {
                setError(String(e));
              } finally {
                setSaving(false);
              }
            }}
          >
            {t("Save workspace")}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
