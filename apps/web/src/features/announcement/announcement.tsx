"use client";

import type { Announcement } from "@bugu-tunes/shared";
import Image from "next/image";
import { lazy, Suspense, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { announcementText, isExpired } from "./use-announcements";

const Markdown = lazy(() => import("react-markdown"));

export function AnnouncementIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5 shrink-0 text-[#c25a22]"
    >
      <path d="M3 9h5l10-5v16L8 15H3zM8 9v6m-4 0 2 6h4l-2-6m13-6q2 3 0 6" />
    </svg>
  );
}

export function AnnouncementMeta({ item, now }: { item: Announcement; now: number }) {
  const { t, i18n } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs font-bold text-ink/65">
      <span className="rounded-full bg-lilac/20 px-2 py-1 text-ink">
        {t(`announcements.${item.type}`)}
      </span>
      <time dateTime={item.publishedAt}>
        {new Date(item.publishedAt).toLocaleDateString(i18n.language)}
      </time>
      {isExpired(item, now)
        ? t("announcements.expired")
        : item.priority === "important" && (
            <span className="text-[#b54153]">{t("announcements.important")}</span>
          )}
    </span>
  );
}

export function AnnouncementDetail({
  item,
  now,
  close,
}: {
  item: Announcement;
  now: number;
  close: () => void;
}) {
  const { t, i18n } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const text = announcementText(item, i18n.language);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: 原生 dialog 支持 Esc 关闭
    <dialog
      ref={dialog}
      aria-labelledby="announcement-title"
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overscroll-contain rounded-[2rem] bg-cream p-0 text-ink shadow-xl backdrop:bg-ink/30 backdrop:backdrop-blur-sm"
    >
      <div className="relative px-6 pt-5 pb-7 text-left sm:px-8">
        <button
          type="button"
          aria-label={t("common.close")}
          onClick={() => dialog.current?.close()}
          className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-white text-2xl font-bold hover:bg-peach/20"
        >
          ×
        </button>
        <Image
          src="/yuno/announce.webp"
          alt=""
          width={100}
          height={100}
          unoptimized
          className="mx-auto"
        />
        <h2
          id="announcement-title"
          className="mt-3 text-center text-xl font-black text-balance wrap-anywhere"
        >
          {text.title}
        </h2>
        <div className="mt-2 flex justify-center">
          <AnnouncementMeta item={item} now={now} />
        </div>
        <div className="mt-5 space-y-3 leading-relaxed wrap-anywhere [&_a]:font-bold [&_a]:underline [&_a]:underline-offset-2 [&_img]:rounded-2xl [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc [&_pre]:overflow-x-auto [&_h2]:font-black [&_h3]:font-black">
          <Suspense fallback={<p>{t("announcements.loading")}</p>}>
            <Markdown
              skipHtml
              urlTransform={(url) => (/^https:\/\//i.test(url) ? url : undefined)}
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ),
              }}
            >
              {text.content}
            </Markdown>
          </Suspense>
        </div>
        {item.action && !isExpired(item, now) && (
          <div className="mt-6 text-center">
            <a
              href={item.action.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-full bg-ink px-6 py-2.5 font-black text-white hover:brightness-125"
            >
              {text.actionLabel} <span aria-hidden="true">↗</span>
            </a>
          </div>
        )}
      </div>
    </dialog>
  );
}
