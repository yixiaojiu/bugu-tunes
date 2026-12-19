import assert from "node:assert/strict";
import { test } from "node:test";
import { clientVersion, mergeRelease, parseSources, releaseTargets } from "../scripts/release.mjs";
import { shouldIncludeReleaseEntry } from "../windows/package-release.mjs";

test("统一 Tag 选择全部已接入平台，单平台 Tag 仅选择对应平台", () => {
  const { versionName } = clientVersion();
  assert.deepEqual(releaseTargets(`client-v${versionName}`, versionName), ["android", "windows"]);
  assert.deepEqual(releaseTargets(`client-android-v${versionName}`, versionName), ["android"]);
  assert.deepEqual(releaseTargets(`client-windows-v${versionName}`, versionName), ["windows"]);
});

test("暂未支持的平台、格式错误和版本不一致均不能触发发版", () => {
  for (const tag of ["client-macos-v0.3.0", "client-ios-v0.3.0"]) {
    assert.throws(() => releaseTargets(tag, "0.3.0"), /Unsupported client platform/);
  }
  assert.throws(() => releaseTargets("client-v0.3.0-beta", "0.3.0"), /Expected/);
  assert.throws(() => releaseTargets("client-android-v0.3.1", "0.3.0"), /pubspec/);
  assert.throws(() => releaseTargets("client-windows-v0.3.1", "0.3.0"), /pubspec/);
});

test("保留下载源的优先顺序、查询参数、提取码前导零", () => {
  const sources = parseSources([
    "加速=https://mirror.example/app.apk?v=3",
    "蓝奏云=https://share.example/app",
    "--password",
    "0023",
    "GitHub=https://downloads.example/app.apk",
  ]);
  assert.deepEqual(sources, [
    { name: "加速", url: "https://mirror.example/app.apk?v=3" },
    { name: "蓝奏云", url: "https://share.example/app", password: "0023" },
    { name: "GitHub", url: "https://downloads.example/app.apk" },
  ]);
  assert.throws(() => parseSources([]));
  assert.throws(() => parseSources(["test=http://mirror.example/app.apk"]));
  assert.throws(() => parseSources(["test=https://user:pass@mirror.example/app.apk"]));
  assert.throws(() => parseSources(["test=https://share.example/app", "--password"]));
});

const manifest = { android: { versionCode: 2 }, windows: { versionCode: 7 }, macos: null };
const file = { size: 1024, sha256: "a".repeat(64) };
const draft = { ...file, filename: "test.apk", versionCode: 3, versionName: "0.3.0" };
const sources = parseSources(["GitHub=https://downloads.example/app.apk"]);

test("只合并目标平台，保留其他平台版本，不把草稿文件名写进 CDN 清单", () => {
  const next = mergeRelease(manifest, "android", draft, file, "更新说明", sources);
  assert.deepEqual(next.windows, manifest.windows);
  assert.equal(next.macos, null);
  assert.equal(manifest.android.versionCode, 2);
  assert.deepEqual(next.android, {
    ...file,
    versionName: "0.3.0",
    versionCode: 3,
    notes: "更新说明",
    sources,
    publishedAt: new Date(next.android.publishedAt).toISOString(),
  });
});

test("Windows 合并发布保留 Android，且打包过滤排除测试程序与用户数据", () => {
  const winDraft = { ...file, filename: "bugu-tunes-0.3.0-windows-x64.zip", versionCode: 8, versionName: "0.3.0" };
  const winSources = parseSources(["GitHub=https://downloads.example/bugu-win.zip"]);
  const next = mergeRelease(manifest, "windows", winDraft, file, "Windows 更新", winSources);
  assert.deepEqual(next.android, manifest.android);
  assert.equal(next.windows.versionCode, 8);
  assert.equal(next.windows.notes, "Windows 更新");

  assert.equal(shouldIncludeReleaseEntry("bugu_tunes.exe"), true);
  assert.equal(shouldIncludeReleaseEntry("flutter_windows.dll"), true);
  assert.equal(shouldIncludeReleaseEntry("data"), true);
  assert.equal(shouldIncludeReleaseEntry("bugu_windows_tests.exe"), false);
  assert.equal(shouldIncludeReleaseEntry("user_data"), false);
  assert.equal(shouldIncludeReleaseEntry("bugu_tunes.pdb"), false);
  assert.equal(shouldIncludeReleaseEntry("flutter_windows.lib"), false);
});

test("拒绝旧构建、重复构建和签名后被替换的文件", () => {
  for (const versionCode of [1, 2]) {
    assert.throws(
      () => mergeRelease(manifest, "android", { ...draft, versionCode }, file, "更新", sources),
      /versionCode/,
    );
  }
  for (const changed of [
    { ...file, size: 2048 },
    { ...file, sha256: "b".repeat(64) },
  ]) {
    assert.throws(
      () => mergeRelease(manifest, "android", draft, changed, "更新", sources),
      /mismatch/,
    );
  }
});
