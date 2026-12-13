import assert from "node:assert/strict";
import { test } from "node:test";
import { clientVersion, mergeRelease, parseSources, releaseTargets } from "../scripts/release.mjs";

test("统一和 Android 专用 Tag 都只选择已经接入的 Android", () => {
  const { versionName } = clientVersion();
  assert.deepEqual(releaseTargets(`client-v${versionName}`, versionName), ["android"]);
  assert.deepEqual(releaseTargets(`client-android-v${versionName}`, versionName), ["android"]);
});

test("暂未支持的平台、格式错误和版本不一致均不能触发 Android 发版", () => {
  for (const tag of ["client-windows-v0.3.0", "client-macos-v0.3.0", "client-ios-v0.3.0"]) {
    assert.throws(() => releaseTargets(tag, "0.3.0"), /Unsupported client platform/);
  }
  assert.throws(() => releaseTargets("client-v0.3.0-beta", "0.3.0"), /Expected/);
  assert.throws(() => releaseTargets("client-android-v0.3.1", "0.3.0"), /pubspec/);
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
