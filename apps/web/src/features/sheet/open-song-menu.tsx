"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import apps from "../../../public/client/integrations.json";
import { openTargets } from "./integrations";
import type { InstrumentId } from "./notation";

export function OpenSongMenu({ id, instrument }: { id: string; instrument: InstrumentId }) {
  const { t } = useTranslation();
  const [agent, setAgent] = useState<string | null>(null);
  useEffect(() => setAgent(navigator.userAgent), []);
  const targets = agent === null ? [] : openTargets(apps, instrument, id, agent);
  if (!targets.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white/80 px-3 text-xs font-black text-ink/65 transition hover:bg-white hover:text-ink active:scale-95">
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 4h6v6m0-6L10 14m0-9H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" />
        </svg>
        {t("usage.openWith")}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <div className="w-64 max-w-[calc(100vw-40px)]">
          <p className="px-3 py-2 text-xs font-bold text-ink/60">{t("usage.openIn")}</p>
          {targets.map(({ app, links }) => {
            const identity = (
              <>
                {app.icon ? (
                  <img
                    src={app.icon}
                    alt=""
                    width={32}
                    height={32}
                    referrerPolicy="no-referrer"
                    className="size-8 shrink-0 rounded-xl object-contain"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="grid size-8 shrink-0 place-items-center rounded-xl bg-lilac/35"
                  >
                    {Array.from(app.name)[0]}
                  </span>
                )}
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {app.name}
                  <span className="block text-xs font-semibold text-ink/60">
                    {new URL(app.homepage).host}
                  </span>
                </span>
              </>
            );
            if (links.length === 1) {
              const { href } = links[0];
              return (
                <DropdownMenuItem key={app.id} asChild>
                  <a
                    href={href}
                    target={href.startsWith("https:") ? "_blank" : "_self"}
                    rel="noopener noreferrer"
                  >
                    {identity}
                    <span aria-hidden>↗</span>
                  </a>
                </DropdownMenuItem>
              );
            }
            return (
              <fieldset key={app.id} aria-label={app.name} className="min-w-0 px-3 py-2">
                <div className="flex items-center gap-2.5 text-sm font-bold text-ink/80">
                  {identity}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {links.map(({ platform, href }) => {
                    const label = t(`usage.target_${platform}`);
                    return (
                      <DropdownMenuItem
                        key={platform}
                        asChild
                        className="inline-flex min-h-10 flex-auto cursor-pointer items-center justify-center rounded-full bg-lilac/20 px-3 text-xs font-black text-ink outline-none transition data-highlighted:bg-ink data-highlighted:text-white"
                      >
                        <a
                          aria-label={`${app.name} · ${label}`}
                          href={href}
                          target={href.startsWith("https:") ? "_blank" : "_self"}
                          rel="noopener noreferrer"
                        >
                          {label}
                        </a>
                      </DropdownMenuItem>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/usage#integrations" prefetch={false}>
              {t("usage.integrations")} →
            </Link>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
