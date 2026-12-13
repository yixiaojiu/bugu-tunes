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
    fun text(zh: String, en: String, ja: String) = when (player.language()) {
        "ja" -> ja
        "en" -> en
        else -> zh
    }
    private var panel: RecorderPanel? = null
    private class Performance(
        val screen: RecorderScreen,
        val keys: List<KeyPoint>,
        val score: Score,
        val songId: String,
    ) {
        var next = 0
        val point get() = keys[score.notes[next].key]
    }

    private var performance: Performance? = null
    val playing get() = playingId != null
    private var playingId: Int? = null
    val pausedScreen get() = performance?.screen
    private val targetPackages by lazy { resources.getStringArray(R.array.recorder_targets).toSet() }
    private var generation = 0
    private val timing = Handler(Looper.getMainLooper())
    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == Intent.ACTION_SCREEN_OFF) hidePanel() else syncPanel()
        }
    }

    override fun onServiceConnected() {
        connected = this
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

    @Suppress("DEPRECATION")
    private fun targetWindow(point: KeyPoint): Int? {
        // Android 按从上到下的顺序返回窗口。只读取焦点窗口根节点的包名。
        val visible = windows
        try {
            val focused = visible.firstOrNull {
                it.isFocused && it.type == AccessibilityWindowInfo.TYPE_APPLICATION
            } ?: return null
            val bounds = Rect()
            val touch = visible.firstOrNull {
                it.getBoundsInScreen(bounds)
                bounds.contains(point.x.toInt(), point.y.toInt())
            }
            val root = focused.root ?: return null
            try {
                return playableWindow(targetPackages, root.packageName, focused.id, touch?.id, playingId)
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
        pause(text("已离开或被遮挡","Window changed or covered","画面変更・キーの重なり"))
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
        cancelTiming()
        panel?.close()
        if (player.songs.isEmpty()) player.readSongs()
        panel = RecorderPanel(this, current)
    }

    fun refreshLibrary() {
        if (playingId == null && performance == null) panel?.refreshLibrary()
    }

    fun reloadPanel(reset: Boolean, catalogChanged: Boolean = false) {
        if (catalogChanged) player.songs.clear()
        if (reset) performance = null
        cancelTiming()
        panel?.close()
        panel = null
        syncPanel()
    }

    fun hidePanel() {
        cancelTiming()
        performance = null
        panel?.close()
        panel = null
    }

    override fun onInterrupt() {
        if (playingId != null) pause()
    }

    override fun onDestroy() {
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
        generation++
        timing.removeCallbacksAndMessages(null)
    }

    fun stop() {
        cancelTiming()
        performance = null
        panel?.idle(text("已停止","Stopped","停止しました"))
    }

    fun pause(reason: String = text("已暂停","Paused","一時停止中")) {
        cancelTiming()
        panel?.paused(reason)
    }

    fun play(keys: List<KeyPoint>, score: Score, id: String) {
        val source = panel ?: return
        syncPanel()
        if (source !== panel || !source.screen.landscape) return
        val resuming = performance != null
        val song = performance ?: Performance(source.screen, keys, score, id)
        val window = targetWindow(song.point)
        if (window == null) {
            cancelTiming()
            if (resuming) source.paused(text("请先返回目标应用","Return to the instrument","楽器の画面に戻ってください"))
            else source.idle(text("请打开乐器并确保按键未被遮挡","Open instrument and uncover keys","楽器を開きキーを表示してください"))
            return
        }
        MainActivity.audio?.stop()
        performance = song
        playingId = window
        val start = SystemClock.uptimeMillis() + 3000
        val first = song.score.notes[song.next].start
        val origin = if (resuming) start - first else start
        for (second in 3 downTo 1) {
            timing.postAtTime({
                if (checkTarget()) panel?.progress(text("准备","Ready","準備") + "  $second")
            }, start - second * 1000L)
        }
        timing.postAtTime({ sendNext(song, origin) }, origin + first)
    }

    private fun sendNext(song: Performance, origin: Long) {
        syncPanel()
        if (!checkTarget()) return
        val tone = song.score.notes[song.next]
        val hold = tone.holdMillis(SystemClock.uptimeMillis() - origin)
        if (hold <= 0) {
            pause(text("节拍延迟，请降低速度","Timing delayed · slow down","遅延発生・速度を下げてください"))
            return
        }
        val path = Path().apply { moveTo(song.point.x, song.point.y) }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0L, hold))
            .build()
        panel?.progress("♪ ${tone.key + 1}  ·  ${song.next + 1}/${song.score.notes.size}")
        val current = generation
        val sent = dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription) {
                if (current != generation) return
                if (song.next == song.score.notes.lastIndex) {
                    timing.postAtTime({ finishSong(song) }, origin + song.score.duration)
                    return
                }
                song.next++
                timing.postAtTime({ sendNext(song, origin) }, origin + song.score.notes[song.next].start)
            }

            override fun onCancelled(gestureDescription: GestureDescription) {
                if (current == generation) pause(text("触控中断","Touch cancelled","タッチ中断"))
            }
        }, timing)
        if (!sent) pause(text("触控失败","Touch failed","タッチ失敗"))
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
            val origin = SystemClock.uptimeMillis()
            timing.postAtTime({ sendNext(song, origin) }, origin + song.score.notes.first().start)
        } else {
            cancelTiming()
            performance = null
            panel?.idle(text("已演奏完","Finished","演奏完了"))
        }
    }
}
