import { describe, expect, it } from "vitest";
import { parseApplication, validateIntegrations } from "../../../scripts/integrations.mjs";
import { openTargets } from "./integrations";

const form = `### 应用名称

Player

### 应用标识

player

### 应用官网

https://example.com

### 支持乐器

竖笛, 音乐地砖

### Web 接入地址

https://example.com/import

### Android 接入地址

bugu-player://import

### Windows 接入地址

_No response_`;

describe("接入申请和打开方式", () => {
  const app = parseApplication(form);
  it("按乐器和系统选用目标，只传来源和公开 ID", () => {
    validateIntegrations([app]);
    expect(app.instruments).toEqual(["recorder", "music_tiles"]);
    expect(openTargets([app], "guitar", "abcdefgh", "Android")).toEqual([]);
    const android = {
      platform: "android",
      href: "bugu-player://import?from=bugu-tunes&song_id=abcdefgh",
    };
    const web = {
      platform: "web",
      href: "https://example.com/import?from=bugu-tunes&song_id=abcdefgh",
    };
    expect(openTargets([app], "recorder", "abcdefgh", "Android")).toEqual([
      { app, links: [android, web] },
    ]);
    expect(openTargets([app], "music_tiles", "abcdefgh", "Windows NT")).toEqual([
      { app, links: [web] },
    ]);
    const multi = { ...app, targets: { ...app.targets, windows: "https://example.com/windows" } };
    expect(openTargets([multi], "recorder", "abcdefgh", "Windows NT")).toEqual([
      {
        app: multi,
        links: [
          {
            platform: "windows",
            href: "https://example.com/windows?from=bugu-tunes&song_id=abcdefgh",
          },
          web,
        ],
      },
    ]);
    expect(openTargets([multi], "recorder", "abcdefgh", "Macintosh")).toEqual([
      { app: multi, links: [web] },
    ]);
    expect(
      openTargets(
        [{ ...app, targets: { windows: "bugu-player://import" } }],
        "recorder",
        "abcdefgh",
        "Macintosh",
      ),
    ).toEqual([]);
  });
  it("拒绝重复标识、未知协议、跨站地址和预填参数", () => {
    expect(() => validateIntegrations([app, app])).toThrow();
    for (const targets of [
      {},
      { web: "javascript:alert(1)" },
      { web: "https://example.com@others.example" },
      { windows: "file:///x" },
      { android: "bugu-other://import" },
      { web: "https://example.com/?id=a" },
    ]) {
      expect(() => validateIntegrations([{ ...app, targets }])).toThrow();
    }
    expect(() => parseApplication(`${form}\n### 应用名称\nOther`)).toThrow();
  });
});
