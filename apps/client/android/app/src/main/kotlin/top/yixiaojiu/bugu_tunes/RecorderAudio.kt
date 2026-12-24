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
import java.util.concurrent.LinkedBlockingQueue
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
        val gain = minOf(1.0, t / 0.004) * (0.25 + 0.12 * Math.exp(-maxOf(0.0, t - 0.004) / 0.016))
        return wave * gain * Math.exp(minOf(0, remaining) / 576.0)
    }

    // 双音与尾音先混合，只对超过 80% 满幅的峰值做软限幅。
    private fun tilePcm(mixed: Double): Short {
        val peak = Math.abs(mixed)
        val sample = if (peak <= 0.8) mixed else
            Math.copySign(0.8 + 0.18 * Math.tanh((peak - 0.8) / 0.18), mixed)
        return (sample * 32767).roundToInt().toShort()
    }

    private val chords = load(assets, guitar, 67200)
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

    private fun newTrack() = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(24000)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setBufferSizeInBytes(maxOf(4800, AudioTrack.getMinBufferSize(24000,
                AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)))
            .build()

    // 试玩以砖号跟踪持续音，手动点砖每次重新起音。按序消费，避免快速按下又松开时漏音。
    private class TileEvent(val keys: Map<Int, Int>, val tap: Boolean, val durationMs: Int)
    @Volatile private var session: LinkedBlockingQueue<TileEvent>? = null
    private class Voice(val key: Int, val start: Int, var end: Int)

    fun stepOnTiles(pressed: Map<Int, Int>) = enqueue(TileEvent(pressed, false, 0))

    fun tapTiles(keys: List<Int>, durationMs: Int) =
        enqueue(TileEvent(keys.withIndex().associate { it.index to it.value }, true, durationMs))

    private fun enqueue(event: TileEvent) {
        val current = session
        if (current != null) {
            current.add(event)
            return
        }
        if (event.keys.isEmpty()) return
        if (active != null) stop()
        val queue = LinkedBlockingQueue<TileEvent>()
        queue.add(event)
        session = queue
        Thread({
            val track = newTrack()
            try {
                val block = ShortArray(240)
                val mix = DoubleArray(block.size)
                val voices = mutableMapOf<Int, Voice>()
                var time = 0
                while (session === queue) {
                    // 尾音写完让 AudioTrack 播完缓冲区，等待下一次触控时不再写静音块。
                    if (voices.isEmpty() && track.playState == AudioTrack.PLAYSTATE_PLAYING) {
                        track.stop()
                    }
                    val change = if (voices.isEmpty()) queue.take() else queue.poll()
                    if (session !== queue) break
                    if (change != null) {
                        for ((id, voice) in voices) {
                            if (id !in change.keys && voice.end == Int.MAX_VALUE) {
                                voice.end = maxOf(time, voice.start + 1440)
                            }
                        }
                        for ((id, key) in change.keys) {
                            if (change.tap || voices[id]?.end != Int.MAX_VALUE) {
                                val end = if (change.durationMs == 0) Int.MAX_VALUE else time + change.durationMs * 24
                                voices[id] = Voice(key, time, end)
                            }
                        }
                    }
                    if (voices.isEmpty()) continue
                    if (track.playState != AudioTrack.PLAYSTATE_PLAYING) track.play()
                    val live = voices.values.iterator()
                    mix.fill(0.0)
                    while (live.hasNext()) {
                        val v = live.next()
                        if (time - v.end >= 2400) {
                            live.remove()
                            continue
                        }
                        for (i in block.indices) {
                            mix[i] += tileSample(v.key, time + i - v.start, v.end - time - i)
                        }
                    }
                    for (i in block.indices) block[i] = tilePcm(mix[i])
                    val written = track.write(block, 0, block.size)
                    if (written <= 0) break
                    time += written
                }
            } finally {
                track.release()
            }
        }, "tile-trial").start()
    }

    fun stop() {
        val pending = session
        session = null
        pending?.add(TileEvent(emptyMap(), false, 0))
        handler.removeCallbacks(tick)
        active?.let {
            active = null
            it.pause()
            it.flush()
            progress(-1)
        }
    }

    fun play(notes: List<List<Number>>, duration: Int, loop: Boolean, offset: Int, instrument: String) {
        val guitar = instrument == "guitar"
        val tiles = instrument == "music_tiles"
        stop()
        val track = newTrack()
        active = track
        length = duration * 24
        repeat = loop
        position = offset
        track.play()
        handler.post(tick)
        val initialFrames = length
        Thread({
            val block = ShortArray(480)
            val frames = initialFrames
            var start = 0
            var index = 0
            while (active === track) {
                val size = minOf(block.size, frames - start)
                for (i in 0 until size) {
                    val time = start + i
                    if (tiles) {
                        while (index < notes.size && notes[index][2].toInt() * 24 + 2400 <= time) index++
                        var mixed = 0.0
                        var j = index
                        while (j < notes.size && notes[j][1].toInt() * 24 <= time) {
                            val n = notes[j++]
                            val end = n[2].toInt() * 24
                            mixed += tileSample(n[0].toInt(), time - n[1].toInt() * 24, end - time)
                        }
                        block[i] = tilePcm(mixed)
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
