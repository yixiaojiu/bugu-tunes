package top.yixiaojiu.bugu_tunes

import android.content.res.AssetManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import java.io.DataInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.roundToInt

// 和网页共用 24 kHz 单声道采样，循环区间 0.40–1.56 秒。
internal class RecorderAudio(assets: AssetManager, name: String, val progress: (Int) -> Unit) {
    private val pcm = ShortArray(7 * 38400)
    private val handler = Handler(Looper.getMainLooper())
    @Volatile private var active: AudioTrack? = null
    private var position = 0
    private var length = 0
    private var repeat = false
    private val tick = object : Runnable {
        override fun run() {
            val track = active ?: return
            val frame = track.playbackHeadPosition
            if (!repeat && frame >= length) {
                stop()
                return
            }
            progress(position + (frame % length) / 24)
            handler.postDelayed(this, 24)
        }
    }

    init {
        val bytes = ByteArray(pcm.size * 2)
        DataInputStream(assets.open(name)).use {
            it.readFully(ByteArray(44))
            it.readFully(bytes)
        }
        ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm)
    }

    fun stop() {
        handler.removeCallbacks(tick)
        active?.let {
            active = null
            it.pause()
            it.flush()
            progress(-1)
        }
    }

    fun play(notes: List<List<Number>>, duration: Int, loop: Boolean, offset: Int) {
        stop()
        val track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(24000)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setBufferSizeInBytes(maxOf(4800, AudioTrack.getMinBufferSize(24000,
                AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)))
            .build()
        active = track
        length = duration * 24
        repeat = loop
        position = offset
        track.play()
        handler.post(tick)
        val frames = length
        Thread({
            val block = ShortArray(480)
            var start = 0
            var index = 0
            while (active === track) {
                val size = minOf(block.size, frames - start)
                for (i in 0 until size) {
                    val time = start + i
                    while (index < notes.size && notes[index][2].toInt() * 24 <= time) index++
                    val note = notes.getOrNull(index)
                    block[i] = if (note == null || time < note[1].toInt() * 24) 0 else {
                        val elapsed = time - note[1].toInt() * 24
                        val cursor = if (elapsed < 37440) elapsed else 9600 + (elapsed - 9600) % 27840
                        val sample = pcm[note[0].toInt() * 38400 + cursor]
                        val fade = minOf(1920, (note[2].toInt() - note[1].toInt()) * 6)
                        (sample * minOf(1.0, (note[2].toInt() * 24 - time).toDouble() / fade)).roundToInt().toShort()
                    }
                }
                val written = track.write(block, 0, size)
                if (written <= 0) break
                start += written
                if (start == frames) {
                    if (!loop) break
                    start = 0
                    index = 0
                }
            }
            if (active === track) {
                // 短音也要满足设备起播所需的缓冲量，等待尾音播放完再释放。
                track.write(ShortArray(track.bufferSizeInFrames),0,track.bufferSizeInFrames)
                while (active === track && track.playbackHeadPosition < frames) Thread.sleep(10)
            }
            handler.post {
                if (active === track) stop()
                track.release()
            }
        }, "recorder-preview").start()
    }
}
