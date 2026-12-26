import { useTranslation } from "react-i18next";

export const groups = [
  { title: "integrations", pages: ["integrations", "protocol", "platforms"] },
  { title: "api", pages: ["song", "catalogs", "fields", "sync"] },
  { title: "guide", pages: ["rules", "credit", "notation"] },
] as const;

export type Chapter = (typeof groups)[number]["pages"][number];

export function UsageNav({ current, onChoose }: { current: Chapter; onChoose?: () => void }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("usage.contents")} className="space-y-5">
      {groups.map(({ title, pages }) => (
        <div key={title}>
          <h2 className="mb-1.5 px-4 text-xs font-black tracking-wide text-ink/60">
            {t(`usage.${title}`)}
          </h2>
          {pages.map((page) => (
            <a
              key={page}
              href={`#${page}`}
              aria-current={current === page ? "page" : undefined}
              onClick={onChoose}
              className="flex min-h-10 items-center justify-between gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold text-ink/80 hover:bg-white/80 aria-[current=page]:bg-ink aria-[current=page]:text-white aria-[current=page]:shadow-sm"
            >
              {t(`usage.${page === "integrations" ? "start" : page}`)}
              {current === page && (
                <span aria-hidden className="text-peach">
                  ♪
                </span>
              )}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}
