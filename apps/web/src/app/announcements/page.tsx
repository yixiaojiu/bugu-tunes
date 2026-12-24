"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import { AnnouncementDetail, AnnouncementMeta } from "@/features/announcement/announcement";
import { announcementText, useAnnouncements } from "@/features/announcement/use-announcements";

export default function AnnouncementsPage() {
  const { t, i18n } = useTranslation();
  const { history, status, unread, open, detail, now, close } = useAnnouncements();
  return (
    <main className="mx-auto max-w-2xl px-4 pt-7 pb-4 sm:pt-10">
      <title>{`${t("announcements.title")} · ${t("site.name")}`}</title>
      <Link
        href="/"
        className="inline-flex rounded-full bg-white/65 px-4 py-1.5 text-sm font-bold text-ink/75 hover:bg-white"
      >
        {t("site.back")}
      </Link>
      <h1 className="mt-7 mb-6 text-3xl font-black sm:text-4xl">{t("announcements.title")}</h1>
      {history.length === 0 && (
        <p role="status" className="rounded-3xl bg-white/60 p-8 text-center font-bold text-ink/75">
          {status === "ready" ? t("announcements.empty") : t(`announcements.${status}`)}
        </p>
      )}
      <ul className="space-y-3">
        {history.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => open(item)}
              className="flex w-full items-center gap-3 rounded-3xl bg-white/75 p-5 text-left shadow-[0_4px_0_rgba(75,58,85,0.06)] ring-1 ring-white hover:bg-white"
            >
              <span className="min-w-0 flex-1">
                <AnnouncementMeta item={item} now={now} />
                <span className="mt-2 block text-lg font-black wrap-anywhere">
                  {unread.includes(item) && (
                    <span className="mr-2 inline-block size-2 align-middle rounded-full bg-[#ef5681]">
                      <span className="sr-only">{t("announcements.unread")}</span>
                    </span>
                  )}
                  {announcementText(item, i18n.language).title}
                </span>
              </span>
              <span aria-hidden="true" className="text-2xl text-ink/50">
                ›
              </span>
            </button>
          </li>
        ))}
      </ul>
      {detail && <AnnouncementDetail item={detail} now={now} close={close} />}
    </main>
  );
}
