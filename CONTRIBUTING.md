# 贡献谱面指南

欢迎为 **布谷琴谱** 贡献《星布谷地》竖笛按键谱！不管你是不是开发者，都可以把你整理或改编好的谱面分享进官方曲库。

## 方式一：通过 GitHub Issue 一键投稿（推荐，无需写代码）

1. 打开网站 `/import`（导入谱面）页面，把你的谱面 JSON 导入并在本机试听确认无误。
2. 在该谱面页右上角点击 **「投稿到曲库」**，页面会自动带上谱面标题和完整 JSON 跳转到 GitHub 投稿表单；你也可以直接打开 [谱面投稿 Issue 模板](https://github.com/yixiaojiu/bugu-tunes/issues/new?template=submit-song.yml) 粘贴 JSON。
3. 点击提交 Issue，维护者试听核对后会把谱面收录进曲库，并保留你的 `author` 署名。

## 方式二：通过 Pull Request 直接新增谱面（适合开发者）

1. Fork 本仓库并克隆到本地，安装依赖：`pnpm install`。
2. 在 `apps/web/src/songs/` 下新建谱面文件，例如 `apps/web/src/songs/my-song.ts`：

```ts
import type { Song } from "@/features/sheet/notation";

export const mySong: Song = {
  id: "a1b2c3d4", // 8 位随机小写字母和数字，且不能与现有曲库重复
  title: "曲名",
  subtitle: "原名或出处",
  author: "你的昵称",
  author_url: "https://github.com/your-name", // 可选：个人主页链接（如 GitHub、B 站主页）
  notes: "可选：改编说明、参考来源或演奏提醒",
  tags: ["动漫", "入门"],
  difficulty: 2, // 1 简单 / 2 中等 / 3 较难
  bpm: 100,
  sheet: `
A A J J | K K J - |
F F D D | S S A - |
`,
};
```

3. 在 `apps/web/src/songs/song-list.ts` 中导入并登记新谱面（同步在 `README.md` 曲库表格中补充一行）。
4. 运行校验，确保全部通过：

```bash
pnpm format:write
pnpm lint
pnpm type-check
pnpm test
```

5. 推送分支并提交 Pull Request，简述曲目出处与改编情况即可。
