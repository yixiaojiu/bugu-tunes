package top.yixiaojiu.bugu_tunes

import android.accessibilityservice.GestureDescription
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.WindowManager.LayoutParams
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.TextView
import android.widget.ScrollView
import java.util.Locale
import kotlin.math.hypot
import kotlin.math.roundToInt

internal fun sliderRate(progress: Int): Double =
    if (progress in 47..53) 1.0 else (progress + 50) / 100.0

internal fun playbackTime(millis: Int): String =
    String.format(Locale.ROOT, "%02d:%02d", millis / 60000, millis / 1000 % 60)

class RecorderPanel(private val service: RecorderService, val screen: RecorderScreen) {
    private val windows = service.getSystemService(WindowManager::class.java)
    private val player = service.player
    private val prefs = player.prefs
    private val t = service::text
    private val songs = player.songs
    private var songId = prefs.getString("song", null)!!
    private val song get() = songs.getValue(songId)
    private val guitar = song.optString("instrument", "recorder") == "guitar"
    private val keySlot = if (guitar) "guitar_${screen.slot}" else screen.slot
    private var bpm = prefs.getInt("bpm", 0)
    private var startBar = prefs.getInt("bar", 0)
    private var category = "all"
    private var browsing = false
    private var pauseReason = t("已暂停","已暫停","Paused","一時停止中")

    private fun dp(value: Int) = (value * screen.density / 160f).roundToInt()

