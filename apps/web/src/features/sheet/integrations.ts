import type { InstrumentId } from "@bugu-tunes/shared";

export interface Integration {
  id: string;
  name: string;
  homepage: string;
  icon?: string;
  description?: string;
  instruments: string[];
  targets: { web?: string; android?: string; windows?: string };
}

export function openTargets(
  apps: Integration[],
  instrument: InstrumentId,
  id: string,
  agent: string,
) {
  const platform = /Android/i.test(agent)
    ? "android"
    : /Windows NT/i.test(agent)
      ? "windows"
      : "web";
  const platforms = platform === "web" ? (["web"] as const) : ([platform, "web"] as const);
  return apps.flatMap((app) => {
    if (!app.instruments.includes(instrument)) return [];
    const links = platforms.flatMap((key) => {
      const target = app.targets[key];
      if (!target) return [];
      const url = new URL(target);
      url.searchParams.set("from", "bugu-tunes");
      url.searchParams.set("song_id", id);
      return [{ platform: key, href: url.href }];
    });
    return links.length ? [{ app, links }] : [];
  });
}
