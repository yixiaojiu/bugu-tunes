import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const { issue } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
const file = "apps/web/src/app/friends/friends.json";
const friends = JSON.parse(readFileSync(file, "utf8"));

function reject(message) {
  appendFileSync(process.env.GITHUB_OUTPUT, `error=${message}\n`);
  process.exit(1);
}

// 只使用打标签时的表单快照。Issue 的后续编辑不会进入这次提交。
if (!issue.body) reject("请填写网站名称和网站地址。");
const fields = {};
const labels = ["网站名称", "网站地址", "网站图标", "网站简介", "站长昵称", "网站标签"];
for (const part of issue.body.replaceAll("\r\n", "\n").trim().split(/^### /m).slice(1)) {
  const [label, ...lines] = part.split("\n");
  if (!labels.includes(label) || Object.hasOwn(fields, label)) {
    reject("请保留申请表原有的字段标题，每个字段只填写一次。");
  }
  const value = lines.join("\n").trim();
  if (value.includes("\n")) reject(`「${label}」只能填写一行。`);
  fields[label] = value === "_No response_" ? "" : value;
}

function httpsUrl(value, label) {
  if (!/^https:\/\/[^/\s]+/i.test(value) || /[\s\\]/.test(value) || !URL.canParse(value)) {
    reject(`请在「${label}」填写完整的 HTTPS 地址。`);
  }
  const url = new URL(value);
  if (url.username || url.password) reject(`「${label}」不能包含账号或密码。`);
  return url;
}

const name = fields.网站名称;
if (!name || !fields.网站地址) reject("请填写网站名称和网站地址。");
if ([...name].length > 30) reject("网站名称不能超过 30 个字。");
const url = httpsUrl(fields.网站地址, "网站地址");
const domain = (host) => host.replace(/^www\./, "").replace(/\.$/, "");
if (friends.some((friend) => domain(new URL(friend.url).hostname) === domain(url.hostname))) {
  reject("这个域名已经收录过了，请确认网站地址。");
}
const friend = { name, url: url.href };
if (fields.网站图标) friend.logo = httpsUrl(fields.网站图标, "网站图标").href;
if (fields.网站简介) {
  if ([...fields.网站简介].length > 50) reject("网站简介不能超过 50 个字。");
  friend.description = fields.网站简介;
}
if (fields.站长昵称) {
  if ([...fields.站长昵称].length > 30) reject("站长昵称不能超过 30 个字。");
  friend.author = fields.站长昵称;
}
if (fields.网站标签) {
  const tags = fields.网站标签.split(/[,，]/).map((tag) => tag.trim());
  if (tags.length > 3 || tags.some((tag) => !tag || [...tag].length > 10)) {
    reject("请用逗号分隔最多 3 个标签，每个标签填写 1 到 10 个字。");
  }
  friend.tags = [...new Set(tags)];
}
friends.push(friend);
writeFileSync(file, `${JSON.stringify(friends, null, 2)}\n`);
