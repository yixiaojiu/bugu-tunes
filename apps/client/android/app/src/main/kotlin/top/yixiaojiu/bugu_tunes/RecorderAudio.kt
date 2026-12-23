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

// 和网页共用 24 kHz 单声道采样。仅竖笛循环 0.40–1.56 秒的延音。
internal class RecorderAudio(assets: AssetManager, recorder: String, guitar: String, val progress: (Int) -> Unit) {
    private val flute = load(assets, recorder, 38400)
    private val tileFrequencies = doubleArrayOf(261.625,293.665,329.63,349.23,391.995,440.0,493.885,523.25)
    // 同一格的两块砖同时起音，上一格的尾音仍可与它们重叠。
    private fun tileSample(key: Int, elapsed: Int, remaining: Int): Double {
        val t = elapsed / 24000.0
        val bend = minOf(t, 0.018)
        val phase = 2 * Math.PI * tileFrequencies[key] * (t - 0.025 * bend * (1 - bend / 0.036))
        val wave = Math.sin(phase) + 0.21 * Math.sin(2 * phase) + 0.025 * Math.sin(3 * phase)
        val gain = minOf(1.0, t / 0.004) * (0.14 + 0.12 * Math.exp(-maxOf(0.0, t - 0.004) / 0.016))
        return wave * gain * Math.exp(minOf(0, remaining) / 576.0)
    }

    private val chords = load(assets, guitar, 67200)
    private val handler = Handler(Looper.getMainLooper())
    @Volatile private var active: AudioTrack? = null
    private var position = 0
    private var length = 0
    private var repeat = false
    @Volatile private var tilesReleased = false

    fun releaseTiles() {
        tilesReleased = true
    }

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

    private fun load(assets: AssetManager, name: String, frames: Int): ShortArray {
        val pcm = ShortArray(7 * frames)
        val bytes = ByteArray(pcm.size * 2)
        DataInputStream(assets.open(name)).use {
            it.readFully(ByteArray(44))
            it.readFully(bytes)
        }
        ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm)
        return pcm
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

    fun play(notes: List<List<Number>>, duration: Int, loop: Boolean, offset: Int, instrument: String, holdTiles: Boolean) {
        val guitar = instrument == "guitar"
        val tiles = instrument == "music_tiles"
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
        repeat = loop || holdTiles
        tilesReleased = false
        position = offset
        track.play()
        handler.post(tick)
        val initialFrames = length
        Thread({
            val block = ShortArray(480)
            // 按住期间连续合成，松开后保留短按的最短音长和 100ms 尾音。
            var frames = if (holdTiles) Int.MAX_VALUE else initialFrames
            var start = 0
            var index = 0
            while (active === track) {
                if (holdTiles && tilesReleased && frames == Int.MAX_VALUE) {
                    frames = maxOf(initialFrames, start + 2400)
                }
                val size = minOf(block.size, frames - start)
                for (i in 0 until size) {
                    val time = start + i
                    if (tiles) {
                        while (!holdTiles && index < notes.size && notes[index][2].toInt() * 24 + 2400 <= time) index++
                        var mixed = 0.0
                        var j = index
                        while (j < notes.size && notes[j][1].toInt() * 24 <= time) {
                            val n = notes[j++]
                            val end = if (holdTiles) frames - 2400 else n[2].toInt() * 24
                            mixed += tileSample(n[0].toInt(), time - n[1].toInt() * 24, end - time)
                        }
                        block[i] = (mixed.coerceIn(-1.0, 1.0) * 32767).roundToInt().toShort()
                        continue
                    }
                    while (index < notes.size && notes[index][2].toInt() * 24 <= time) index++
                    val note = notes.getOrNull(index)
                    block[i] = if (note == null || time < note[1].toInt() * 24) 0 else {
                        val elapsed = time - note[1].toInt() * 24
                        // 吉他的结束点已由谱面按下一次拨弦和 2.8s 上限裁好，切音前淡出 15ms。
                        val sample = if (guitar) chords[note[0].toInt() * 67200 + elapsed] else {
                            val cursor = if (elapsed < 37440) elapsed else 9600 + (elapsed - 9600) % 27840
                            flute[note[0].toInt() * 38400 + cursor]
                        }
                        val fade = minOf(if (guitar) 360 else 1920, (note[2].toInt() - note[1].toInt()) * 6)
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
