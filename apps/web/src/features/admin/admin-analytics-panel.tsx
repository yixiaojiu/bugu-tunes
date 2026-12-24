"use client";

import type { AdminAnalyticsResponse } from "@bugu-tunes/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminGetAnalytics } from "@/features/community/api";

const RANGE_OPTIONS = [7, 14, 30] as const;

const PLATFORMS = [
  ["android", "Android"],
  ["windows", "Windows"],
  ["web", "Web"],
] as const;

export function AdminAnalyticsPanel() {
  const { t } = useTranslation();
  const [days, setDays] = useState<(typeof RANGE_OPTIONS)[number]>(14);
  const [report, setReport] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeq = useRef(0);
  const load = useCallback(async (windowDays: number) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const next = await adminGetAnalytics(windowDays);
      if (seq === requestSeq.current) {
        setReport(next);
      }
    } catch (err) {
      if (seq === requestSeq.current) {
        setError((err as Error).message);
      }
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void load(days);
    return () => {
      requestSeq.current++;
    };
  }, [days, load]);

  return (
    <section className="mt-10 rounded-[2rem] bg-white/75 p-5 ring-1 ring-white sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{t("admin.analyticsTitle")}</h2>
          <p className="mt-1 text-xs font-semibold text-ink/55">{t("admin.analyticsIntro")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              disabled={loading}
              onClick={() => setDays(option)}
              className={`rounded-full px-3 py-1 text-xs font-black transition ${
                days === option
                  ? "bg-peach text-white shadow-[0_2px_0_#e07f4a]"
                  : "bg-white text-ink/65 ring-1 ring-[#e8d2c3] hover:bg-cream"
              }`}
            >
              {t("admin.analyticsDays", { count: option })}
            </button>
          ))}
          <button
            type="button"
            disabled={loading}
            onClick={() => void load(days)}
            className="rounded-full bg-white px-3 py-1 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3] hover:bg-cream"
          >
            {t("admin.analyticsRefresh")}
          </button>
        </div>
      </div>

      {error !== null && (
        <p className="mt-4 rounded-2xl bg-[#ffe7ef] px-4 py-2.5 text-xs font-bold text-[#c0446b]">
          {error}
        </p>
      )}

      {loading && report === null ? (
        <p className="py-8 text-center text-sm font-bold text-ink/50">{t("admin.loading")}</p>
      ) : report !== null && !report.configured ? (
        <p className="mt-4 rounded-2xl bg-cream/80 px-4 py-3 text-xs font-semibold text-ink/65">
          {t("admin.analyticsUnconfigured")}
        </p>
      ) : report !== null && report.daily.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-cream/80 px-4 py-6 text-center text-xs font-semibold text-ink/55">
          {t("admin.analyticsEmpty")}
        </p>
      ) : report !== null ? (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {PLATFORMS.map(([platform, label]) => {
              const latest = report.daily[0];
              const totalPv = report.daily.reduce(
                (sum, row) => sum + row[`${platform}_requests`],
                0,
              );
              const totalUv = report.daily.reduce((sum, row) => sum + row[`${platform}_uv`], 0);
              return (
                <div key={platform} className="rounded-2xl bg-cream/85 p-3.5 ring-1 ring-[#f0d9c8]">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-black">{label}</span>
                    <span className="text-xs font-bold text-ink/55">{latest.day}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 text-lg font-black tabular-nums">
                    <span>PV {latest[`${platform}_requests`]}</span>
                    <span>UV {latest[`${platform}_uv`]}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-ink/65">
                    {t("admin.analyticsSummary", {
                      pv: totalPv,
                      uv: Math.round(totalUv / report.daily.length),
                    })}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#f0d9c8] text-ink/65">
                  <th className="py-2 pr-3 font-black">{t("admin.analyticsColDay")}</th>
                  {PLATFORMS.map(([platform, label]) => (
                    <th key={platform} className="py-2 pr-3 font-black">
                      {label} · PV / UV
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.daily.map((row) => (
                  <tr
                    key={row.day}
                    className="border-b border-[#f5e7dc]/80 align-top last:border-b-0"
                  >
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono font-bold text-ink/80">
                      {row.day}
                    </td>
                    {PLATFORMS.map(([platform]) => (
                      <td key={platform} className="py-2.5 pr-3">
                        <div className="font-black">
                          {row[`${platform}_requests`]} / {row[`${platform}_uv`]}
                        </div>
                        {platform !== "web" &&
                          row[`${platform}_versions`].map((ver) => (
                            <div
                              key={ver.client_version}
                              className="mt-1 text-[11px] font-semibold text-ink/65"
                            >
                              {ver.client_version} · {ver.requests} / {ver.uv}
                            </div>
                          ))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  );
}
