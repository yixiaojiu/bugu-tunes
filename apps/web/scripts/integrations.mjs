import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const instruments = { 竖笛: "recorder", 吉他: "guitar", 音乐地砖: "music_tiles" };
const platforms = {
  "Web 接入地址": "web",
  "Android 接入地址": "android",
  "Windows 接入地址": "windows",
};

export function parseApplication(body) {
  const fields = new Map();
  const labels = [
    "应用名称",
    "应用标识",
    "应用官网",
    "支持乐器",
    ...Object.keys(platforms),
    "应用图标",
    "应用简介",
  ];
  for (const part of body.replaceAll("\r\n", "\n").trim().split(/^### /m).slice(1)) {
    const [label, ...lines] = part.split("\n");
    const value = lines.join("\n").trim();
    if (!labels.includes(label) || fields.has(label) || value.includes("\n")) {
      throw new Error("请保留表单字段，每个字段只填写一行。");
    }
    fields.set(label, value === "_No response_" ? "" : value);
  }
  const targets = {};
  for (const [label, platform] of Object.entries(platforms)) {
    if (fields.get(label)) targets[platform] = fields.get(label);
  }
  return {
    id: fields.get("应用标识"),
    name: fields.get("应用名称"),
    homepage: fields.get("应用官网"),
    instruments: fields
      .get("支持乐器")
      ?.split(/,\s*/)
      .map((name) => instruments[name]),
    targets,
    ...(fields.get("应用图标") && { icon: fields.get("应用图标") }),
    ...(fields.get("应用简介") && { description: fields.get("应用简介") }),
  };
}

function https(value) {
  if (
    typeof value !== "string" ||
    !/^https:\/\/[^/\s]/.test(value) ||
    /[\s\\]/.test(value) ||
    !URL.canParse(value)
  ) {
    throw new Error("请填写完整的 HTTPS 地址。");
  }
  const url = new URL(value);
  if (url.username || url.password) throw new Error("地址不能包含账号或密码。");
  return url;
}

export function validateIntegrations(apps) {
  if (!Array.isArray(apps)) throw new Error("应用列表必须是数组。");
  const ids = new Set();
  for (const app of apps) {
    if (typeof app.id !== "string" || !/^[a-z][a-z0-9-]{1,31}$/.test(app.id) || ids.has(app.id)) {
      throw new Error("应用标识格式不正确或已被使用。");
    }
    ids.add(app.id);
    if (typeof app.name !== "string" || !app.name.trim() || [...app.name].length > 30)
      throw new Error("请填写 30 字以内的应用名称。");
    if (
      app.description !== undefined &&
      (typeof app.description !== "string" || [...app.description].length > 50)
    )
      throw new Error("应用简介最多 50 个字。");
    if (app.icon !== undefined) https(app.icon);
    const site = https(app.homepage);
    if (
      !Array.isArray(app.instruments) ||
      !app.instruments.length ||
      !app.instruments.every((key) => Object.values(instruments).includes(key))
    ) {
      throw new Error("请选择支持的乐器。");
    }
    if (!app.targets || !Object.keys(app.targets).length)
      throw new Error("请至少填写一个接入地址。");
    for (const [platform, value] of Object.entries(app.targets)) {
      if (!Object.values(platforms).includes(platform)) throw new Error("不支持该平台。");
      if (platform !== "web" && value === `bugu-${app.id}://import`) continue;
      if (https(value).origin !== site.origin || /[?#]/.test(value)) {
        throw new Error(
          "接入地址需与官网同源且不含参数、锚点。原生协议请使用 bugu-应用标识://import。",
        );
      }
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = new URL("../public/client/integrations.json", import.meta.url);
  const apps = JSON.parse(readFileSync(file, "utf8"));
  const add = process.argv[2] === "--add";
  try {
    if (add) {
      const { issue } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
      apps.push(parseApplication(issue.body));
    }
    validateIntegrations(apps);
    if (add) writeFileSync(file, `${JSON.stringify(apps, null, 2)}\n`);
  } catch (err) {
    if (add) appendFileSync(process.env.GITHUB_OUTPUT, `error=${err.message}\n`);
    throw err;
  }
}
