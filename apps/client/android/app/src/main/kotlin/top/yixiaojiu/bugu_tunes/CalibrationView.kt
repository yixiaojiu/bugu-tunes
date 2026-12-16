package top.yixiaojiu.bugu_tunes

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.view.MotionEvent
import android.view.View
import kotlin.math.hypot

/** 只在校准时挡住游戏触摸。保存后移除整层，演奏期间只有顶部控制条。 */
class CalibrationView(context: Context, private val saved: List<KeyPoint>?, private val guitar: Boolean) : View(context) {
    private val chords = listOf("C", "Dm", "Em", "F", "G", "Am", "G7")
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private var points = emptyList<KeyPoint>()
    private var selected = -1
    private var grabX = 0f
    private var grabY = 0f
    private val radius get() = minOf(height * .062f, width / 19f)

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val offset = IntArray(2)
        getLocationOnScreen(offset)
        points = if (saved == null) KeyRow.initial(w, h)
        else saved.map { KeyPoint(it.x - offset[0], it.y - offset[1]) }
    }

    fun reset() {
        points = KeyRow.initial(width, height)
        invalidate()
    }

    fun screenPoints(): List<KeyPoint> {
        val offset = IntArray(2)
        getLocationOnScreen(offset)
        return points.map { KeyPoint(it.x + offset[0], it.y + offset[1]) }
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(0x24000000)
        paint.strokeWidth = resources.displayMetrics.density * 2.5f
        paint.textSize = radius * if (guitar) .47f else .67f
        paint.isFakeBoldText = true
        points.forEachIndexed { index, point ->
            val accent = if (index == 0 || index == 6) 0xffff9950.toInt() else 0xff8c64dc.toInt()
            paint.style = Paint.Style.FILL
            paint.color = if (index == selected) 0x80ffffff.toInt() else 0x24ffffff
            canvas.drawCircle(point.x, point.y, radius, paint)
            paint.color = accent
            paint.style = Paint.Style.STROKE
            canvas.drawCircle(point.x, point.y, radius, paint)
            paint.style = Paint.Style.FILL
            canvas.drawCircle(point.x, point.y, radius * .08f, paint)
            val top = if (point.y > 2.15f * radius) point.y - 1.57f * radius else point.y + 1.57f * radius
            canvas.drawCircle(point.x, top, .48f * radius, paint)
            paint.color = Color.WHITE
            canvas.drawText(if (guitar) chords[index] else (index + 1).toString(),
                point.x, top - (paint.ascent() + paint.descent()) / 2, paint)
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                selected = points.indexOfFirst { hypot(it.x - event.x, it.y - event.y) <= radius * 1.2f }
                if (selected >= 0) {
                    grabX = points[selected].x - event.x
                    grabY = points[selected].y - event.y
                }
            }
            MotionEvent.ACTION_MOVE -> if (selected >= 0) {
                val target = KeyPoint(
                    (event.x + grabX).coerceIn(radius, width - radius),
                    (event.y + grabY).coerceIn(radius, height - radius)
                )
                val adjusted = KeyRow.move(points, selected, target)
                if (KeyRow.ordered(adjusted)) points = adjusted
            }
            MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_UP -> selected = -1
        }
        invalidate()
        return true
    }
}
