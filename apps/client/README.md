# 布谷琴谱 · Android

客户端使用 Flutter 构建页面。Kotlin 负责本机采样发声、系统分享、会话加密和游戏内按键演奏。当前支持竖笛，支持简体中文、英语和日语。

## 使用

| 页面 | 主要功能 |
| --- | --- |
| 曲库 | 最新三首和每日轮换九首，可展开全部，按关键词、难度、来源和标签筛选 |
| 创作 | 点按七键或输入记号写谱，分段试听，保存本机作品，使用三语 AI 提示词导入，导出 JSON |
| 自动演奏 | 选择曲目、设置 BPM、起始小节和单曲循环，管理悬浮球 |
| 我的 | 登录或注册、收藏、最近浏览、本机谱面、投稿记录和设置 |

点曲名查看详情。试听时可调速、点两个小节选择连续区间并循环播放。「看谱」支持横屏、常亮和数字或字母标注。公开歌曲分享网站链接，私有作品分享 JSON。浏览器的 `bugutunes://song?id=plgvcyls` 只打开详情。

无需登录即可浏览曲库、创作和演奏。投稿需要账号，邮箱选填。可在「我的投稿」查看进度、修订、撤回待审核的首稿或下架已发布歌曲。管理员审核仍在网站进行。会话凭据用 Android Keystore 密钥加密。退出会清除会话，保留收藏、最近记录和本机作品。这些数据不会在不同设备间同步。

## 游戏内自动演奏

1. 从歌曲详情点「设置自动演奏」，或进入「自动演奏」选曲。点 BPM 行调整演奏选项。默认演奏一次，开启循环后从选定小节重复至曲末。重新选曲后恢复单次播放。
2. 在无障碍设置中手动开启服务。回到「自动演奏」开启悬浮球，阅读并确认风险提示。
3. 横屏进入乐器，点悬浮球校准。先对齐第 1 和第 7 键，再微调中间的键并保存。位置和校准按屏幕尺寸、方向保存。
4. 点曲名切歌，「⋯」可调速、选小节或重新校准。播放倒计时 3 秒。收起保留悬浮球，关闭悬浮球会结束演奏。
5. 切换应用、转屏、遮挡触点或触控中断会暂停。恢复原方向后手动继续。锁屏、关闭悬浮球和服务销毁会结束演奏。

**自动操作可能违反游戏规则，有账号受限或封禁风险。** 在同一游戏窗口内切换界面时，自动按键可能继续。已下发的触控可能持续到抬手。无障碍服务仅检查窗口类型、包名、焦点、标识和边界，不读取文字、不截屏、不上传窗口和触控信息。普通试听、写谱不要求无障碍权限。

## 数据更新

APK 不含预置曲库。首次联网并行下载两份数据，后续先读磁盘，过期后使用 ETag 更新。仅一份成功也能浏览。首次离线可写谱、导入和试听本机作品，联网后点重试或下拉刷新。曲库数据由网站独立更新，无需重新发布客户端。

| 路径 | 用途 | 有效期 |
| --- | --- | --- |
| `/client/songs.json` | 网站静态导出的内置曲库 | 15 分钟 |
| `/api/v1/songs` | 已发布的社区谱面 | 最多 15 分钟 |
| `/api/v1/my/songs` | 按账号在内存缓存，操作后失效 | 5 分钟 |
| `/client/version.json` | 版本清单 | 24 小时 |

仅在检查到更新时展示新版本。可在「我的 → 设置」手动检查，按清单中的 HTTPS 来源在浏览器下载并核对摘要。

## 本地联调

Debug 只连接电脑的 localhost 服务，数据目录和会话与 Release 分开。分别运行根目录的 `pnpm dev:web` 和 `pnpm dev:api`，通过 USB 建立端口映射。

```sh
adb reverse tcp:3721 tcp:3721
adb reverse tcp:8787 tcp:8787
```

调试账号使用本机 D1。调试包不发起 Turnstile 验证，本地服务端的 TURNSTILE_SECRET_KEY 应留空。真实飞书凭据会触发通知，测试时使用 Wrangler 的 `--env-file` 指定独立文件，将 TURNSTILE_SECRET_KEY 和三项 FEISHU 变量均留空。测试完成后只清理临时账号和对应投稿。Release 连接正式站点，发布前先部署 Web 的静态曲库与 `/client/turnstile` 页面，确认前后端配置了配套的人机验证密钥。

## 本机构建与测试

使用项目已有的 pnpm、Flutter、JDK 21（Android 编译目标仍为 Java 17）、Android SDK 36 和 Build Tools 36.0.0。在仓库根目录执行以下命令。音色或 AI 提示词变化时用第一条命令同步静态资源。

```sh
pnpm --filter @bugu-tunes/web assets:android
cd apps/client
flutter pub get
flutter analyze
flutter test
flutter build apk --debug --target-platform android-arm64
(cd android && ./gradlew :app:testDebugUnitTest)
```

| 构建 | 目标应用 | APK |
| --- | --- | --- |
| Debug | [竖笛模拟台](../recorder-sim/README.md) `top.yixiaojiu.recorder_sim` | `build/app/outputs/flutter-apk/app-debug.apk` |
| Release | 国服游戏 `com.miHoYo.Planet` | 签名后位于仓库的 `output/android/` |

两个构建共用包名 `top.yixiaojiu.bugu_tunes`，不提供运行时切换。调试证书和正式证书不同，两个版本不能直接覆盖安装。日常测试使用调试版，保留相同调试密钥。同一正式版后续升级必须使用原发行密钥，请妥善备份。

## 生成正式包和更新清单

以下步骤只生成本地文件。每次发行先递增 `pubspec.yaml` 中的版本名及 `+` 后的构建号，完成资源同步与测试。当前构建目标是 ARM64。签名工具使用别名 `bugu-tunes`，密钥和口令文件均保存在仓库外。

```sh
cd apps/client
flutter build apk --release --target-platform android-arm64
node android/package-release.mjs "$HOME/.android/bugu-tunes/release.p12" "$HOME/.android/bugu-tunes/password" "本版更新说明"
```

脚本使用 `ANDROID_HOME` 下的 `apksigner` 签名并校验，写入仓库的 `output/android/`。先保留签名后的 APK 与 `version.draft.json`。草稿的 `sources` 为空，不能作为线上清单。

准备好一个或多个真实 HTTPS 地址后，将同一份已签名 APK 放在各下载源，核对下载文件的 SHA-256 与草稿一致。使用下列命令补齐清单，示例中的地址须替换为实际链接。

```sh
node android/package-release.mjs --sources "主下载源=https://downloads.example/bugu.apk" "备用下载源=https://mirror.example/bugu.apk"
```

第二步复核签名、版本和哈希，不重新签名。产物为 `output/android/version.json`。待发布时再把它放入 `apps/web/public/client/version.json`，随网站正常发布。正式发布前在模拟台验证手动启用、暂停、续播、单曲循环、换曲后单次播放，并验证新旧正式签名包升级。
