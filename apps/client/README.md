# 布谷小调 · Android

客户端使用 Flutter 构建页面。Kotlin 负责本机采样发声、系统分享、会话加密和游戏内按键演奏。支持竖笛和吉他，界面支持简体中文、繁体中文、英语和日语。

## 使用

| 页面 | 主要功能 |
| --- | --- |
| 曲库 | 最新三首和每日轮换九首，可展开全部，按关键词、乐器、难度、来源和标签筛选 |
| 创作 | 点按七键或输入记号写谱，分段试听，保存本机作品，使用三语 AI 提示词导入，导出 JSON |
| 自动演奏 | 选择曲目、设置 BPM、起始小节和单曲循环，管理悬浮球 |
| 我的 | 登录或注册、收藏、最近浏览、本机谱面、投稿记录和设置 |

点曲名查看详情。试听时可调速、点两个小节选择连续区间并循环播放。「看谱」支持横屏、常亮和数字或字母标注。公开歌曲分享网站链接，私有作品分享 JSON。浏览器的 `bugutunes://song?id=plgvcyls` 只打开详情。

无需登录即可浏览曲库、创作和演奏。投稿需要账号，邮箱选填。可在「我的投稿」查看进度、修订、撤回待审核的首稿或下架已发布歌曲。管理员审核仍在网站进行。会话凭据用 Android Keystore 密钥加密。退出会清除会话，保留收藏、最近记录和本机作品。这些数据不会在不同设备间同步。

## 乐器和谱面

写谱和 AI 导入时选择乐器。JSON 用 `instrument` 标注 `recorder`、`guitar` 或 `music_tiles`，省略时为竖笛。竖笛、吉他可以输入 `1234567` 或 `ASDFJKL`，新谱面统一保存为数字。吉他七键依次对应 C、Dm、Em、F、G、Am、G7。和弦名只用于标注。

音乐地砖支持 `1–7` 和 `1'`（高音 do）。`[71']` 平分一拍，延音和休止不铺砖。用 `(15)` 表示并排双音，`[(15)(26)]` 表示两组双音各半拍。沿两砖中缝跑，单音放在中线上。竖笛详情菜单的「转成音乐地砖」只提供临时预览，不保存、不投稿。原速下过密、节奏偏差过大或重叠时会提示原因。在作品信息中点「添加蓝图码」逐条填写，按 `blueprint_codes` 数组的顺序展示。上架后只改蓝图码立即生效，其他修订仍需审核。地砖谱不进入自动演奏。Android 的「试玩」自动切换至横屏，用左侧摇杆控制悠乃，轻推走、推远跑，按住右侧冲刺。摆放图试听时悠乃沿路线移动，可整图保存。试听使用合成音，摆放图按直线跑速估计，普通走、普通跑和冲刺通过一整块砖分别约需 692、208、144 毫秒，折返时可能有偏差。本机预览过密旋律会降低模拟速度，超速投稿则会提示小节和速度限制。

吉他每次拨弦只响一次，松开后保留余音，遇到下一次拨弦时切音。延音符只占拍，选段从延音开始时不补拨。竖笛仍按住延音。两份音源均随 APK 提供，断网也能写谱和试听。

## 游戏内自动演奏

1. 从歌曲详情点「设置自动演奏」，或进入「自动演奏」选曲。点 BPM 行调整演奏选项。默认演奏一次，开启循环后从选定小节重复至曲末。重新选曲后恢复单次播放。
2. 在无障碍设置中手动开启服务。回到「自动演奏」开启悬浮球，阅读并确认风险提示。
3. 横屏进入乐器，点悬浮球校准。先对齐第 1 和第 7 键，再微调中间的键并保存。位置和校准按屏幕尺寸、方向保存。
4. 点曲名切换同乐器歌曲，「⋯」可调速、选小节或重新校准。切换乐器请先在客户端选曲，并打开对应的乐器界面。竖笛和吉他分开保存校准。播放倒计时 3 秒。收起保留悬浮球，关闭悬浮球会结束演奏。
5. 切换应用、转屏、遮挡触点或触控中断会暂停。恢复原方向后手动继续。锁屏、关闭悬浮球和服务销毁会结束演奏。

**自动操作可能违反游戏规则，有账号受限或封禁风险。** 在同一游戏窗口内切换界面时，自动按键可能继续。已下发的触控可能持续到抬手。无障碍服务仅检查窗口类型、包名、焦点、标识和边界，不读取文字、不截屏、不上传窗口和触控信息。普通试听、写谱不要求无障碍权限。

## 数据更新

APK 不含预置曲库。首次联网并行下载两份数据，后续先读磁盘，过期后使用 ETag 更新。仅一份成功也能浏览。首次离线可写谱、导入和试听本机作品，联网后点重试或下拉刷新。曲库数据由网站独立更新，无需重新发布客户端。

