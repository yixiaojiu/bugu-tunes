import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { clientVersion, fileInfo } from "../scripts/release.mjs";

const [key, passwordFile] = process.argv.slice(2);
if (!key || !passwordFile || process.argv.length !== 4) {
  throw new Error("Usage: node android/package-release.mjs KEYSTORE PASSWORD_FILE");
}

const input = resolve(import.meta.dirname, "../build/app/outputs/apk/release");
const output = resolve(import.meta.dirname, "../../../output/android");
const tools = resolve(process.env.ANDROID_HOME, "build-tools/36.0.0");
const meta = JSON.parse(readFileSync(resolve(input, "output-metadata.json"), "utf8"));
const id = "top.yixiaojiu.bugu_tunes";
if (meta.variantName !== "release" || meta.applicationId !== id || meta.elements.length !== 1) {
  throw new Error("Expected a single Bugu Tunes release build");
}
const { versionName, versionCode } = clientVersion();
const [entry] = meta.elements;
if (entry.versionName !== versionName || entry.versionCode !== versionCode) {
  throw new Error("Android build does not match pubspec");
}
const unsigned = resolve(input, entry.outputFile);
const info = execFileSync(resolve(tools, "aapt"), ["dump", "badging", unsigned], {
  encoding: "utf8",
});
if (
  !/^native-code: 'arm64-v8a'\s*$/m.test(info) ||
  !info.includes(`package: name='${id}' versionCode='${versionCode}' versionName='${versionName}'`)
) {
  throw new Error("Verify APK package, version and ABI");
}

mkdirSync(output, { recursive: true });
const filename = `bugu-tunes-${versionName}-android-arm64.apk`;
const apk = resolve(output, filename);
const signer = resolve(tools, "apksigner");
execFileSync(
  signer,
  [
    "sign",
    "--ks",
    key,
    "--ks-key-alias",
    "bugu-tunes",
    "--ks-pass",
    `file:${passwordFile}`,
    "--v4-signing-enabled",
    "false",
    "--out",
    apk,
    unsigned,
  ],
  { stdio: "inherit" },
);
execFileSync(signer, ["verify", "--print-certs", apk], { stdio: "inherit" });
const draft = { filename, versionCode, versionName, ...fileInfo(apk) };
writeFileSync(resolve(output, "version.draft.json"), `${JSON.stringify(draft, null, 2)}\n`);
console.log(apk, draft.sha256);
