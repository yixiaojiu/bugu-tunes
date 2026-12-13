"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_INSTRUMENT,
  getInstrumentGuide,
  instrumentGuides,
  LAST_SONG_URL_STORAGE_KEY,
} from "@/features/guide/guides";
import { usePageTitle } from "@/i18n/provider";

const BACK_LINK_CLASS =
  "inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white transition hover:bg-white";
const TIP_CARD_CLASS = "rounded-[2rem] bg-white/65 p-4 ring-1 ring-white sm:p-6";
const STEP_BADGE_CLASS =
  "grid size-6 shrink-0 place-items-center rounded-full bg-peach text-xs font-black text-white";

/**
 * 乐器弹奏指南页主体：按 ?instrument= 匹配对应乐器指南，未传参数时默认展示竖笛。
 * 未来游戏新增乐器时，在 instrumentGuides 中追加配置即可自动扩展与展示切换条。
 */
export function GuideDetail() {
  const { t } = useTranslation();
  const instrument = useSearchParams().get("instrument");
  const guides = useMemo(() => instrumentGuides(t), [t]);
  const guide = getInstrumentGuide(instrument, guides);
  const guideList = Object.values(guides);
  const [backSongUrl, setBackSongUrl] = useState<string | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem(LAST_SONG_URL_STORAGE_KEY);
    if (saved?.startsWith("/song?")) {
      setBackSongUrl(saved);
    }
  }, []);

  usePageTitle(guide ? t("guide.pageTitle", { title: guide.title }) : t("guide.missing"));

  if (guide === undefined) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-black">{t("guide.missing")}</h1>
        <p className="mt-2 font-semibold text-ink/55">{t("guide.soon")}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href={`/guide?instrument=${DEFAULT_INSTRUMENT}`} className={BACK_LINK_CLASS}>
            {t("guide.open")}
          </Link>
          <Link href="/" className={BACK_LINK_CLASS}>
            {t("site.goBack")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {backSongUrl !== null && (
          <Link href={backSongUrl} className={BACK_LINK_CLASS}>
            {t("site.backSong")}
          </Link>
        )}
        <Link href="/" className={BACK_LINK_CLASS}>
          {backSongUrl !== null ? t("library.title") : t("site.back")}
        </Link>
      </div>

      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-black sm:text-4xl">{guide.title}</h1>
          <span className="rounded-full bg-peach/15 px-3 py-1 text-xs font-black text-[#d46f38]">
            {guide.name}
          </span>
        </div>
        <p className="mt-1 font-semibold text-ink/55">{guide.subtitle}</p>
        <p className="mt-3 text-sm font-semibold text-ink/70">{guide.intro}</p>
      </header>

      {guideList.length > 1 && (
        <nav aria-label={t("guide.switch")} className="mb-5 flex flex-wrap gap-2">
          {guideList.map((item) => (
            <Link
              key={item.id}
              href={`/guide?instrument=${item.id}`}
              prefetch={false}
              className={`rounded-full px-4 py-1.5 text-sm font-black transition ${
                item.id === guide.id
                  ? "bg-white text-ink shadow-[0_3px_0_#f0d9c8]"
                  : "bg-white/50 text-ink/60 ring-1 ring-white hover:bg-white/80"
              }`}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      )}

      <div className="space-y-4">
        {guide.tips.map((tip, index) => (
          <section key={tip.id} className={TIP_CARD_CLASS}>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className={STEP_BADGE_CLASS}>{index + 1}</span>
              <h2 className="text-lg font-black">{tip.title}</h2>
              <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-bold text-ink/60">
                {tip.tag}
              </span>
            </div>
            <p className="mb-3 text-sm font-bold text-ink/75">{tip.summary}</p>
            <ul className="space-y-2 text-sm font-semibold text-ink/65">
              {tip.points.map((point) => (
                <li key={point} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-peach" aria-hidden />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            {tip.example !== undefined && (
              <div className="mt-4 rounded-2xl bg-cream/85 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-ink/50">{tip.example.label}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {tip.example.keys.map((token, tokenIndex) =>
                      token === "→" || token === "+" || token === "·" || token === "—" ? (
                        <span
                          // biome-ignore lint/suspicious/noArrayIndexKey: 固定演示符号顺序
                          key={tokenIndex}
                          className="px-0.5 text-xs font-black text-ink/45"
                        >
                          {token}
                        </span>
                      ) : (
                        <span
                          // biome-ignore lint/suspicious/noArrayIndexKey: 固定演示按键顺序
                          key={tokenIndex}
                          className="grid min-w-7 place-items-center rounded-lg bg-white px-2 py-1 text-xs font-black text-ink shadow-[0_2px_0_#f0d9c8]"
                        >
                          {token}
                        </span>
                      ),
                    )}
                  </div>
                </div>
                <p className="mt-2 text-xs font-semibold text-ink/55">{tip.example.note}</p>
              </div>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}
