import { REPORT_REASONS, type Song, type SongReportReason } from "@bugu-tunes/shared";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/components/dialog";
import { fetchCurrentUser, reportSong } from "./api";
import { AuthDialog } from "./auth-dialog";

export function ReportButton({ song }: { song: Song }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [login, setLogin] = useState(false);
  const [reason, setReason] = useState<SongReportReason | null>(null);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason || busy) return;
    setBusy(true);
    setError("");
    try {
      await reportSong({ song_id: song.id, reason, description: description.trim() || undefined });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={t("report.title")}
        title={t("report.title")}
        className="grid size-10 shrink-0 place-items-center rounded-full text-ink/55 transition hover:bg-white/70 hover:text-ink active:scale-95"
        onClick={async () => {
          if (sent || (await fetchCurrentUser())) dialog.current?.showModal();
          else setLogin(true);
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0" />
        </svg>
      </button>
      {login && (
        <AuthDialog
          description={t("report.login")}
          onClose={async () => {
            setLogin(false);
            if (await fetchCurrentUser()) dialog.current?.showModal();
          }}
        />
      )}
      <Dialog ref={dialog}>
        {sent ? (
          <>
            <p role="status" className="font-black">
              {t("report.sent")}
            </p>
            <button
              type="button"
              className="mt-5 rounded-full bg-white px-5 py-2 font-bold"
              onClick={() => dialog.current?.close()}
            >
              {t("common.close")}
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            <h2 className="text-xl font-black">{t("report.title")}</h2>
            <p className="mt-1 text-sm font-bold text-ink/60 wrap-anywhere">{song.title}</p>
            <fieldset disabled={busy} className="my-4 flex flex-col gap-1.5 text-left">
              {REPORT_REASONS.map((value) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white/80 px-4 py-2.5 text-sm font-bold has-checked:ring-2 has-checked:ring-peach"
                >
                  <input
                    type="radio"
                    name="reason"
                    className="size-4 accent-ink"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                  />
                  {t(`report.${value}`)}
                </label>
              ))}
            </fieldset>
            <textarea
              rows={2}
              maxLength={200}
              disabled={busy}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-label={t("report.details")}
              placeholder={t("report.details")}
              className="w-full resize-none rounded-2xl bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-peach"
            />
            <p className="mt-1 text-xs font-semibold text-ink/65">{t("report.visibility")}</p>
            {error && (
              <p role="alert" className="mt-2 text-sm font-bold text-[#c0446b]">
                {error}
              </p>
            )}
            <div className="mt-4 flex justify-center gap-3 text-sm font-black">
              <button
                type="button"
                disabled={busy}
                className="rounded-full bg-white px-5 py-2.5"
                onClick={() => dialog.current?.close()}
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={!reason || busy}
                className="rounded-full bg-ink px-5 py-2.5 text-white disabled:opacity-40"
              >
                {busy ? t("common.busy") : t("report.submit")}
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
