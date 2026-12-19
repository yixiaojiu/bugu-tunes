"use client";

import type { AdminAnalyticsResponse } from "@bugu-tunes/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminGetAnalytics } from "@/features/community/api";

const RANGE_OPTIONS = [7, 14, 30] as const;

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

  const summary = useMemo(() => {
    const rows = report?.daily ?? [];
    if (rows.length === 0) {
      return {
        latestDay: null as string | null,
        latestAndroidUv: 0,
        latestAndroidRequests: 0,
        latestWindowsUv: 0,
        latestWindowsRequests: 0,
        latestWebUv: 0,
        latestWebRequests: 0,
        avgAndroidUv: 0,
        totalAndroidRequests: 0,
        maxAndroidUv: 1,
      };
    }
    const latest = rows[0];
    const totalAndroidUv = rows.reduce((acc, row) => acc + row.android_uv, 0);
    const totalAndroidRequests = rows.reduce((acc, row) => acc + row.android_requests, 0);
    const maxAndroidUv = Math.max(1, ...rows.map((row) => row.android_uv));
    return {
      latestDay: latest.day,
      latestAndroidUv: latest.android_uv,
      latestAndroidRequests: latest.android_requests,
      latestWindowsUv: latest.windows_uv,
      latestWindowsRequests: latest.windows_requests,
      latestWebUv: latest.web_uv,
      latestWebRequests: latest.web_requests,
      avgAndroidUv: Math.round(totalAndroidUv / rows.length),
      totalAndroidRequests,
      maxAndroidUv,
    };
  }, [report]);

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
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl bg-cream/85 p-3.5 ring-1 ring-[#f0d9c8]">
              <p className="text-xs font-bold text-ink/55">
                {t("admin.analyticsLatestAndroid", { day: summary.latestDay ?? "" })}
              </p>
              <p className="mt-1 text-2xl font-black text-ink">{summary.latestAndroidUv}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-ink/50">
                {t("admin.analyticsRequestsCount", { count: summary.latestAndroidRequests })}
              </p>
            </div>
            <div className="rounded-2xl bg-cream/85 p-3.5 ring-1 ring-[#f0d9c8]">
              <p className="text-xs font-bold text-ink/55">
                {t("admin.analyticsLatestWindows", { day: summary.latestDay ?? "" })}
              </p>
              <p className="mt-1 text-2xl font-black text-ink">{summary.latestWindowsUv}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-ink/50">
                {t("admin.analyticsRequestsCount", { count: summary.latestWindowsRequests })}
              </p>
            </div>
            <div className="rounded-2xl bg-cream/85 p-3.5 ring-1 ring-[#f0d9c8]">
              <p className="text-xs font-bold text-ink/55">
                {t("admin.analyticsAvgAndroid", { count: report.daily.length })}
              </p>
              <p className="mt-1 text-2xl font-black text-ink">{summary.avgAndroidUv}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-ink/50">
                {t("admin.analyticsRequestsCount", { count: summary.totalAndroidRequests })}
              </p>
            </div>
            <div className="rounded-2xl bg-cream/85 p-3.5 ring-1 ring-[#f0d9c8]">
              <p className="text-xs font-bold text-ink/55">
                {t("admin.analyticsLatestWeb", { day: summary.latestDay ?? "" })}
              </p>
              <p className="mt-1 text-2xl font-black text-ink">{summary.latestWebUv}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-ink/50">
                {t("admin.analyticsRequestsCount", { count: summary.latestWebRequests })}
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#f0d9c8] text-ink/55">
                  <th className="py-2 pr-3 font-black">{t("admin.analyticsColDay")}</th>
                  <th className="py-2 pr-3 font-black">{t("admin.analyticsColAndroidUv")}</th>
                  <th className="py-2 pr-3 font-black">{t("admin.analyticsColAndroidReq")}</th>
                  <th className="py-2 pr-3 font-black">{t("admin.analyticsColVersions")}</th>
                  <th className="py-2 pr-3 font-black">{t("admin.analyticsColWindows")}</th>
                  <th className="py-2 font-black">{t("admin.analyticsColWeb")}</th>
                </tr>
              </thead>
              <tbody>
                {report.daily.map((row) => {
                  const barWidth = Math.max(
                    row.android_uv > 0 ? 6 : 0,
                    Math.round((row.android_uv / summary.maxAndroidUv) * 100),
                  );
                  return (
                    <tr key={row.day} className="border-b border-[#f5e7dc]/80 last:border-b-0">
                      <td className="py-2.5 pr-3 font-mono font-bold text-ink/80">{row.day}</td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="w-10 font-black text-ink">{row.android_uv}</span>
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-[#f5e7dc]">
                            <div
                              className="h-full rounded-full bg-peach"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-ink/70">{row.android_requests}</td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {row.android_versions.length === 0 ? (
                            <span className="text-ink/35">—</span>
                          ) : (
                            row.android_versions.map((ver) => (
                              <span
                                key={`${ver.feed_version}-${ver.client_version}`}
                                className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-ink/75 ring-1 ring-[#e8d2c3]"
                              >
                                {ver.client_version} · {ver.uv}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-bold text-ink">
                            {row.windows_uv} / {row.windows_requests}
                          </span>
                          {row.windows_versions.map((ver) => (
                            <span
                              key={`win-${ver.feed_version}-${ver.client_version}`}
                              className="rounded-full bg-[#e6f3ff] px-2 py-0.5 text-[11px] font-bold text-[#286399]"
                            >
                              {ver.client_version} · {ver.uv}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 font-semibold text-ink/60">
                        {row.web_uv} / {row.web_requests}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  );
}
