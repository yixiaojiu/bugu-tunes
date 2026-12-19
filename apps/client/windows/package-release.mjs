import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { clientVersion, fileInfo } from "../scripts/release.mjs";

const EXCLUDED_NAMES = new Set(["bugu_windows_tests.exe", "user_data"]);
const EXCLUDED_EXTENSIONS = [".pdb", ".lib", ".exp", ".ilk", ".iobj", ".ipdb"];
const REQUIRED_RELATIVE_PATHS = [
  "bugu_tunes.exe",
  "flutter_windows.dll",
  "data/flutter_assets",
  "data/app.so",
  "data/icudtl.dat",
];

export function shouldIncludeReleaseEntry(name) {
  const lower = name.toLowerCase();
  if (EXCLUDED_NAMES.has(lower)) return false;
  return !EXCLUDED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function createZip(stageRoot, folderName, zipPath) {
  rmSync(zipPath, { force: true });
  try {
    execFileSync("tar.exe", ["-a", "-c", "-f", zipPath, "-C", stageRoot, folderName], {
      stdio: "inherit",
    });
    return;
  } catch {
    const src = join(stageRoot, folderName).replaceAll("'", "''");
    const dst = zipPath.replaceAll("'", "''");
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Compress-Archive -LiteralPath '${src}' -DestinationPath '${dst}' -Force`,
      ],
      { stdio: "inherit" },
    );
  }
}

function verifyZipContents(zipPath) {
  const listing = execFileSync("tar.exe", ["-t", "-f", zipPath], { encoding: "utf8" });
  const entries = listing
    .split(/\r?\n/)
    .map((line) => line.trim().replaceAll("\\", "/"))
    .filter(Boolean);
  if (!entries.includes("BuguTunes/bugu_tunes.exe")) {
    throw new Error("Packaged ZIP is missing BuguTunes/bugu_tunes.exe");
  }
  if (!entries.includes("BuguTunes/flutter_windows.dll")) {
    throw new Error("Packaged ZIP is missing BuguTunes/flutter_windows.dll");
  }
  for (const entry of entries) {
    const lower = entry.toLowerCase();
    if (lower.includes("bugu_windows_tests.exe") || lower.includes("/user_data/")) {
      throw new Error(`Unexpected entry in packaged ZIP: ${entry}`);
    }
  }
}

export function packageWindowsRelease({
  input = resolve(import.meta.dirname, "../build/windows/x64/runner/Release"),
  output = resolve(import.meta.dirname, "../../../output/windows"),
} = {}) {
  for (const rel of REQUIRED_RELATIVE_PATHS) {
    if (!existsSync(resolve(input, rel))) {
      throw new Error(`Missing required Windows release artifact: ${rel}`);
    }
  }

  const { versionName, versionCode } = clientVersion();
  const stageRoot = mkdtempSync(join(tmpdir(), "bugu-win-pack-"));
  try {
    const bundleDir = join(stageRoot, "BuguTunes");
    mkdirSync(bundleDir, { recursive: true });
    for (const entry of readdirSync(input, { withFileTypes: true })) {
      if (!shouldIncludeReleaseEntry(entry.name)) continue;
      cpSync(resolve(input, entry.name), join(bundleDir, entry.name), { recursive: true });
    }

    mkdirSync(output, { recursive: true });
    const filename = `bugu-tunes-${versionName}-windows-x64.zip`;
    const zipPath = resolve(output, filename);
    createZip(stageRoot, "BuguTunes", zipPath);
    verifyZipContents(zipPath);

    const draft = { filename, versionCode, versionName, ...fileInfo(zipPath) };
    writeFileSync(resolve(output, "version.draft.json"), `${JSON.stringify(draft, null, 2)}\n`);
    return { zipPath, draft };
  } finally {
    rmSync(stageRoot, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { zipPath, draft } = packageWindowsRelease();
  console.log(zipPath, draft.sha256);
}
