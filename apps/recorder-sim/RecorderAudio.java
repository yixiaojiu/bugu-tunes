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
    // 与 Web 共用单声道 PCM16 采样。竖笛每音 1.6 秒，吉他每和弦 2.8 秒。
    private static final int RATE = 24000;
    private static final int NOTE_FRAMES = RATE * 1600 / 1000;
    private static final int RELEASE_MS = 80;
    private static final VolumeShaper.Configuration RELEASE = new VolumeShaper.Configuration.Builder()
        .setDuration(RELEASE_MS)
        .setInterpolatorType(VolumeShaper.Configuration.INTERPOLATOR_TYPE_LINEAR)
        .setCurve(new float[]{0f, 1f}, new float[]{1f, 0f})
        .build();

    private final AudioTrack recorder;
    private final AudioTrack[] chords = new AudioTrack[7];
    private AudioTrack track;
    private final Handler timer = new Handler(Looper.getMainLooper());
    private final Runnable endNote = this::stop;
    private VolumeShaper fade;

    RecorderAudio(InputStream flute, InputStream guitar) throws IOException {
        DataInputStream notes = new DataInputStream(flute);
        DataInputStream strums = new DataInputStream(guitar);
        notes.readFully(new byte[44]);
        strums.readFully(new byte[44]);
        recorder = load(notes, 7 * NOTE_FRAMES);
        // 每个和弦独立播放到自身末尾，长按也不会串入下一段采样。
        for (int i = 0; i < chords.length; i++) chords[i] = load(strums, RATE * 28 / 10);
        track = recorder;
    }

    private static AudioTrack load(DataInputStream input, int frames) throws IOException {
        byte[] pcm = new byte[frames * 2];
        input.readFully(pcm);
        AudioTrack track = new AudioTrack.Builder()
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
            throw new IOException("乐器采样写入失败");
        }
        return track;
    }

    void press(int key, boolean guitar) {
        stop();
        if (guitar) {
            track = chords[key - 1];
            track.reloadStaticData();
            track.play();
            return;
        }
        track = recorder;
        int start = (key - 1) * NOTE_FRAMES;
        // 先播起音，之后只循环 0.40 到 1.56 秒之间的延音。
        track.setPlaybackHeadPosition(start);
        track.setLoopPoints(start + RATE * 400 / 1000, start + RATE * 1560 / 1000, -1);
        track.play();
    }

    void lift() {
        if (track != recorder || track.getPlayState() != AudioTrack.PLAYSTATE_PLAYING) return;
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
        recorder.release();
        for (AudioTrack chord : chords) chord.release();
    }
}
