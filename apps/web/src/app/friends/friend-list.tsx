"use client";

import Image from "next/image";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { GITHUB_REPO_URL } from "@/lib/site";

interface FriendLink {
  name: string;
  url: string;
  logo?: string;
  description?: string;
  author?: string;
  tags?: string[];
}

const colors = ["bg-peach/35", "bg-lilac/35", "bg-mint/35", "bg-sky/35", "bg-sakura/35"];

export function FriendList({ friends }: { friends: FriendLink[] }) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-5xl px-4 pt-7 pb-4 sm:pt-10">
      <title>{`${t("friends.title")} · ${t("site.name")}`}</title>
      <Link
        href="/"
        className="inline-flex rounded-full bg-white/65 px-4 py-1.5 text-sm font-bold text-ink/75 hover:bg-white"
      >
        {t("site.back")}
      </Link>
      <h1 className="mt-7 mb-6 text-3xl font-black sm:text-4xl">{t("friends.title")}</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {friends.map((friend, index) => (
          <li className="min-w-0" key={friend.url}>
            <a
              href={friend.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex h-full flex-col gap-3 rounded-3xl border border-white bg-white/75 p-5 wrap-anywhere shadow-[0_4px_0_rgba(75,58,85,0.06)] transition hover:-translate-y-0.5 hover:bg-white focus-visible:outline-2 focus-visible:outline-ink/70"
            >
              <div className="flex items-center gap-3">
                {friend.logo ? (
                  <img
                    src={friend.logo}
                    alt=""
                    width={52}
                    height={52}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="size-13 shrink-0 rounded-2xl object-contain"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`grid size-13 shrink-0 place-items-center rounded-2xl text-2xl font-black ${colors[index % colors.length]}`}
                  >
                    {Array.from(friend.name)[0]}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg leading-snug font-black">{friend.name}</h2>
                  {friend.author && (
                    <p className="mt-0.5 text-sm font-bold text-ink/65">{friend.author}</p>
                  )}
                </div>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-5 shrink-0 text-ink/45 transition group-hover:text-ink"
                >
                  <path d="M5 15 15 5M6 5h9v9" />
                </svg>
              </div>
              {friend.description && (
                <p className="text-sm leading-relaxed font-semibold text-ink/80">
                  {friend.description}
                </p>
              )}
              {friend.tags && (
                <div className="mt-auto flex flex-wrap gap-1.5">
                  {friend.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-ink/5 px-2.5 py-1 text-xs font-bold text-ink/70"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </a>
          </li>
        ))}
        <li>
          <a
            href={`${GITHUB_REPO_URL}/issues/new?template=friend-link.yml`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-full flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-ink/20 bg-white/30 p-5 text-center text-ink/80 transition hover:-translate-y-0.5 hover:border-ink/35 hover:bg-white/55 focus-visible:outline-2 focus-visible:outline-ink/70"
          >
            <Image
              src={friends.length > 0 ? "/yuno/wave.webp" : "/yuno/heart.webp"}
              alt=""
              width={104}
              height={104}
              unoptimized
            />
            {friends.length === 0 && <p className="font-bold">{t("friends.invite")}</p>}
            <span className="inline-flex items-center gap-1.5 font-black">
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="size-4"
              >
                <path d="M3 10h14M10 3v14" />
              </svg>
              {t("friends.apply")}
            </span>
          </a>
        </li>
      </ul>
    </main>
  );
}
