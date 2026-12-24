import { readFileSync } from "node:fs";
import { announcements } from "../../../packages/shared/src/announcement.ts";

const file = new URL("../public/announcements.json", import.meta.url);
const result = announcements.safeParse(JSON.parse(readFileSync(file, "utf8")));
if (!result.success) {
  for (const issue of result.error.issues) {
    console.error(`announcements.json [${issue.path.join(".")}] ${issue.message}`);
  }
  process.exitCode = 1;
}
