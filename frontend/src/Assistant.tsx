import { useEffect, useState } from "react";
import { api, dataset, type DS, type Preview, type Translate } from "./model";
import { Dialog } from "./Dialog";
import { Chart } from "./Preview";
import type { Language } from "./i18n";

type Turn = { role: "user" | "assistant"; content: string };
type Review = { original: DS; candidate: DS; preview: Preview };
type Status = { enabled: boolean; model: string; mcp_enabled: boolean };

function changes(before: DS, after: DS) {
  const rows: { field: string; before: string; after: string }[] = [];
  function compare(field: string, a: unknown, b: unknown) {
    const left = JSON.stringify(a),
      right = JSON.stringify(b);
    if (left !== right)
      rows.push({ field, before: left ?? "—", after: right ?? "—" });
  }
  for (const key of Object.keys(before) as (keyof DS)[]) {
    if (key !== "columns") compare(key, before[key], after[key]);
  }
  const names = new Set(
    [...before.columns, ...after.columns].map((c) => c.name),
  );
  for (const name of names) {
    const a = before.columns.find((c) => c.name === name),
      b = after.columns.find((c) => c.name === name);
    if (!a || !b) compare(name, a, b);
    else
      for (const key of Object.keys(a) as (keyof typeof a)[])
        compare(name + "." + key, a[key], b[key]);
  }
  compare(
    "columns.order",
    before.columns.map((c) => c.name),
    after.columns.map((c) => c.name),
  );
  return rows;
}

export function Assistant({
  privateMode,
  ds,
  lang,
  t,
  close,
  apply,
  undo,
}: {
  privateMode: boolean;
  ds: DS;
  lang: Language;
  t: Translate;
  close: () => void;
  apply: (next: DS) => void;
  undo?: () => void;
}) {
  const [status, setStatus] = useState<Status>(),
    [message, setMessage] = useState("");
  const [history, setHistory] = useState<Turn[]>([]),
    [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false);
  useEffect(() => {
    api("agent/status")
      .then(setStatus)
      .catch((e) => setError(String(e)));
  }, []);
  const config =
    '[mcp_servers.datamock]\nurl = "' +
    location.origin +
    '/api/mcp"\nbearer_token_env_var = "DATAMOCK_MCP_TOKEN"';
  async function send() {
    const content = message.trim();
    if (!content || busy) return;
    setBusy(true);
    setError("");
    setReview(undefined);
    const original = dataset.parse(ds);
    try {
      const result = await api("agent/chat", {
        dataset: review?.candidate ?? original,
        language: lang,
        message: content,
        history: history.slice(-8),
      });
      setHistory([
        ...history,
        { role: "user", content },
        { role: "assistant", content: result.message },
      ]);
      setMessage("");
      if (result.candidate)
        setReview({
          original,
          candidate: dataset.parse(result.candidate),
          preview: result.preview,
        });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  function accept() {
    if (!review) return;
    try {
      const stored = !privateMode && localStorage.getItem("datamock");
      if (
        changes(review.original, ds).length ||
        (stored &&
          changes(review.original, dataset.parse(JSON.parse(stored))).length)
      ) {
        setError(
          t("The schema has changed. Reload and request a new proposal."),
        );
        return;
      }
      apply(review.candidate);
      close();
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <Dialog title={t("AI Assistant")} closeLabel={t("Close")} close={close}>
      <div className="assistant pad">
        {!status && !error && <p>{t("Loading…")}</p>}
        {status &&
          (status.enabled ? (
            <>
              <p>
                {t(
                  "Your request and current schema are sent to the configured model.",
                )}{" "}
                <strong>{status.model}</strong>
              </p>
              {history.map((turn, i) => (
                <p key={i}>
                  <b>{turn.role === "user" ? t("You") : t("AI Assistant")}</b> ·{" "}
                  {turn.content}
                </p>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <label>
                  {t("Describe your dataset")}
                  <textarea
                    value={message}
                    maxLength={8000}
                    rows={3}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </label>
                <button className="primary" disabled={busy || !message.trim()}>
                  {busy ? t("Preparing proposal…") : t("Request proposal")}
                </button>
              </form>
            </>
          ) : (
            <p>
              {t(
                "Set DATAMOCK_MODEL_URL and DATAMOCK_MODEL on the server to enable the assistant.",
              )}
            </p>
          ))}
        {error && <p role="alert">{error}</p>}
        {review && (
          <>
            <h3>{t("Review changes")}</h3>
            <div className="assistant-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("Field")}</th>
                    <th>{t("Before")}</th>
                    <th>{t("After")}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes(review.original, review.candidate).map((r) => (
                    <tr key={r.field}>
                      <td>{r.field}</td>
                      <td>{r.before}</td>
                      <td>{r.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>{t("Candidate preview")}</h3>
            <div className="assistant-scroll">
              <table>
                <thead>
                  <tr>
                    {review.candidate.columns.map((c) => (
                      <th key={c.name}>{c.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {review.preview.rows.slice(0, 10).map((r, i) => (
                    <tr key={i}>
                      {review.candidate.columns.map((c) => (
                        <td key={c.name}>{String(r[c.name] ?? "NULL")}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Chart
              key={JSON.stringify(review.candidate)}
              data={review.preview}
              ds={review.candidate}
              t={t}
            />
            <button className="primary" onClick={accept}>
              {t("Apply proposal")}
            </button>
          </>
        )}
        {undo && (
          <button
            onClick={() => {
              undo();
              close();
            }}
          >
            {t("Undo last proposal")}
          </button>
        )}
        <details>
          <summary>{t("Connect an MCP client")}</summary>
          <p>
            {status?.mcp_enabled
              ? t("Use the same Bearer token in your client environment.")
              : t("Set DATAMOCK_MCP_TOKEN on the server to enable MCP.")}
          </p>
          <pre>{config}</pre>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(config);
                setCopied(true);
              } catch {
                setError(t("Select and copy the configuration above."));
              }
            }}
          >
            {copied ? t("Copied") : t("Copy configuration")}
          </button>
        </details>
      </div>
    </Dialog>
  );
}
