package top.yixiaojiu.bugu_tunes

import java.util.Locale
import kotlin.math.roundToInt

data class KeyPoint(val x: Float, val y: Float)

object KeyRow {
    // 2670 × 1200 横屏参考图。键组居中，间距按短边估算，避免宽屏把整排拉开。
    fun initial(width: Int, height: Int): List<KeyPoint> {
        val spacing = minOf(217.75f * height / 1200, width / 8f)
        return List(7) { i ->
            KeyPoint(width / 2f + (i - 3) * spacing, height * 958f / 1200)
        }
    }

    fun move(points: List<KeyPoint>, index: Int, target: KeyPoint): List<KeyPoint> {
        if (index in 1..5) return points.toMutableList().apply { this[index] = target }
        val left = if (index == 0) target else points.first()
        val right = if (index == 6) target else points.last()
        return List(7) { i ->
            KeyPoint(left.x + (right.x - left.x) * i / 6, left.y + (right.y - left.y) * i / 6)
        }
    }

    fun ordered(points: List<KeyPoint>) = points.zipWithNext().all { (a, b) -> a.x < b.x }
}

data class Tone(val key: Int, val start: Int, val end: Int, val guitar: Boolean = false) {
    // 相邻音间留出抬手时间。按绝对拍点调度，回调耗时不会逐音累加。
    fun holdMillis(elapsed: Long): Long {
        val available = end - elapsed - minOf(75, (end - start) / 3)
        return if (guitar) minOf(35L, available) else available
    }
}

data class RecorderScreen(val width: Int, val height: Int, val rotation: Int, val density: Int) {
    val landscape get() = width > height
    val slot get() = "${width}x${height}_$rotation"
}

data class Beat(val key: Int, val start: Double, val end: Double)
data class Score(val notes: List<Tone>, val duration: Int)

fun adjacentSong(order: List<String>, current: String, direction: Int): String {
    val index = order.indexOf(current)
    require(index >= 0)
    return order[(index + direction + order.size) % order.size]
}

// 与客户端精调滑杆使用相同的整数 BPM 上下限。连续切歌始终用原倍速计算。
fun tempoAt(original: Int, rate: Double) =
    (original * rate).roundToInt().coerceIn(maxOf(1, original / 2), original + original / 2)

fun scoreAt(beats: List<Beat>, total: Int, bpm: Int, from: Int, guitar: Boolean = false): Score {
    fun millis(beat: Double) = ((beat - from) * 60000.0 / bpm).roundToInt()
    val notes = beats.filter { if (guitar) it.start >= from else it.end > from }.map {
        Tone(it.key, maxOf(0, millis(it.start)), millis(it.end), guitar)
    }
    return Score(notes, millis(total.toDouble()))
}

fun preferredLanguage(locales: List<Locale>): String {
    val chinese = locales.firstOrNull { it.language == "zh" }
    if (chinese != null) {
        val traditional = chinese.script == "Hant" ||
            (chinese.script.isEmpty() && chinese.country in listOf("TW", "HK", "MO"))
        return if (traditional) "zh-TW" else "zh"
    }
    return locales.firstOrNull { it.language == "en" || it.language == "ja" }?.language ?: "zh"
}

// 焦点窗口和落点所在的最上层窗口必须是同一个。演奏过程中还要保持窗口 ID 不变。
internal fun playableWindow(
    targetPackages: Set<String>,
    focusedPackage: CharSequence?,
    focusedId: Int,
    touchId: Int?,
    playingId: Int?,
): Int? {
    if (focusedPackage?.toString() !in targetPackages || focusedId != touchId) return null
    if (playingId != null && focusedId != playingId) return null
    return focusedId
}
