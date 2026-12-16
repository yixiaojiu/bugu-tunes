package top.yixiaojiu.bugu_tunes

import android.app.Activity
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.MediaController
import android.widget.VideoView

class TutorialActivity : Activity() {
    private lateinit var video: VideoView
    private var position = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val (clip, orientation) = when (intent.action) {
            "accessibilityVideo" -> R.raw.tutorial_accessibility to ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
            "panelVideo" -> R.raw.tutorial_panel to ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            else -> error("Unknown tutorial")
        }
        requestedOrientation = orientation
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            fitsSystemWindows = true
        }
        video = VideoView(this)
        val controller = MediaController(this, false)
        video.setMediaController(controller)
        video.setVideoURI(Uri.parse("android.resource://$packageName/$clip"))
        video.setOnCompletionListener { controller.show(0) }
        root.addView(video, FrameLayout.LayoutParams(-1, -1, Gravity.CENTER))

        val close = ImageButton(this).apply {
            contentDescription = getString(android.R.string.cancel)
            setImageResource(R.drawable.panel_close)
            setColorFilter(Color.WHITE)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(0x99000000.toInt())
            }
            setOnClickListener { finish() }
        }
        val density = resources.displayMetrics.density
        val size = (48 * density).toInt()
        root.addView(close, FrameLayout.LayoutParams(size, size, Gravity.TOP or Gravity.START).apply {
            marginStart = (8 * density).toInt()
            topMargin = marginStart
        })
        setContentView(root)
        video.start()
    }

    override fun onPause() {
        position = video.currentPosition
        video.pause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (position > 0) video.seekTo(position)
    }
}
