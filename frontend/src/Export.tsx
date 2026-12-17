import { useEffect, useState } from "react";
import { Download, FileOutput, Play, Trash2 } from "lucide-react";
import { api, type DS, type Translate } from "./model";
export function ExportView({
  selected,
  jobKey,
  ds,
  set,
  t,
}: {
  selected: string | null;
  jobKey: string;
  ds: DS;
  set: (d: DS) => void;
  t: Translate;
}) {
  const message = (text: string) =>
    text.includes("INSUFFICIENT_DISK_SPACE")
      ? t("Not enough disk space. Delete old exports or reduce the row count.")
      : text;
  const o = ds.export,
    edit = (k: string, v: any) => set({ ...ds, export: { ...o, [k]: v } });
  const [id, identify] = useState(sessionStorage.getItem(jobKey) || ""),
    [job, status] = useState<any>(null),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!id) return;
    let live = true,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const v = await api("jobs/" + id);
        if (!live) return;
        status(v);
        if (["Running", "Pending"].includes(v.status))
          timer = setTimeout(poll, 350);
      } catch (e) {
        if (live) {
          error(String(e));
          sessionStorage.removeItem(jobKey);
          identify("");
        }
      }
    }
    poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id]);
  async function run() {
    error("");
    wait(true);
    try {
      const r = await api(
        selected
          ? "jobs?" + new URLSearchParams({ selected_user: selected })
          : "jobs",
        ds,
      );
      sessionStorage.setItem(jobKey, r.id);
      status(null);
      identify(r.id);
    } catch (e) {
      error(String(e));
    } finally {
      wait(false);
    }
  }
  const select = (key: keyof DS["export"], label: string, list: string[]) => (
    <label>
      {label}
      <select
        value={String(o[key])}
        onChange={(e) => edit(key, e.target.value)}
      >
        {list.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
  const input = (key: keyof DS["export"], label: string) => (
    <label>
      {label}
      <input
        value={String(o[key])}
        onChange={(e) => edit(key, e.target.value)}
      />
    </label>
  );
  const running = !!id && (!job || ["Pending", "Running"].includes(job.status));
  return (
    <section className="panel">
      <header>
        <h2>
          <FileOutput />
          {t("Output settings")}
        </h2>
      </header>
      <div className="pad">
        <div className="formGrid">
          {select("format", t("File format"), [
            "CSV",
            "TSV",
            "JSON",
            "JSON Lines",
            "Parquet",
            "Excel XLSX",
          ])}
          {input("filename", t("Filename"))}
          {o.format === "CSV" && input("delimiter", t("Delimiter"))}
          {["CSV", "TSV"].includes(o.format) &&
            select("encoding", t("Encoding"), ["utf-8", "utf-8-sig"])}
          {o.format === "Parquet" ? (
            select("compression", t("Compression"), [
              "snappy",
              "gzip",
              "zstd",
              "none",
            ])
          ) : (
            <>
              {input("date_format", t("Date format"))}
              {input("datetime_format", t("Datetime format"))}
            </>
          )}
          {["CSV", "TSV", "Excel XLSX"].includes(o.format) && (
            <>
              {input("null", t("Null representation"))}
              <label className="check">
                <input
                  type="checkbox"
                  checked={o.header}
                  onChange={(e) => edit("header", e.target.checked)}
                />
                {t("Include column headers")}
              </label>
            </>
          )}
        </div>
        <button className="primary" disabled={running || busy} onClick={run}>
          <Play size={15} />
          {t("Generate file")}
        </button>
        {err && <p role="alert">{message(err)}</p>}
        {job && (
          <div className="job">
            <b>
              {t(job.status)} · {Math.round((job.completed / job.total) * 100)}%
            </b>
            {job.filename && <p>{t("Generated file")}: {job.filename}</p>}
            <p>{t("Changes to settings require generating a new file.")}</p>
            <progress value={job.completed} max={job.total} />
            <p>
              {job.completed.toLocaleString()} / {job.total.toLocaleString()}{" "}
              {t("rows")} · {job.elapsed.toFixed(2)} s ·{" "}
              {Math.round(job.rate).toLocaleString()} {t("rows/s")}
            </p>
            {job.error && <p role="alert">{message(job.error)}</p>}
            {running ? (
              <button
                onClick={() =>
                  api("jobs/" + id + "/cancel", {}).catch((e) =>
                    error(String(e)),
                  )
                }
              >
                {t("Cancel generation")}
              </button>
            ) : (
              <div className="toolbar">
                {job.status === "Completed" && (
                  <a
                    className="button primary"
                    href={"/api/v1/jobs/" + id + "/download"}
                    download
                  >
                    <Download size={15} />
                    {t("Download file")}
                  </a>
                )}
                <button
                  onClick={async () => {
                    try {
                      await api("jobs/" + id, undefined, "DELETE");
                      sessionStorage.removeItem(jobKey);
                      identify("");
                      status(null);
                    } catch (e) {
                      error(String(e));
                    }
                  }}
                >
                  <Trash2 size={15} />
                  {t("Delete file")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