| 路径 | 用途 | 有效期 |
| --- | --- | --- |
| `/api/v3/builtin-songs` | 多乐器内置曲库，网站同时导出 `/client/v3/songs.json` | 15 分钟 |
| `/api/v3/songs` | 已发布的多乐器社区谱面 | 最多 15 分钟 |
| `/api/v3/my/songs` | 按账号在内存缓存，操作后失效 | 5 分钟 |
| `/client/version.json` | 版本清单 | 24 小时 |

启动和回到前台时静默检查，24 小时内使用缓存。可在「我的 → 设置 → 检查更新」手动刷新。检测到更高的 `versionCode` 后，「我的」和设置图标显示红点。打开更新详情会在本机记下已读的构建号并清除红点。「我的」页面仍保留更新卡片，直到安装新版或撤下更新。不会自动弹窗或下载。

每个平台在同一份清单中保留一个最新版本。客户端按系统读取对应字段，例如 `android`、`windows`、`macos`。目前只有 Android，未发布时使用 `{"android": null}`。各平台的数据结构见 [ClientRelease](lib/catalog.dart)。

| 字段 | JSON 类型 | 含义 |
| --- | --- | --- |
| `versionCode`、`versionName` | 整数、字符串 | 用于比较的构建号和展示的版本号 |
| `publishedAt` | 字符串 | 生成发布清单时的 UTC 时间（ISO 8601），客户端显示本地日期 |
| `notes` | 字符串 | 更新说明，可换行 |
| `size`、`sha256` | 整数、字符串 | 签名 APK 的字节数、64 位小写十六进制摘要 |
| `sources` | 对象数组 | 至少一个下载源，按数组顺序展示。每项包含字符串 `name`、HTTPS 地址 `url` 和可选字符串 `password`（公开提取码） |

点击下载源会交给浏览器打开。可单独点击提取码复制，展开「文件校验」查看 SHA-256。客户端不自动验证浏览器下载的文件。

## 诊断日志

遇到问题时，尽量在复现后打开「设置 → 导出诊断日志」，选择位置保存 `bugu-tunes-logs.txt`。反馈时附上发生时间和操作步骤。文件不会自动上传，分享前请先检查内容。

- 日志使用设备本地时间。启动、跨日写入和导出时保留当天及前两个自然日，每天两个文件轮换，每个最多 500 KB，合计最多 3 MB。手动导出的副本由用户管理。
- 记录应用版本、系统、机型、显示尺寸、曲库同步、请求状态和耗时、自动演奏状态、错误类型及可用的应用栈位置。不记录账号凭据、请求正文、谱面内容、其他应用包名或逐音触控。
- Android 的悬浮球和主界面共用日志。排查中断时查看 `playback.blocked`，其中 `unsupported_package` 表示前台应用不在支持列表，`key_covered` 表示触点未落在焦点窗口。Windows 查看 `stopReason`、`integrityOk` 和 `driftMs`。
- 日志位于客户端数据目录的 `logs/` 下。进程被系统强制终止时，最后几条异步记录可能尚未写入。

## 本地联调

Debug 只连接电脑的 localhost 服务，数据目录和会话与 Release 分开。分别运行根目录的 `pnpm dev:web` 和 `pnpm dev:api`，通过 USB 建立端口映射。

```sh
adb reverse tcp:3721 tcp:3721
adb reverse tcp:8787 tcp:8787
```

调试账号使用本机 D1。调试包不发起 Turnstile 验证，本地服务端的 TURNSTILE_SECRET_KEY 应留空。真实飞书凭据会触发通知，测试时使用 Wrangler 的 `--env-file` 指定独立文件，将 TURNSTILE_SECRET_KEY 和三项 FEISHU 变量均留空。测试完成后只清理临时账号和对应投稿。Release 连接正式站点，发布前先部署 Web 的静态曲库与 `/client/turnstile` 页面，确认前后端配置了配套的人机验证密钥。

## 本机构建与测试

使用 Node 24、pnpm、Flutter 3.50.3、JDK 21（Android 编译目标仍为 Java 17）、Android SDK 36、Build Tools 36.0.0 和 NDK 28.2.13676358。JDK 17 下 WebView 插件的 Release Lint 会失败。在仓库根目录执行以下命令。音色或 AI 提示词变化时，运行第一条命令并一并提交 `apps/client/assets/` 下的改动。

```sh
pnpm --filter @bugu-tunes/web assets:android
cd apps/client
node --test test/release.test.mjs
flutter pub get --enforce-lockfile
flutter analyze
flutter test
flutter build apk --debug --target-platform android-arm64
(cd android && ./gradlew :app:testDebugUnitTest)
```

