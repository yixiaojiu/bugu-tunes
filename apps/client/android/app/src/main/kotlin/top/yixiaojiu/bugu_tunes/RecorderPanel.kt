package top.yixiaojiu.bugu_tunes

import android.accessibilityservice.GestureDescription
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.WindowManager.LayoutParams
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import android.widget.ScrollView
import kotlin.math.hypot
import kotlin.math.roundToInt

class RecorderPanel(private val service: RecorderService, val screen: RecorderScreen) {
    private val windows = service.getSystemService(WindowManager::class.java)
    private val player = service.player
    private val prefs = player.prefs
    private val t = service::text
    private val songs = player.songs
    private var songId = prefs.getString("song", null)!!
    private val song get() = songs.getValue(songId)
    private var bpm = prefs.getInt("bpm", 0)
    private var startBar = prefs.getInt("bar", 0)
    private var category = "all"
    private var browsing = false

    private fun dp(value: Int) = (value * screen.density / 160f).roundToInt()

    private var keys: List<KeyPoint>? = prefs.getString(screen.slot, null)?.split(";")?.map {
        val (x, y) = it.split(",")
        KeyPoint(x.toFloat(), y.toFloat())
    }
    private var calibration: CalibrationView? = null
    private val peach = 0xffffb37e.toInt()
    private val bar = LinearLayout(service).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        elevation = dp(3).toFloat()
    }
    private lateinit var message: TextView

    private fun pill(color: Int) = GradientDrawable().apply {
        cornerRadius = dp(24).toFloat()
        setColor(color)
    }

    private fun overlay(width: Int, height: Int) = LayoutParams(
        width, height, LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        LayoutParams.FLAG_NOT_FOCUSABLE or LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.TRANSLUCENT
    ).apply {
        gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        if (Build.VERSION.SDK_INT >= 30) {
            setFitInsetsTypes(0)
            layoutInDisplayCutoutMode = LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        } else if (Build.VERSION.SDK_INT >= 28) {
            layoutInDisplayCutoutMode = LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
    }

    private val params = overlay(dp(48), dp(48))

    init {
        collapse()
        windows.addView(bar, params)
    }

    fun open() {
        if (service.pausedScreen == null) idle() else paused(t("已暂停","Paused","一時停止中"))
    }

    private fun collapse() {
        browsing = false
        bar.removeAllViews()
        bar.background = pill(0xffffe2cb.toInt())
        bar.setPadding(0, 0, 0, 0)
        params.gravity = Gravity.TOP or Gravity.LEFT
        params.width = dp(48)
        params.height = dp(48)
        params.x = prefs.getInt("ballX_${screen.slot}", dp(20))
        params.y = prefs.getInt("ballY_${screen.slot}", dp(112))
        val icon = ImageView(service).apply {
            setImageResource(R.drawable.recorder_icon)
            contentDescription = t("展开布谷小调，拖动可移动","Open Bugu Tunes, drag to move","開く・ドラッグで移動")
            setOnClickListener { service.openPanel() }
        }
        bar.clipToOutline = true
        bar.addView(icon, LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
        if (bar.isAttachedToWindow) windows.updateViewLayout(bar, params)

        val slop = ViewConfiguration.get(service).scaledTouchSlop
        var x = 0f
        var y = 0f
        var fromX = 0
        var fromY = 0
        var dragging = false
        icon.setOnTouchListener { view, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    x = event.rawX
                    y = event.rawY
                    fromX = params.x
                    fromY = params.y
                    dragging = false
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = event.rawX - x
                    val dy = event.rawY - y
                    if (hypot(dx, dy) > slop) dragging = true
                    if (dragging) {
                        params.x = (fromX + dx.roundToInt()).coerceIn(dp(6), screen.width - dp(54))
                        params.y = (fromY + dy.roundToInt()).coerceIn(dp(32), screen.height - dp(80))
                        windows.updateViewLayout(bar, params)
                    }
                }
                MotionEvent.ACTION_UP -> if (dragging) {
                    prefs.edit().putInt("ballX_${screen.slot}", params.x)
                        .putInt("ballY_${screen.slot}", params.y).apply()
                } else view.performClick()
            }
            true
        }
    }

    private fun expand() {
        bar.removeAllViews()
        bar.setPadding(dp(6), dp(6), dp(6), dp(6))
        bar.background = pill(0xf5493954.toInt())
        params.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        params.width = minOf(dp(344), screen.width - dp(16))
        params.height = LayoutParams.WRAP_CONTENT
        params.x = 0
        params.y = dp(36)
        if (bar.isAttachedToWindow) windows.updateViewLayout(bar, params)
    }

    private fun row() = LinearLayout(service).apply {
        gravity = Gravity.CENTER
        bar.addView(this, LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
    }

    private fun LinearLayout.label(value: String) = TextView(service).also {
        it.text = value
        it.setTextColor(Color.WHITE)
        it.setSingleLine()
        it.ellipsize = TextUtils.TruncateAt.END
        it.textSize = 14f
        it.gravity = Gravity.CENTER
        it.setPadding(dp(4), 0, dp(4), 0)
        addView(it, LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f))
    }

    private fun LinearLayout.button(value: String, primary: Boolean = false, action: () -> Unit): TextView {
        val button = TextView(service).apply {
            text = value
            setSingleLine()
            textSize = 14f
            gravity = Gravity.CENTER
            setTextColor(if (primary) 0xff402b40.toInt() else Color.WHITE)
            background = pill(if (primary) peach else 0x28ffffff)
            minWidth = dp(48)
            setPadding(dp(8), 0, dp(8), 0)
            setOnClickListener { action() }
        }
        addView(button, LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, dp(42)).apply {
            setMargins(dp(2), dp(2), dp(2), dp(2))
        })
        return button
    }

    private fun LinearLayout.closeButton() {
        button(t("关闭悬浮球","Close ball","ボール終了")) { RecorderService.disablePanel(prefs) }
    }

    fun refreshLibrary() {
        if (browsing) library()
    }

    private fun library(scrollY: Int = 0) {
        browsing = true
        expand()
        row().apply {
            for ((tab, title) in listOf(
                "all" to t("全部","All","全曲"), "favorites" to t("收藏","Saved","保存"),
                "recent" to t("最近","Recent","履歴")
            )) button(title, category == tab) { category = tab; library() }
            button("×") { idle() }
        }
        val items = if (category == "all") songs.keys.toList() else player.ids(category)
        if (items.isEmpty()) {
            row().label(t("暂无曲目","No songs here","曲がありません")).minHeight = dp(64)
            return
        }
        val favorites = player.ids("favorites").toSet()
        val list = LinearLayout(service).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(service).apply { addView(list) }
        bar.addView(scroll, LayoutParams.MATCH_PARENT, minOf(dp(216), screen.height - dp(128)))
        if (scrollY != 0) scroll.post { scroll.scrollTo(0, scrollY) }
        for (item in items) {
            val entry = songs.getValue(item)
            val line = LinearLayout(service).apply { gravity = Gravity.CENTER }
            list.addView(line, LayoutParams.MATCH_PARENT, dp(48))
            val author = entry.getString("author")
            val title = entry.getString("title") + if (author.isEmpty()) "" else " · $author"
            line.label(title).apply {
                gravity = Gravity.CENTER_VERTICAL or Gravity.START
                minHeight = dp(48)
                if (item == songId) setTextColor(peach)
                setOnClickListener {
                    songId = item
                    bpm = song.getInt("bpm")
                    startBar = 0
                    player.select(songId, bpm, startBar, false)
                    idle()
                }
            }
            line.button(if (item in favorites) "♥" else "♡", item in favorites) {
                player.favorite(item)
                library(scroll.scrollY)
            }
        }
    }

    fun idle(status: String? = null) {
        browsing = false
        expand()
        row().apply {
            label(song.getString("title") + "  ▾").apply {
                textSize = 16f
                paint.isFakeBoldText = true
                minHeight = dp(46)
                ellipsize = TextUtils.TruncateAt.MIDDLE
                contentDescription = t("选曲","Choose song","選曲") + " · " + song.getString("title")
                setOnClickListener { library() }
            }
            button("⋯") { options() }.apply {
                textSize = 20f
                contentDescription = t("演奏选项","Playback options","演奏設定")
            }
            button(t("收起","Hide","畳む")) { collapse() }
        }
        row().apply {
            val saved = keys
            if (!screen.landscape) {
                label(t("横屏校准和播放","Rotate to play","横向きで再生"))
            } else {
                val main = if (saved == null) {
                    button(t("校准","Align","調整"), true) { calibrate() }
                } else {
                    button(t("播放","Play","再生"), true) { start(saved) }
                }
                (main.layoutParams as LinearLayout.LayoutParams).weight = 1f
            }
            closeButton()
        }
        if (status != null) row().label(status).apply {
            textSize = 12f
            setTextColor(peach)
            minHeight = dp(26)
        }
    }

    private fun options() {
        expand()
        row().apply {
            label(t("演奏选项","Playback options","演奏設定"))
            button(t("返回","Back","戻る")) { idle() }
        }
        row().apply {
            val speed = label("$bpm BPM")
            val original = song.getInt("bpm")
            val min = maxOf(1, original / 2)
            val slider = SeekBar(service).apply {
                contentDescription = t("演奏速度","Tempo","テンポ")
                progressTintList = ColorStateList.valueOf(peach)
                thumbTintList = ColorStateList.valueOf(peach)
                max = original + original / 2 - min
                progress = bpm - min
                setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(bar: SeekBar, value: Int, fromUser: Boolean) {
                        bpm = min + value
                        speed.text = "$bpm BPM"
                    }
                    override fun onStartTrackingTouch(bar: SeekBar) = Unit
                    override fun onStopTrackingTouch(bar: SeekBar) {
                        prefs.edit().putInt("bpm", bpm).apply()
                    }
                })
            }
            addView(slider, LinearLayout.LayoutParams(0, dp(42), 1.8f))
            button(t("原速","Reset","原速")) {
                slider.progress = original - min
                prefs.edit().putInt("bpm", bpm).apply()
            }
        }
        row().apply {
            val count = song.getJSONArray("bars").length()
            button("−") { startBar = (startBar + count - 1) % count; prefs.edit().putInt("bar",startBar).apply(); options() }
            label(t("第 ${startBar + 1} 小节","Bar ${startBar + 1}","${startBar + 1} 小節"))
            button("+") { startBar = (startBar + 1) % count; prefs.edit().putInt("bar",startBar).apply(); options() }
        }
        if (screen.landscape && keys != null) {
            row().button(t("重新校准","Realign keys","再調整")) { calibrate() }
        }
    }

    private fun calibrate() {
        val layer = CalibrationView(service, keys)
        calibration = layer
        windows.removeViewImmediate(bar)
        windows.addView(layer, overlay(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        expand()
        row().apply {
            label(t("先对齐 1 和 7","Align 1 and 7","1 と 7 を調整"))
            button(t("重置","Reset","戻す")) { layer.reset() }
            button(t("保存","Save","保存"), true) {
                val adjusted = layer.screenPoints()
                keys = adjusted
                prefs.edit().putString(screen.slot, adjusted.joinToString(";") { "${it.x},${it.y}" }).apply()
                endCalibration()
                idle(t("已保存键位","Keys saved","保存しました"))
            }
            button(t("取消","Cancel","取消")) {
                endCalibration()
                idle()
            }
        }
        windows.addView(bar, params)
    }

    private fun endCalibration() {
        calibration?.let { windows.removeViewImmediate(it) }
        calibration = null
    }

    private fun start(saved: List<KeyPoint>) {
        val data = song.getJSONArray("notes")
        val beats = List(data.length()) {
            val note = data.getJSONArray(it)
            Beat(note.getInt(0), note.getDouble(1), note.getDouble(2))
        }
        val score = scoreAt(beats, song.getInt("beats"), bpm, song.getJSONArray("bars").getInt(startBar))
        if (score.notes.isEmpty() || score.notes.any { it.end <= it.start || it.end - it.start > GestureDescription.getMaxGestureDuration() }) {
            service.stop()
            idle(t("请调整起始小节或速度","Change start bar or tempo","小節または速度を調整してください"))
            return
        }
        expand()
        message = row().label(song.getString("title"))
        row().apply {
            button(t("暂停","Pause","一時停止")) { service.pause() }
            button(t("停止","Stop","停止"), true) { service.stop() }
            closeButton()
        }
        service.play(saved, score, songId)
    }

    fun paused(text: String) {
        expand()
        val canResume = service.pausedScreen == screen
        row().label(if (canResume) text else t("请回原横屏方向","Restore orientation","元の向きに戻してください"))
        row().apply {
            if (canResume) button(t("继续","Resume","再開")) { start(requireNotNull(keys)) }
            button(t("停止","Stop","停止"), true) { service.stop() }
            button(t("收起","Hide","畳む")) { collapse() }
            closeButton()
        }
    }

    fun progress(text: String) {
        message.text = "$text   ·   ${song.getString("title")}"
    }

    fun close() {
        endCalibration()
        windows.removeViewImmediate(bar)
    }
}