    private var keys: List<KeyPoint>? = prefs.getString(keySlot, null)?.split(";")?.map {
        val (x, y) = it.split(",")
        KeyPoint(x.toFloat(), y.toFloat())
    }
    private var calibration: CalibrationView? = null
    private val ink = 0xff493954.toInt()
    private val muted = 0xff806f87.toInt()
    private val accent = 0xffcc5524.toInt()
    private val peach = 0xffff965c.toInt()
    private val rose = 0xffc34062.toInt()
    private val bar = LinearLayout(service).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        elevation = dp(3).toFloat()
    }
    private lateinit var clock: TextView
    private lateinit var fill: View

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
        if (service.pausedScreen == null) idle() else paused(pauseReason)
    }

    private fun collapse() {
        browsing = false
        bar.removeAllViews()
        bar.background = pill(0xffffe2cb.toInt()).apply { setStroke(dp(2), Color.WHITE) }
        bar.setPadding(0, 0, 0, 0)
        params.gravity = Gravity.TOP or Gravity.LEFT
        params.width = dp(48)
        params.height = dp(48)
        params.x = prefs.getInt("ballX_${screen.slot}", dp(20))
        params.y = prefs.getInt("ballY_${screen.slot}", dp(112))
        val icon = ImageView(service).apply {
            setImageResource(R.drawable.recorder_icon)
            setPadding(dp(2), dp(2), dp(2), dp(2))
            contentDescription = t("展开布谷小调，拖动可移动","展開布穀小調，拖曳可移動","Open Bugu Tunes, drag to move","開く・ドラッグで移動")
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
        browsing = false
        bar.removeAllViews()
        bar.setPadding(dp(12), dp(4), dp(12), dp(9))
        bar.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            intArrayOf(0xfffff0e0.toInt(), 0xfcfffaf5.toInt(), 0xfdf7efff.toInt())
        ).apply {
            cornerRadius = dp(23).toFloat()
            setStroke(dp(1), Color.WHITE)
        }
        params.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        params.width = minOf(dp(308), screen.width - dp(16))
        params.height = LayoutParams.WRAP_CONTENT
        params.x = 0
        params.y = dp(32)
        if (bar.isAttachedToWindow) windows.updateViewLayout(bar, params)
    }

    private fun row(height: Int) = LinearLayout(service).apply {
        gravity = Gravity.CENTER
        bar.addView(this, LayoutParams.MATCH_PARENT, dp(height))
    }

    private fun LinearLayout.label(value: String, size: Int = 14, color: Int = ink) =
        TextView(service).also {
            it.text = value
            it.setTextColor(color)
            it.setSingleLine()
            it.ellipsize = TextUtils.TruncateAt.END
            it.textSize = size.toFloat()
            it.gravity = Gravity.CENTER
            addView(it, LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f))
        }

    private fun View.action(onClick: () -> Unit) {
        background = RippleDrawable(ColorStateList.valueOf(0x20493954), background, pill(Color.WHITE))
        setOnClickListener { onClick() }
    }

    private fun LinearLayout.icon(
        image: Int, description: String, width: Int = 44, size: Int = 22,
        tint: Int = ink, onClick: () -> Unit
    ) = ImageView(service).also {
        it.contentDescription = description
        it.setImageResource(image)
        it.setColorFilter(tint)
        val inset = dp(width - size) / 2
        it.setPadding(inset, inset, inset, inset)
        it.action(onClick)
        addView(it, dp(width), dp(width))
    }

    private fun LinearLayout.skip(direction: Int) {
        val description = if (direction == 1) t("下一首","下一首","Next","次の曲") else t("上一首","上一首","Previous","前の曲")
        icon(R.drawable.panel_skip, description, 48, 24) {
            selectSong(adjacentSong(player.order, songId, direction))
        }.apply {
            scaleX = direction.toFloat()
            isEnabled = player.order.size > 1
            if (!isEnabled) alpha = .35f
        }
    }

    private fun selectSong(id: String) {
        if (!service.playing && service.pausedScreen != null) {
            if (id == songId) return open()
            service.resetPlayback()
        }
        songId = id
        bpm = tempoAt(song.getInt("bpm"), player.rate)
        startBar = 0
        player.select(songId, bpm, startBar, false)
        if (service.playing) start(requireNotNull(keys)) else idle()
    }

    private fun speedSlider(toggle: TextView) {
        val original = song.getInt("bpm")
        val strip = row(48).apply { visibility = View.GONE }
        val tempo = TextView(service).apply {
            textSize = 12f
            setTextColor(muted)
            setSingleLine()
            gravity = Gravity.CENTER
        }
        fun display(rate: Double, value: Int) {
            val factor = (rate * 100).roundToInt() / 100.0
            toggle.text = "$factor×"
            tempo.text = "$value BPM"
        }
        display(player.rate, bpm)
        fun hideSlider() {
            strip.visibility = View.GONE
            toggle.setTextColor(ink)
        }
        toggle.contentDescription = t("演奏速度","演奏速度","Tempo","テンポ")
        toggle.action {
            if (strip.visibility == View.GONE) {
                if (service.playing) service.beginTempoEdit()
                strip.visibility = View.VISIBLE
                toggle.setTextColor(accent)
            } else {
                hideSlider()
                if (service.playing) service.endTempoEdit(null)
            }
        }
        val slider = SeekBar(service).apply {
            contentDescription = t("演奏速度","演奏速度","Tempo","テンポ")
            progressTintList = ColorStateList.valueOf(peach)
            progressBackgroundTintList = ColorStateList.valueOf(0xffdaceda.toInt())
            thumbTintList = ColorStateList.valueOf(peach)
            max = 100
            progress = (player.rate * 100).roundToInt() - 50
            setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                private var dragging = false

                override fun onStartTrackingTouch(bar: SeekBar) {
                    dragging = true
                }

                override fun onProgressChanged(bar: SeekBar, value: Int, fromUser: Boolean) {
                    val rate = sliderRate(value)
                    display(rate, tempoAt(original, rate))
                    if (fromUser && !dragging) applyRate(rate)
                }

                override fun onStopTrackingTouch(bar: SeekBar) {
                    dragging = false
                    val rate = sliderRate(bar.progress)
                    if (rate == 1.0) bar.progress = 50
                    applyRate(rate)
                }

                private fun applyRate(rate: Double) {
                    player.rate = rate
                    bpm = tempoAt(original, rate)
                    prefs.edit().putInt("bpm", bpm).apply()
                    if (service.playing) hideSlider()
                    if (service.pausedScreen != null) service.endTempoEdit(score() ?: return)
                }
            })
        }
        val scale = android.widget.FrameLayout(service)
        scale.addView(slider, LayoutParams.MATCH_PARENT, dp(40))
        for ((rate, position) in listOf("0.5" to Gravity.START, "1.0" to Gravity.CENTER_HORIZONTAL, "1.5" to Gravity.END)) {
            val mark = TextView(service).apply {
                text = rate
                textSize = 10f
                gravity = Gravity.CENTER
                setTextColor(muted)
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            scale.addView(mark, android.widget.FrameLayout.LayoutParams(dp(32), dp(16), position or Gravity.BOTTOM))
        }
        strip.addView(scale, LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f))
        strip.addView(tempo, dp(72), LayoutParams.MATCH_PARENT)
    }

    fun refreshLibrary() {
        if (browsing) library()
    }

    private fun library(scrollY: Int = 0) {
        expand()
        browsing = true
        params.width = minOf(dp(340), screen.width - dp(16))
        windows.updateViewLayout(bar, params)
        row(44).apply {
            for ((tab, title) in listOf(
                "all" to t("全部","全部","All","全曲"), "favorites" to t("收藏","收藏","Saved","保存"),
                "recent" to t("最近","最近","Recent","履歴")
            )) {
                label(title, 14, if (category == tab) accent else muted).apply {
                    paint.isFakeBoldText = category == tab
                    isSelected = category == tab
                    action { category = tab; library() }
                }
            }
            icon(R.drawable.panel_close, t("返回","返回","Back","戻る"), tint = muted) { open() }
        }
        val items = player.sameInstrument(if (category == "all") songs.keys else player.ids(category), song)
        if (items.isEmpty()) {
            row(64).label(t("暂无曲目","目前沒有曲目","No songs here","曲がありません"), 14, muted)
            return
        }
        val favorites = player.ids("favorites").toSet()
        val list = LinearLayout(service).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(service).apply { addView(list) }
        val height = minOf(dp(240), dp(48) * items.size, screen.height - dp(128))
        bar.addView(scroll, LayoutParams.MATCH_PARENT, height)
        if (scrollY != 0) scroll.post { scroll.scrollTo(0, scrollY) }
        for (item in items) {
            val entry = songs.getValue(item)
            val line = LinearLayout(service).apply { gravity = Gravity.CENTER }
            list.addView(line, LayoutParams.MATCH_PARENT, dp(48))
            val author = entry.getString("author")
            val title = entry.getString("title") + if (author.isEmpty()) "" else " · $author"
            if (item == songId) line.background = pill(0xffffe6d3.toInt())
            line.label(title, 14, if (item == songId) accent else ink).apply {
                gravity = Gravity.CENTER_VERTICAL or Gravity.START
                setPadding(dp(12), 0, 0, 0)
                action {
                    player.order = items
                    selectSong(item)
                }
            }
            val saved = item in favorites
            line.icon(
                if (saved) R.drawable.panel_saved else R.drawable.panel_heart,
                if (saved) t("取消收藏","取消收藏","Unsave","保存解除") else t("收藏","收藏","Save","保存"),
                size = 19, tint = if (saved) rose else muted
            ) {
                player.favorite(item)
                library(scroll.scrollY)
            }
        }
    }

    fun idle(status: String? = null) {
        controls(status = status ?: if (!screen.landscape)
            t("横屏校准和播放","橫向校正和播放","Rotate to play","横向きで再生") else null)
    }

    fun paused(text: String) {
        pauseReason = text
        controls(paused = true, status = if (service.pausedScreen == screen) text
            else t("请回原横屏方向","請轉回原本的橫向位置","Restore orientation","元の向きに戻してください"))
    }

    private fun controls(playing: Boolean = false, paused: Boolean = false, status: String? = null) {
        expand()
        val idle = !playing && !paused
        row(44).apply {
            addView(ImageView(service).apply {
                setImageResource(R.drawable.panel_music)
                setColorFilter(peach)
                setPadding(dp(3), 0, dp(3), 0)
            }, dp(26), dp(24))
            val title = (if (guitar) t("吉他","吉他","Guitar","ギター") else t("竖笛","直笛","Recorder","リコーダー")) +
                " · " + song.getString("title")
            // 选曲箭头跟着曲名，右侧留给状态和操作按钮。
            val heading = LinearLayout(service)
            addView(heading, LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f))
            heading.label(title, 16).apply {
                gravity = Gravity.CENTER_VERTICAL or Gravity.START
                setPadding(dp(5), 0, dp(4), 0)
                paint.isFakeBoldText = true
                if (!playing) {
                    contentDescription = t("选曲","選曲","Choose song","選曲") + " · " + title
                    val arrow = service.getDrawable(R.drawable.panel_down)!!.mutate()
                    arrow.setBounds(0, 0, dp(14), dp(14))
                    arrow.setTint(muted)
                    compoundDrawablePadding = dp(5)
                    setCompoundDrawables(null, null, arrow, null)
                    layoutParams = LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.MATCH_PARENT)
                    action { library() }
                }
            }
            // 状态与时钟共用标题行，长提示可在这一行内折行。
            if (status != null) {
                addView(TextView(service).apply {
                    text = status
                    textSize = 12f
                    setTextColor(if (paused) muted else accent)
                    gravity = Gravity.CENTER_VERTICAL or Gravity.END
                    maxWidth = dp(110)
                    maxLines = 2
                    ellipsize = TextUtils.TruncateAt.END
                }, LayoutParams.WRAP_CONTENT, LayoutParams.MATCH_PARENT)
            }
            if (!playing) {
                icon(R.drawable.panel_more, t("更多","更多","More","その他"), tint = muted) { options() }
                icon(R.drawable.panel_down, t("收起","收起","Hide","畳む"), size = 19, tint = muted) { collapse() }
            } else {
                clock = TextView(service).apply {
                    textSize = 13f
                    setTextColor(muted)
                    gravity = Gravity.CENTER
                    text = "00:00"
                }
                addView(clock, dp(68), LayoutParams.MATCH_PARENT)
            }
        }
        val track = android.widget.FrameLayout(service).apply {
            background = pill(0xffebdfdf.toInt())
            alpha = if (playing) 1f else 0f
            fill = View(service).apply {
                background = pill(peach)
                pivotX = 0f
                scaleX = 0f
            }
            addView(fill, LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
        }
        bar.addView(track, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(3)).apply {
            setMargins(dp(8), 0, dp(8), dp(5))
        })
        val saved = keys
        val ready = screen.landscape && (!paused || service.pausedScreen == screen)
        row(48).apply {
            val speed = label("", 14).apply { paint.isFakeBoldText = true }
            skip(-1)
            when {
                playing -> icon(R.drawable.panel_pause, t("暂停","暫停","Pause","一時停止"), 48, 36) {
                    service.pause()
                }
                !ready -> icon(R.drawable.panel_play, t("横屏播放","橫向播放","Rotate to play","横向きで再生"), 48, 36) {}.apply {
                    isEnabled = false
                    alpha = .3f
                }
                saved == null -> label(t("校准","校正","Align","調整"), 14).apply {
                    layoutParams = LinearLayout.LayoutParams(dp(60), dp(38))
                    background = pill(0xffffdcc2.toInt())
                    paint.isFakeBoldText = true
                    action { calibrate() }
                }
                else -> icon(R.drawable.panel_play,
                    if (idle) t("播放","播放","Play","再生") else t("继续","繼續","Resume","再開"),
                    48, 36
                ) { start(saved) }
            }
            skip(1)
            if (idle) addView(View(service), LinearLayout.LayoutParams(0, 1, 1f))
            else icon(R.drawable.panel_stop, t("停止","停止","Stop","停止"), 48, 22, muted) {
                service.stop()
            }.layoutParams = LinearLayout.LayoutParams(0, dp(48), 1f)
            speedSlider(speed)
        }
    }

    private fun options() {
        expand()
        row(44).apply {
            label(t("演奏选项","演奏選項","Playback options","演奏設定"), 16).apply {
                gravity = Gravity.CENTER_VERTICAL or Gravity.START
                setPadding(dp(9), 0, 0, 0)
                paint.isFakeBoldText = true
            }
            icon(R.drawable.panel_close, t("返回","返回","Back","戻る"), tint = muted) { open() }
        }
        row(44).apply {
            val count = song.getJSONArray("bars").length()
            label(t("起始小节","起始小節","Start bar","開始小節")).apply {
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
                setPadding(dp(9), 0, 0, 0)
            }
            fun step(text: String, offset: Int) {
                label(text, 22).apply {
                    layoutParams = LinearLayout.LayoutParams(dp(44), dp(44))
                    action {
                        val next = (startBar + count + offset) % count
                        if (next == startBar) return@action
                        service.resetPlayback()
                        startBar = next
                        prefs.edit().putInt("bar", startBar).apply()
                        options()
                    }
                }
            }
            step("−", -1)
            label("${startBar + 1}").apply {
                layoutParams = LinearLayout.LayoutParams(dp(46), dp(34))
                background = pill(0xffffe6d3.toInt())
            }
            step("+", 1)
        }
        if (screen.landscape && keys != null) {
            row(44).apply {
                label(t("重新校准","重新校正","Realign keys","再調整")).apply {
                    gravity = Gravity.START or Gravity.CENTER_VERTICAL
                    setPadding(dp(9), 0, 0, 0)
                }
                addView(ImageView(service).apply {
                    setImageResource(R.drawable.panel_align)
                    setColorFilter(muted)
                }, dp(40), dp(20))
                action { calibrate() }
            }
        }
        row(44).apply {
            label(t("关闭悬浮球","關閉懸浮球","Close floating ball","ボールを閉じる"), 14, rose).apply {
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
                setPadding(dp(9), 0, 0, 0)
            }
            addView(ImageView(service).apply {
                setImageResource(R.drawable.panel_power)
                setColorFilter(rose)
            }, dp(40), dp(20))
            action { RecorderService.disablePanel(prefs) }
        }
    }

    private fun calibrate() {
        val layer = CalibrationView(service, keys, guitar)
        calibration = layer
        windows.removeViewImmediate(bar)
        windows.addView(layer, overlay(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        expand()
        val hint = if (guitar) t("先对齐 C 和 G7","先對齊 C 和 G7","Align C and G7 first","C と G7 を調整")
            else t("先对齐 1 和 7","先對齊 1 和 7","Align 1 and 7 first","1 と 7 を調整")
        row(40).label(hint, 15).paint.isFakeBoldText = true
        row(44).apply {
            label(t("取消","取消","Cancel","取消"), 14, muted).action {
                endCalibration()
                open()
            }
            label(t("重置","重置","Reset","戻す")).action { layer.reset() }
            label(t("保存","儲存","Save","保存")).apply {
                background = pill(0xffffdcc2.toInt())
                paint.isFakeBoldText = true
                action {
                    val adjusted = layer.screenPoints()
                    keys = adjusted
                    prefs.edit().putString(keySlot, adjusted.joinToString(";") { "${it.x},${it.y}" }).apply()
                    endCalibration()
                    if (service.pausedScreen != null) open()
                    else idle(t("已保存键位","已儲存鍵位","Keys saved","保存しました"))
                }
            }
        }
        windows.addView(bar, params)
    }

    private fun endCalibration() {
        calibration?.let { windows.removeViewImmediate(it) }
        calibration = null
    }

    private fun score(): Score? {
        val data = song.getJSONArray("notes")
        val beats = List(data.length()) {
            val note = data.getJSONArray(it)
            Beat(note.getInt(0), note.getDouble(1), note.getDouble(2))
        }
        val score = scoreAt(beats, song.getInt("beats"), bpm, song.getJSONArray("bars").getInt(startBar), guitar)
        if (score.notes.isEmpty() || score.notes.any { it.end <= it.start || (!guitar && it.end - it.start > GestureDescription.getMaxGestureDuration()) }) {
            service.stop()
            idle(t("请调整起始小节或速度","請調整起始小節或速度","Change start bar or tempo","小節または速度を調整してください"))
            return null
        }
        return score
    }

    private fun start(saved: List<KeyPoint>) {
        val score = score() ?: return
        controls(playing = true)
        service.play(saved, score, songId)
    }

    fun countdown(seconds: Int) {
        clock.text = t("准备","準備","Ready","準備") + "  $seconds"
    }

    fun progress(elapsed: Int, duration: Int) {
        val time = playbackTime(elapsed)
        if (clock.text != time) clock.text = time
        fill.scaleX = elapsed.toFloat() / duration
    }

    fun close() {
        endCalibration()
        windows.removeViewImmediate(bar)
    }
}
