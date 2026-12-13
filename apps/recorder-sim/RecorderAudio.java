package top.yixiaojiu.recorder_sim;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.media.VolumeShaper;
import android.os.Handler;
import android.os.Looper;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;

final class RecorderAudio {
    // 与 Web 的 audio.ts 共用同一份 WAV。单声道 PCM16，每个音 1.6 秒。
    private static final int RATE = 24000;
    private static final int NOTE_FRAMES = RATE * 1600 / 1000;
    private static final int RELEASE_MS = 80;
    private static final VolumeShaper.Configuration RELEASE = new VolumeShaper.Configuration.Builder()
        .setDuration(RELEASE_MS)
        .setInterpolatorType(VolumeShaper.Configuration.INTERPOLATOR_TYPE_LINEAR)
        .setCurve(new float[]{0f, 1f}, new float[]{1f, 0f})
        .build();

    private final AudioTrack track;
    private final Handler timer = new Handler(Looper.getMainLooper());
    private final Runnable endNote = this::stop;
    private VolumeShaper fade;

    RecorderAudio(InputStream wav) throws IOException {
        // 固定 44 字节 WAV 头，七个音按 1 到 7 排列。只在模拟台启动时写入一次。
        byte[] pcm = new byte[7 * NOTE_FRAMES * 2];
        DataInputStream input = new DataInputStream(wav);
        input.readFully(new byte[44]);
        input.readFully(pcm);
        track = new AudioTrack.Builder()
            .setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build())
            .setAudioFormat(new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(RATE)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build())
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(pcm.length)
            .build();
        if (track.write(pcm, 0, pcm.length) != pcm.length) {
            track.release();
            throw new IOException("竖笛采样写入失败");
        }
    }

    void press(int key) {
        stop();
        int start = (key - 1) * NOTE_FRAMES;
        // 先播起音，之后只循环 0.40 到 1.56 秒之间的延音。
        track.setPlaybackHeadPosition(start);
        track.setLoopPoints(start + RATE * 400 / 1000, start + RATE * 1560 / 1000, -1);
        track.play();
    }

    void lift() {
        if (track.getPlayState() != AudioTrack.PLAYSTATE_PLAYING) return;
        fade = track.createVolumeShaper(RELEASE);
        fade.apply(VolumeShaper.Operation.PLAY);
        timer.postDelayed(endNote, RELEASE_MS);
    }

    void stop() {
        // 278 BPM 连按时，下一音可能早于上一音的淡出结束。
        timer.removeCallbacks(endNote);
        if (track.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) track.pause();
        if (fade != null) {
            fade.close();
            fade = null;
        }
    }

    void close() {
        stop();
        track.release();
    }
}
