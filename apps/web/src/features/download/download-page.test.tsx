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
      <DownloadPage android={android} />
    </I18nextProvider>,
  );
  expect(html).not.toContain("即将发布");
  expect(html).toContain("v1.2.3 · 1.5 MB");
  expect(html).toContain("下载 APK");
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
