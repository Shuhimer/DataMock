import { term } from "./i18n";
import { useEffect, useState } from "react";
import { Download, FileOutput, Play, Trash2 } from "lucide-react";
import { api, type DS, type Translate } from "./model";
export function ExportView({
  ds,
  set,
  t,
}: {
  ds: DS;
  set: (d: DS) => void;
  t: Translate;
}) {
  const o = ds.export,
    edit = (k: string, v: any) => set({ ...ds, export: { ...o, [k]: v } });
  const [id, identify] = useState(sessionStorage.getItem("job") || ""),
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
          sessionStorage.removeItem("job");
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
      const r = await api("jobs", ds);
      sessionStorage.setItem("job", r.id);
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
          {t("Output settings", "출력 설정")}
        </h2>
      </header>
      <div className="pad">
        <div className="formGrid">
          {select("format", t("File format", "파일 형식"), [
            "CSV",
            "TSV",
            "JSON",
            "JSON Lines",
            "Parquet",
            "Excel XLSX",
          ])}
          {input("filename", t("Filename", "파일명"))}
          {o.format === "CSV" &&
            input("delimiter", t("Delimiter", "구분 기호"))}
          {["CSV", "TSV"].includes(o.format) &&
            select("encoding", t("Encoding", "인코딩"), ["utf-8", "utf-8-sig"])}
          {o.format === "Parquet" ? (
            select("compression", t("Compression", "압축"), [
              "snappy",
              "gzip",
              "zstd",
              "none",
            ])
          ) : (
            <>
              {input("date_format", t("Date format", "날짜 형식"))}
              {input("datetime_format", t("Datetime format", "일시 형식"))}
            </>
          )}
          {["CSV", "TSV", "Excel XLSX"].includes(o.format) && (
            <>
              {input("null", t("Null representation", "결측치 표시"))}
              <label className="check">
                <input
                  type="checkbox"
                  checked={o.header}
                  onChange={(e) => edit("header", e.target.checked)}
                />
                {t("Include column headers", "컬럼 헤더 포함")}
              </label>
            </>
          )}
        </div>
        <button className="primary" disabled={running || busy} onClick={run}>
          <Play size={15} />
          {t("Generate file", "파일 생성")}
        </button>
        {err && <p role="alert">{err}</p>}
        {job && (
          <div className="job">
            <b>
              {term(job.status, t)} ·{" "}
              {Math.round((job.completed / job.total) * 100)}%
            </b>
            <progress value={job.completed} max={job.total} />
            <p>
              {job.completed.toLocaleString()} / {job.total.toLocaleString()}{" "}
              {t("rows", "행")} · {job.elapsed.toFixed(2)} s ·{" "}
              {Math.round(job.rate).toLocaleString()} {t("rows/s", "행/초")}
            </p>
            {job.error && <p role="alert">{job.error}</p>}
            {running ? (
              <button
                onClick={() =>
                  api("jobs/" + id + "/cancel", {}).catch((e) =>
                    error(String(e)),
                  )
                }
              >
                {t("Cancel generation", "생성 취소")}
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
                    {t("Download file", "파일 다운로드")}
                  </a>
                )}
                <button
                  onClick={async () => {
                    try {
                      await api("jobs/" + id, undefined, "DELETE");
                      sessionStorage.removeItem("job");
                      identify("");
                      status(null);
                    } catch (e) {
                      error(String(e));
                    }
                  }}
                >
                  <Trash2 size={15} />
                  {t("Delete file", "파일 삭제")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
