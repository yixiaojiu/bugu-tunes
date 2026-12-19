import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const platforms = ["android", "windows"];

export function clientVersion() {
  const pubspec = readFileSync(resolve(root, "apps/client/pubspec.yaml"), "utf8");
  const match = /^version: (\d+\.\d+\.\d+)\+([1-9]\d*)$/m.exec(pubspec);
  if (!match) throw new Error("Expected pubspec version: X.Y.Z+BUILD");
  return { versionName: match[1], versionCode: Number(match[2]) };
}

export function releaseTargets(tag, versionName) {
  const match = /^client(?:-([a-z]+))?-v(\d+\.\d+\.\d+)$/.exec(tag);
  if (!match) throw new Error("Expected client-vX.Y.Z or client-PLATFORM-vX.Y.Z");
  const [, platform, version] = match;
  if (platform && !platforms.includes(platform)) {
    throw new Error(`Unsupported client platform: ${platform}`);
  }
  if (version !== versionName) throw new Error(`Tag does not match pubspec ${versionName}`);
  return platform ? [platform] : platforms;
}

export function parseSources(args) {
  const sources = [];
  for (let i = 0; i < args.length; i++) {
    const entry = args[i];
    const separator = entry.indexOf("=");
    if (separator < 1) throw new Error("Expected NAME=https://…");
    const name = entry.slice(0, separator).trim();
    const url = new URL(entry.slice(separator + 1));
    if (!name || url.protocol !== "https:" || url.username || url.password) {
      throw new Error("Invalid download source");
    }
    const source = { name, url: url.href };
    if (args[i + 1] === "--password") {
      const password = args[i + 2];
      if (!password?.trim()) throw new Error("Expected a public download code after --password");
      source.password = password;
      i += 2;
    }
    sources.push(source);
  }
  if (!sources.length) throw new Error("At least one download source is required");
  return sources;
}

export function fileInfo(file) {
  const bytes = readFileSync(file);
  return { size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}

export function checkBuild(manifest, platform, versionCode) {
  const previous = manifest[platform];
  if (previous && versionCode <= previous.versionCode) {
    throw new Error(`Increase ${platform} versionCode above ${previous.versionCode}`);
  }
}

// 合并时以当前网站清单为准，避免签名后其他平台发版造成数据丢失。
export function mergeRelease(manifest, platform, draft, file, notes, sources) {
  checkBuild(manifest, platform, draft.versionCode);
  if (draft.sha256 !== file.sha256 || draft.size !== file.size) {
    throw new Error("Signed file and draft mismatch");
  }
  const { versionCode, versionName } = draft;
  return {
    ...manifest,
    [platform]: {
      versionCode,
      versionName,
      publishedAt: new Date().toISOString(),
      notes,
      ...file,
      sources,
    },
  };
}

if (import.meta.main) {
  const [command, target, notes, flag, ...args] = process.argv.slice(2);
  const manifest = JSON.parse(
    readFileSync(resolve(root, "apps/web/public/client/version.json"), "utf8"),
  );
  if (command === "plan") {
    const { versionName, versionCode } = clientVersion();
    const targets = releaseTargets(target, versionName);
    for (const platform of targets) checkBuild(manifest, platform, versionCode);
    console.log(JSON.stringify(targets));
  } else if (
    command === "manifest" &&
    platforms.includes(target) &&
    notes?.trim() &&
    flag === "--sources"
  ) {
    const dir = resolve(root, "output", target);
    const draft = JSON.parse(readFileSync(resolve(dir, "version.draft.json"), "utf8"));
    const file = fileInfo(resolve(dir, draft.filename));
    const next = mergeRelease(manifest, target, draft, file, notes, parseSources(args));
    const path = resolve(dir, "version.json");
    writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
    console.log(path);
  } else {
    throw new Error(
      "Usage: release.mjs plan TAG or manifest PLATFORM NOTES --sources NAME=https://… [--password CODE] …",
    );
  }
}