| 构建 | 目标应用 | APK |
| --- | --- | --- |
| Debug | [乐器模拟台](../recorder-sim/README.md) `top.yixiaojiu.recorder_sim` | `build/app/outputs/flutter-apk/app-debug.apk` |
| Release | 国服官服 `com.miHoYo.Planet`、B 服 `com.miHoYo.Planet.bilibili`、[国际服](https://play.google.com/store/apps/details?id=com.HoYoverse.Planet) `com.HoYoverse.Planet` | 签名后位于仓库的 `output/android/` |

两个构建共用包名 `top.yixiaojiu.bugu_tunes`，不提供运行时切换。调试证书和正式证书不同，两个版本不能直接覆盖安装。日常测试使用调试版，保留相同调试密钥。同一正式版后续升级必须使用原发行密钥，请妥善备份。

## GitHub Actions 发版

[Client CI](../../.github/workflows/client-ci.yml) 可手动选择 Android、Windows 或双端，也会在推送发版 Tag 时由 [Client release](../../.github/workflows/client-release.yml) 调用。普通 PR 不触发客户端构建。

公共检查和所选平台的构建并行执行。Ubuntu 上只运行一次发版脚本测试、资源一致性检查、Flutter 静态分析和 Flutter 测试。两端直接打包已提交的资源。若资源与 Web 不一致，运行 `pnpm --filter @bugu-tunes/web assets:android` 同步后提交。

Android 跑 Kotlin 测试，手动检查时只生成构建配置，发版时构建 ARM64 APK。Windows 构建 x64 程序并跑 C++ 测试，发版时再打包 ZIP。手动检查分支时使用依赖缓存，发版 Tag 跳过缓存。

首次发版前，在 GitHub 仓库 Settings → Environments 创建 `android-release`，将部署范围限制到可信的客户端发行 Tag，配置两个 Environment secrets。只允许可信维护者创建这些 Tag。

| 名称 | 值 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | 现有发行证书文件 `release.p12` 的单行 Base64，密钥别名为 `bugu-tunes` |
| `ANDROID_KEYSTORE_PASSWORD` | 该密钥库的口令 |

版本来自 [pubspec.yaml](pubspec.yaml)。例如 `0.3.0+3` 表示版本名 `0.3.0`、构建号 `3`。先通过 PR 更新版本，在合并后的提交上选一个 Tag。Tag 版本名必须与该提交一致，构建号必须高于网站清单中对应平台的构建号。

| Tag 示例 | 目标 |
| --- | --- |
| `client-v0.3.0` | 全部已接入平台（Android + Windows，合并到同一个 Release 草稿） |
| `client-android-v0.3.0` | 仅 Android |
| `client-windows-v0.3.0` | 仅 Windows（绿色便携版 ZIP，无需 Android 签名密钥） |

以下命令在仓库根目录执行。第一条只检查当前版本和目标，最后一条才会触发远端构建。

```sh
node apps/client/scripts/release.mjs plan client-v0.3.0
git tag client-v0.3.0
git push origin refs/tags/client-v0.3.0
```

公共检查和所有目标平台构建通过后，流水线才创建 GitHub Release **草稿**。Android 由独立任务使用环境密钥签名并验证 APK。双端发版时，Windows 校验 ZIP 后上传到同一草稿。流水线不会发布草稿、修改网站或部署更新清单。

1. 从 Release 草稿下载安装包（如 `bugu-tunes-0.3.0-android-arm64.apk` 或 `bugu-tunes-0.3.0-windows-x64.zip`）。从同一次 Actions 运行的 `android-metadata` / `windows-metadata` 产物解压 `version.draft.json`，放在仓库根目录对应的 `output/android/` 或 `output/windows/`。
2. 验收后编辑发布说明并手动发布草稿。将同一份安装包放到其他下载源，核对各源下载文件的 SHA-256 与草稿一致。
3. 按下文生成网站清单并提交网站 PR。只有网站部署新清单后，客户端才会提示更新（Windows 端支持软件内直链 `.zip` 一键自动更新）。

## 本地签名

使用 Actions 的签名包时跳过本节。需要本地构建时，先完成版本更新、资源同步与测试。设置好 `ANDROID_HOME`，密钥和口令文件保存在仓库外。

```sh
cd apps/client
flutter build apk --release --target-platform android-arm64
node android/package-release.mjs "$HOME/.android/bugu-tunes/release.p12" "$HOME/.android/bugu-tunes/password"
```

脚本校验包名、版本和架构，使用 `apksigner` 签名并验证，将 APK 与 `version.draft.json` 写入仓库的 `output/android/`。草稿只记录文件名、版本、字节数和 SHA-256，不能直接作为网站清单。

## 生成网站更新清单

基于最新 main 创建网站 PR 分支。在仓库根目录执行以下命令，按展示顺序填写真实的 HTTPS 地址和本版更新说明。

```sh
node apps/client/scripts/release.mjs manifest android "本版更新说明" --sources \
  "GitHub 中国加速=https://mirror.example/bugu.apk" \
  "GitHub=https://downloads.example/bugu.apk"
```

`--password` 只作用于紧邻它之前的下载源，写入公开清单，仅填写网盘分享提取码。没有提取码时省略此选项。

脚本核对签名包的大小和哈希，读取 `apps/web/public/client/version.json`，只替换 Android 字段。检查生成的 `output/android/version.json` 后，将它复制到 `apps/web/public/client/version.json`，通过 PR 随网站发布。若期间有其他平台发版，合并最新清单后重新生成。

正式发布前在模拟台验证手动启用、暂停、续播、单曲循环、换曲后单次播放，并验证新旧正式签名包升级。
