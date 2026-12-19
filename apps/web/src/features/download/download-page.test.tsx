import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { expect, it } from "vitest";
import { i18n } from "@/i18n";
import { DownloadPage } from "./download-page";

it("未发布时只展示状态，不提供安装包链接", () => {
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <DownloadPage android={null} />
    </I18nextProvider>,
  );
  expect(html).toContain("即将发布");
  expect(html).not.toContain("下载 APK");
  expect(html).not.toContain('href="https:');
});

it("按清单顺序直接展示全部下载源和对应的提取码，每个链接都在新标签页打开", () => {
  const android = {
    versionName: "1.2.3",
    versionCode: 123,
    publishedAt: "2026-01-02T00:00:00.000Z",
    size: 1572864,
    notes: "优化试听",
    sha256: "ab".repeat(32),
    sources: [
      { name: "GitHub", url: "https://example.org/app.apk" },
      { name: "加速下载", url: "https://example.org/mirror" },
      { name: "网盘", url: "https://example.org/share", password: "1234" },
    ],
  };
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <DownloadPage android={android} windows={null} />
    </I18nextProvider>,
  );
  expect(html).toContain("v1.2.3 · 1.5 MB");
  expect(html).toContain("下载 APK");
  expect(html).toContain("Windows 怎么打开");
  expect(html).toContain("bugu_tunes.exe");
  expect(html).toContain("user_data/");
  expect(html).toContain("仍要运行");
  const links = html.split("<details")[0].match(/<a href="https:[^>]*>.*?<\/a>/g);
  expect(links).toHaveLength(android.sources.length);
  android.sources.forEach(({ name, url }, index) => {
    expect(links?.[index]).toContain(`href="${url}"`);
    expect(links?.[index]).toContain('target="_blank"');
    expect(links?.[index]).toContain('rel="noopener noreferrer"');
    expect(links?.[index]).toContain(name);
  });
  expect(html).toMatch(/网盘.*<\/a>.*提取码.*1234/);
  expect(html).toContain(android.notes);
  expect(html).toContain(android.sha256);
});

it("Windows 发布后展示版本号、压缩包下载源和新手教程", () => {
  const win = {
    versionName: "0.3.0",
    versionCode: 6,
    publishedAt: "2026-12-20T00:00:00.000Z",
    size: 13631488,
    notes: "首发 Windows 绿色便携版",
    sha256: "cd".repeat(32),
    sources: [{ name: "GitHub", url: "https://example.org/bugu-win.zip" }],
  };
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <DownloadPage android={null} windows={win} />
    </I18nextProvider>,
  );
  expect(html).toContain("v0.3.0 · 13.0 MB · x64 · ZIP");
  expect(html).toContain("下载 Windows 压缩包");
  expect(html).toContain("https://example.org/bugu-win.zip");
  expect(html).toContain("右键 → 全部解压缩");
  expect(html).toContain("① 更多信息");
});
