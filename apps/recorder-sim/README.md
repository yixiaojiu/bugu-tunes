# 乐器模拟台

用于在 Android 真机上验证布谷小调的按键位置、节拍和切出暂停。独立包名为 `top.yixiaojiu.recorder_sim`，模拟台本身不申请无障碍权限，只记录自己窗口内的触控。

| 文件 | 用途 |
| --- | --- |
| [RecorderActivity.java](RecorderActivity.java) | 显示横屏背景，标记触点，统计按下、未命中和取消次数 |
| [RecorderAudio.java](RecorderAudio.java) | 用 Android AudioTrack 播放竖笛和吉他采样 |
| [AndroidManifest.xml](AndroidManifest.xml) | 定义模拟台包名和横屏入口 |
| [assets/recorder.jpg](assets/recorder.jpg) | 用户提供的 2670 × 1200 原始截图，包含原图右下角的 UID |
| [assets/guitar.png](assets/guitar.png) | 录音时截取的 2670 × 1200 吉他界面，原图保留 UID，运行时遮盖 |
| [build-sim.sh](build-sim.sh) | 用 Android 命令行工具编译、签名和校验模拟台 |

## 按键发声

构建时从 [Web 音色包](../web/public/audio/) 复制两份 WAV 到模拟台 APK，运行时无需联网或麦克风权限。点左上角切换乐器，切换时清空屏幕计数并停音，日志保留。单独打开模拟台即可手动试音，不需要开启无障碍服务。

音色包沿用 [Web 播放逻辑](../web/src/features/sheet/audio.ts) 的布局。WAV 头长 44 字节，24 kHz 单声道 PCM16。未命中不发声，触控被取消或模拟台切到后台时立即停音。

竖笛按 1 到 7 排列，每音 1.6 秒。按中琴键从起音开始播放，长按循环 0.40 到 1.56 秒的部分，松手用 80 毫秒淡出。快速连按时新音接替上一音。

吉他按 C、Dm、Em、F、G、Am、G7 排列，每个和弦 2.8 秒。按下拨弦，长按不循环，抬手不截断，下一次拨弦切断上一段余音。

## 在本机运行

使用[客户端的构建环境](../client/README.md#构建与测试)。脚本需要 Android SDK 36、Build Tools 36.0.0、JDK 17 与本机 Android 调试密钥。模拟台要求 Android 11 或更高版本。在仓库根目录执行以下命令。

```sh
(cd apps/client && flutter build apk --debug --target-platform android-arm64)
apps/recorder-sim/build-sim.sh
adb install -r -t output/recorder-lab/recorder-sim.apk
adb install -r -t apps/client/build/app/outputs/flutter-apk/app-debug.apk
```

1. 打开「布谷小调」，确认使用说明中写有「模拟测试版」，手动开启无障碍服务和悬浮球。调试版与正式版包名相同，使用同一调试密钥签名后可以覆盖安装。
2. 打开「乐器模拟台」。选与曲谱一致的乐器，点悬浮球校准。保存键位后点播放，核对屏幕上的按键记录。
3. 在倒计时和演奏中分别切回「布谷小调」，确认暂停。回到模拟台后等待数秒，检查计数没有增长。手动点「继续」，倒数后才应恢复按键。
4. 演奏中在面板点「关闭悬浮球」，确认不再产生新按键。切换应用再回来，音符应保持关闭，布谷小调内应显示「开启悬浮球」。

查看本次模拟台 Activity 的记录。每次创建该 Activity 会重新开始记录。

```sh
adb shell run-as top.yixiaojiu.recorder_sim cat files/touch.tsv
```

首行记录视图尺寸。后续触控行依次为事件类型、序号、键号、触点 X、触点 Y、系统事件时间、应用接收时间、乐器标识。键号 0 表示未命中，时间单位为毫秒。
