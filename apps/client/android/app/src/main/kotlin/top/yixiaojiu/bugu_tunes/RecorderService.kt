package top.yixiaojiu.bugu_tunes

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.content.SharedPreferences
import android.graphics.Path
import android.graphics.Rect
import android.hardware.display.DisplayManager
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.Display
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityWindowInfo

class RecorderService : AccessibilityService(), DisplayManager.DisplayListener {
    companion object {
        var onConnectionChanged: (() -> Unit)? = null
        var connected: RecorderService? = null
            private set

        fun disablePanel(prefs: SharedPreferences) {
            prefs.edit().putBoolean("floating", false).apply()
            connected?.hidePanel()
        }
    }

    private val displays by lazy { getSystemService(DisplayManager::class.java) }
    private val power by lazy { getSystemService(PowerManager::class.java) }
    private val keyguard by lazy { getSystemService(KeyguardManager::class.java) }
    val player by lazy { PlayerStore(this) }
    private val prefs get() = player.prefs
    private fun log(event: String) = Diagnostics.write(player.dir, event)
    fun text(zh: String, zhTW: String, en: String, ja: String) = when (player.language()) {
        "zh-TW" -> zhTW
        "ja" -> ja
        "en" -> en
        else -> zh
    }
    private var panel: RecorderPanel? = null
    private class Performance(
        val screen: RecorderScreen,
        val keys: List<KeyPoint>,
        var score: Score,
        val songId: String,
    ) {
        var next = 0
        var origin = 0L
        var duration = score.duration
        val point get() = keys[score.notes[next].key]
    }

