"use client";

import type { Announcement } from "@bugu-tunes/shared";
import { useEffect, useEffectEvent, useState } from "react";

const READ_KEY = "bugu-tunes:read-announcements";
let pending: Promise<Announcement[]> | null = null;

// 复用浏览器的 15 分钟 HTTP 缓存，首页和历史页共用进行中的请求。
function fetchAnnouncements(): Promise<Announcement[]> {
  pending ??= fetch("/announcements.json")
    .then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      const items: Announcement[] = await response.json();
      return items
        .filter((item) => !item.targets || item.targets.some((t) => t.platform === "web"))
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function announcementText(item: Announcement, language: string) {
  const translated =
    language === "zh-TW" || language === "en" || language === "ja"
      ? item.translations?.[language]
      : undefined;
  return (
    translated ?? { title: item.title, content: item.content, actionLabel: item.action?.label }
  );
}

export function isExpired(item: Announcement, now: number) {
  return item.expiresAt !== undefined && Date.parse(item.expiresAt) <= now;
}

function readIds(): string[] {
  return JSON.parse(localStorage.getItem(READ_KEY) ?? "[]");
}

// 清单已经按发布时间倒序。关闭一条时，当前这批未读只在历史页保留提示。
export function selectAnnouncements(
  items: Announcement[],
  now: number,
  read: string[],
  hidden: string[],
) {
  const history = items.filter((item) => Date.parse(item.publishedAt) <= now);
  const unread = history.filter((item) => !isExpired(item, now) && !read.includes(item.id));
  const visible = unread.filter((item) => !hidden.includes(item.id));
  const banner = visible.find((item) => item.priority === "important") ?? visible[0];
  return { history, unread, banner };
}

export function useAnnouncements() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [now, setNow] = useState(0);
  const [read, setRead] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [detail, setDetail] = useState<Announcement | null>(null);
  const { history, unread, banner } = selectAnnouncements(items, now, read, hidden);

  const syncRead = useEffectEvent(() => {
    const ids = readIds();
    if (banner && ids.includes(banner.id)) setHidden(unread.map((entry) => entry.id));
    setRead(ids);
  });

  useEffect(() => {
    let active = true;
    function load() {
      if (document.hidden) return;
      setNow(Date.now());
      syncRead();
      fetchAnnouncements()
        .then((result) => {
          if (!active) return;
          setItems(result);
          setNow(Date.now());
          setStatus("ready");
        })
        .catch(() => {
          if (active) setStatus("failed");
        });
    }
    function sync(event: StorageEvent) {
      if (event.key === READ_KEY) syncRead();
    }
    load();
    window.addEventListener("storage", sync);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  // 到点只重新判定本地清单，不轮询 CDN。
  useEffect(() => {
    let next = Infinity;
    for (const item of items) {
      for (const date of [item.publishedAt, item.expiresAt]) {
        if (date && Date.parse(date) > now) next = Math.min(next, Date.parse(date));
      }
    }
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(next - Date.now(), 2147483647));
    return () => clearTimeout(timer);
  }, [items, now]);

  function markRead(item: Announcement) {
    if (item === banner) setHidden(unread.map((entry) => entry.id));
    const ids = readIds();
    if (!ids.includes(item.id)) {
      ids.push(item.id);
      localStorage.setItem(READ_KEY, JSON.stringify(ids));
      setRead(ids);
    }
  }
  function open(item: Announcement) {
    markRead(item);
    setDetail(item);
  }

  return {
    status,
    history,
    now,
    unread,
    banner,
    markRead,
    detail,
    open,
    close: () => setDetail(null),
  };
}
