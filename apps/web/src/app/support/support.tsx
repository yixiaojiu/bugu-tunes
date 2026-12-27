"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StarIcon } from "@/components/decorations";
import { API_BASE_URL, isCommunityApiEnabled } from "@/features/community/api";
import { afdianUrl } from "./profile";

// supporters.json 仅登记同意公开的昵称和可选头像，不从赞助接口导入个人资料。
interface Supporter {
  name: string;
  avatar?: string;
}

export function Support({ supporters }: { supporters: Supporter[] }) {
  const { t } = useTranslation();
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!isCommunityApiEnabled()) return;
    const controller = new AbortController();
    async function loadCount() {
      const response = await fetch(`${API_BASE_URL}/api/v1/support`, {
        credentials: "omit",
        signal: controller.signal,
      });
      if (response.ok) setCount((await response.json()).count);
    }
    void loadCount().catch(() => setCount(null));
    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-7 pb-4 sm:pt-10">
      <title>{`${t("support.title")} · ${t("site.name")}`}</title>
      <Link
        href="/"
        className="inline-flex rounded-full bg-white/65 px-4 py-1.5 text-sm font-bold text-ink/75 hover:bg-white"
      >
        {t("site.back")}
      </Link>
      <div className="relative mx-auto mt-3 w-fit sm:mt-6">
        <StarIcon filled className="absolute top-1/3 -left-10 size-7 -rotate-12" />
        <span aria-hidden className="absolute top-1/2 -left-5 text-lg text-white">
          ✦
        </span>
        <Image
          src="/yuno/heart.webp"
          alt=""
          width={172}
          height={172}
          className="w-36 sm:w-43"
          unoptimized
        />
        <StarIcon filled className="absolute top-2/5 -right-9 size-6 rotate-15" />
        <span aria-hidden className="absolute top-1/5 -right-4 text-2xl text-white">
          ✦
        </span>
      </div>
      <section className="relative -mt-2 rounded-[2rem] border-2 border-white bg-white/75 px-5 py-8 text-center shadow-[0_5px_0_rgba(75,58,85,0.06)] sm:px-12 sm:py-10">
        <h1 className="text-2xl font-black text-balance sm:text-4xl">{t("support.heading")}</h1>
        <p className="mx-auto mt-4 max-w-lg text-sm leading-7 font-semibold text-pretty text-ink/80 sm:text-base">
          {t("support.intro")}
        </p>
        <a
          href={afdianUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-peach px-7 py-3 font-black shadow-[0_4px_0_#e98047] transition hover:-translate-y-0.5 hover:bg-[#ffb180] active:translate-y-0.5"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-5 fill-current">
            <path
              d="M14 2 4 14h7l-1 8 10-12h-7Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          {t("support.action")}
          <span aria-hidden>↗</span>
        </a>
        <p className="mt-4 text-sm font-semibold text-ink/65">{t("support.free")}</p>
        {count !== null && count > 0 && (
          <p className="mt-6 border-t border-dashed border-ink/15 pt-5 font-bold">
            {t("support.thanks", { count })}
          </p>
        )}
      </section>
      {supporters.length > 0 && (
        <section className="mt-10 text-center">
          <h2 className="text-xl font-black">{t("support.credits")}</h2>
          <ul className="mt-4 flex flex-wrap justify-center gap-3">
            {supporters.map(({ name, avatar }) => (
              <li
                key={name}
                className="flex max-w-full items-center gap-2 rounded-full border border-white bg-white/70 px-4 py-2 font-bold wrap-anywhere"
              >
                {avatar && (
                  <img
                    src={avatar}
                    alt=""
                    width={32}
                    height={32}
                    className="size-8 shrink-0 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                  />
                )}
                {name}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm font-semibold text-ink/70">{t("support.consent")}</p>
        </section>
      )}
    </main>
  );
}