    private var performance: Performance? = null
    val playing get() = playingId != null
    private var playingId: Int? = null
    val pausedScreen get() = performance?.screen
    private val targetPackages by lazy { resources.getStringArray(R.array.recorder_targets).toSet() }
    private var generation = 0
    private val timing = Handler(Looper.getMainLooper())
    private var editingTempo = false
    private var waitingForRelease = false
    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == Intent.ACTION_SCREEN_OFF) hidePanel() else syncPanel()
        }
    }

    override fun onServiceConnected() {
        connected = this
        log("accessibility.connected")
        onConnectionChanged?.invoke()
        registerReceiver(screenReceiver, IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        })
        displays.registerDisplayListener(this, null)
        syncPanel()
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        // 通知事件本身不代表切走。仅在倒计时和演奏中检查焦点与下一音的落点。
        if (playingId != null) checkTarget()
    }

    private fun blocked(reason: String): Int? {
        log("playback.blocked reason=$reason")
        return null
    }

    @Suppress("DEPRECATION")
    private fun targetWindow(point: KeyPoint): Int? {
        // Android 按从上到下的顺序返回窗口。只读取焦点窗口根节点的包名。
        val visible = windows
        try {
            val focused = visible.firstOrNull {
                it.isFocused && it.type == AccessibilityWindowInfo.TYPE_APPLICATION
            } ?: return blocked("no_focus")
            val bounds = Rect()
            val touch = visible.firstOrNull {
                it.getBoundsInScreen(bounds)
                bounds.contains(point.x.toInt(), point.y.toInt())
            }
            val root = focused.root ?: return blocked("missing_root")
            try {
                val target = root.packageName
                val id = playableWindow(targetPackages, target, focused.id, touch?.id, playingId)
                if (id == null) return blocked(when {
                    target?.toString() !in targetPackages -> "unsupported_package"
                    focused.id != touch?.id -> "key_covered"
                    else -> "window_changed"
                })
                return id
            } finally {
                root.recycle()
            }
        } finally {
            visible.forEach { it.recycle() }
        }
    }

    private fun checkTarget(): Boolean {
        if (playingId == null) return false
        if (targetWindow(requireNotNull(performance).point) != null) return true
        pause(text("已离开或被遮挡","已離開或被遮擋","Window changed or covered","画面変更・キーの重なり"))
        return false
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (connected === this) syncPanel()
    }

    fun openPanel() {
        // 横竖屏切换时，显示器事件可能先于新的窗口尺寸送达。按展开时的实际画幅选用校准。
        syncPanel()
        panel?.open()
    }

    override fun onDisplayAdded(displayId: Int) = Unit
    override fun onDisplayRemoved(displayId: Int) = Unit
    override fun onDisplayChanged(displayId: Int) {
        if (displayId == Display.DEFAULT_DISPLAY) syncPanel()
    }

    @Suppress("DEPRECATION")
    private fun screen(): RecorderScreen {
        val display = displays.getDisplay(Display.DEFAULT_DISPLAY)
        val size = DisplayMetrics().also { display.getRealMetrics(it) }
        return RecorderScreen(size.widthPixels, size.heightPixels, display.rotation, size.densityDpi)
    }

    fun syncPanel() {
        if (!player.catalog.exists() || !prefs.contains("song") || !power.isInteractive || keyguard.isKeyguardLocked || !prefs.getBoolean("floating", false)) {
            if (panel != null) hidePanel()
            return
        }
        val current = screen()
        // 刷新率变化也会触发 onDisplayChanged，只有画面尺寸或方向变化才重建。
        if (panel?.screen == current) return
        // 切出横屏应用经常伴随转屏。保留曲目进度，回到原方向后仍需手动继续。
        if (playing) log("playback.pause reason=display_changed")
        cancelTiming()
        panel?.close()
        if (player.songs.isEmpty()) player.readSongs()
        panel = RecorderPanel(this, current)
        log("overlay.shown screen=${current.width}x${current.height}")
    }

    fun refreshLibrary() {
        if (!playing) panel?.refreshLibrary()
    }

    fun reloadPanel(reset: Boolean, catalogChanged: Boolean = false) {
        if (catalogChanged) player.songs.clear()
        if (reset && player.songs.isNotEmpty()) player.resetSelection()
        if (reset) performance = null
        cancelTiming()
        panel?.close()
        panel = null
        syncPanel()
    }

    fun hidePanel() {
        if (panel != null) log("overlay.hidden playing=$playing")
        resetPlayback()
        panel?.close()
        panel = null
    }

    override fun onInterrupt() {
        log("accessibility.interrupted")
        if (playingId != null) pause()
    }

    override fun onDestroy() {
        log("accessibility.disconnected")
        hidePanel()
        if (connected === this) {
            displays.unregisterDisplayListener(this)
            unregisterReceiver(screenReceiver)
            connected = null
            onConnectionChanged?.invoke()
        }
        super.onDestroy()
    }

    private fun cancelTiming() {
        playingId = null
        editingTempo = false
        waitingForRelease = false
        generation++
        timing.removeCallbacksAndMessages(null)
    }

    fun resetPlayback() {
        cancelTiming()
        performance = null
    }

    fun stop() {
        log("playback.stop")
        resetPlayback()
        panel?.idle()
    }

    fun pause(reason: String = text("已暂停","已暫停","Paused","一時停止中")) {
        cancelTiming()
        log("playback.pause reason=$reason")
        panel?.paused(reason)
    }

    fun beginTempoEdit() {
        editingTempo = true
    }

    fun endTempoEdit(score: Score?) {
        editingTempo = false
        val song = performance ?: return
        if (score != null) {
            song.score = score
            log("playback.tempo bpm=${prefs.getInt("bpm", 0)}")
        }
        if (waitingForRelease) {
            waitingForRelease = false
            sendNext(song, SystemClock.uptimeMillis())
        }
    }

    private fun showTime(song: Performance) {
        if (!waitingForRelease) {
            val elapsed = (SystemClock.uptimeMillis() - song.origin).toInt()
            panel?.progress(elapsed, song.duration)
        }
        timing.postDelayed({ showTime(song) }, 200)
    }

    fun play(keys: List<KeyPoint>, score: Score, id: String) {
        val source = panel ?: return
        syncPanel()
        if (source !== panel || !source.screen.landscape) return
        // 演奏中切歌保留窗口约束，在校验新曲首个触点后废弃旧曲的全部回调。
        val switching = playing
        val resuming = !switching && performance != null
        // 暂停时可能重新校准或调速，继续只沿用下一音的位置。
        val song = Performance(source.screen, keys, score, id)
        if (resuming) song.next = requireNotNull(performance).next
        val action = if (switching) "switch" else if (resuming) "resume" else "start"
        log("playback.request action=$action bpm=${prefs.getInt("bpm", 0)} notes=${score.notes.size}")
        val window = targetWindow(song.point)
        if (switching || window == null) cancelTiming()
        if (switching) performance = null
        if (window == null) {
            if (resuming) source.paused(text("请先返回目标应用","請先返回目標應用程式","Return to the instrument","楽器の画面に戻ってください"))
            else source.idle(text("请打开乐器并确保按键未被遮挡","請開啟樂器並確保按鍵未被遮擋","Open instrument and uncover keys","楽器を開きキーを表示してください"))
            return
        }
        MainActivity.audio?.stop()
        performance = song
        playingId = window
        log("playback.accepted")
        val countdown = if (switching) 0 else 3
        val start = SystemClock.uptimeMillis() + countdown * 1000L
        val first = song.score.notes[song.next].start
        for (second in countdown downTo 1) {
            timing.postAtTime({
                if (checkTarget()) panel?.countdown(second)
            }, start - second * 1000L)
        }
        val due = if (resuming) start else start + first
        song.origin = due - first
        song.duration = song.score.duration
        timing.postAtTime({ showTime(song) }, start)
        timing.postAtTime({ sendNext(song, due) }, due)
    }

    private fun sendNext(song: Performance, due: Long) {
        syncPanel()
        if (!checkTarget()) return
        // 系统手势的抬手会打断滑杆，从展开开始挂起下一音，松手后按新速度继续。
        if (editingTempo) {
            waitingForRelease = true
            return
        }
        // 当前音和下一起音的间距使用同一份谱。中途调速从下一音对齐新时间轴。
        val score = song.score
        val tone = score.notes[song.next]
        val origin = due - tone.start
        song.origin = origin
        song.duration = score.duration
        val hold = tone.holdMillis(SystemClock.uptimeMillis() - origin)
        if (hold <= 0) {
            pause(text("节拍延迟，请降低速度","節拍延遲，請降低速度","Timing delayed · slow down","遅延発生・速度を下げてください"))
            return
        }
        val path = Path().apply { moveTo(song.point.x, song.point.y) }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0L, hold))
            .build()
        val current = generation
        val sent = dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription) {
                if (current != generation) return
                if (song.next == score.notes.lastIndex) {
                    timing.postAtTime({ finishSong(song) }, origin + score.duration)
                    return
                }
                song.next++
                val nextDue = origin + score.notes[song.next].start
                timing.postAtTime({ sendNext(song, nextDue) }, nextDue)
            }

            override fun onCancelled(gestureDescription: GestureDescription) {
                if (current == generation) pause(text("触控中断","觸控中斷","Touch cancelled","タッチ中断"))
            }
        }, timing)
        if (!sent) pause(text("触控失败","觸控失敗","Touch failed","タッチ失敗"))
        else if (song.next == 0) {
            val recent = player.ids("recent")
            if (recent.firstOrNull() != song.songId) {
                player.setIds("recent", (listOf(song.songId) + (recent - song.songId)).take(30))
            }
        }
    }

    private fun finishSong(song: Performance) {
        syncPanel()
        if (!checkTarget()) return
        if (prefs.getBoolean("repeat", false)) {
            // 保留当前窗口和已裁好的谱面，下一轮从所选小节开始，含开头的休止符。
            song.next = 0
            song.origin = SystemClock.uptimeMillis()
            song.duration = song.score.duration
            val due = song.origin + song.score.notes.first().start
            timing.postAtTime({ sendNext(song, due) }, due)
        } else {
            cancelTiming()
            performance = null
            log("playback.completed")
            panel?.idle(text("已演奏完","已演奏完","Finished","演奏完了"))
        }
    }
}
