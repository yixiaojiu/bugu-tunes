import type { SongReportGroup } from "@bugu-tunes/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { updateSongReport } from "./api";

export function SongReportDetails({
  report,
  author = false,
}: {
  report: SongReportGroup;
  author?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState(report.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function mark(next: "read" | "resolved") {
    setBusy(true);
    setError("");
    try {
      await updateSongReport(report.last_id, next);
      setStatus(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="mt-2 rounded-2xl bg-cream/75 px-3 py-2 text-sm text-ink"
      onToggle={(event) => {
        if (author && event.currentTarget.open && status === "unread" && !busy) void mark("read");
      }}
    >
      <summary className="cursor-pointer font-bold">
        <span className={status === "unread" ? "text-[#b53c5f]" : "text-ink/65"}>
          {t(`report.${status}`)}
        </span>
        {" · "}
        {t(`report.${report.reason}`)}
        {" · "}
        {t("report.players", { total: report.reporter_count })}
      </summary>
      {status !== "forwarded" && (
        <p className="mt-2 text-xs font-semibold text-ink/60">
          {t("report.version", { date: new Date(report.version).toLocaleString(i18n.language) })}
        </p>
      )}
      <ul className="mt-2 max-h-64 space-y-1 overflow-auto">
        {report.entries.map((entry) => (
          <li key={entry.id} className="rounded-xl bg-white/75 px-3 py-2">
            <time className="text-xs text-ink/65" dateTime={entry.created_at}>
              {new Date(entry.created_at).toLocaleString(i18n.language)}
            </time>
            {entry.description && (
              <p className="whitespace-pre-wrap wrap-anywhere">{entry.description}</p>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-[#b53c5f]">
          {error}
        </p>
      )}
      {author && status !== "resolved" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void mark("resolved")}
          className="mt-2 rounded-full bg-white px-3 py-1 font-bold ring-1 ring-[#e8d2c3] disabled:opacity-50"
        >
          {t("report.resolve")}
        </button>
      )}
    </details>
  );
}
