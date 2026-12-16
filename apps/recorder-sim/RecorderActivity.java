package top.yixiaojiu.recorder_sim;

import android.app.Activity;
import android.graphics.*;
import android.os.Bundle;
import android.view.*;
import java.io.*;
import java.util.ArrayDeque;
import java.util.Locale;

public final class RecorderActivity extends Activity {
    private PrintWriter trace;
    private RecorderAudio audio;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowManager.LayoutParams params = w.getAttributes();
        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        w.setAttributes(params);
        w.setDecorFitsSystemWindows(false);
        try (InputStream stream = getAssets().open("recorder.jpg");
             InputStream guitarScreen = getAssets().open("guitar.png");
             InputStream samples = getAssets().open("recorder.wav");
             InputStream chords = getAssets().open("guitar.wav")) {
            audio = new RecorderAudio(samples, chords);
            trace = new PrintWriter(openFileOutput("touch.tsv", MODE_PRIVATE), true);
            setContentView(new Keyboard(BitmapFactory.decodeStream(stream), BitmapFactory.decodeStream(guitarScreen)));
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
        w.getInsetsController().setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        w.getInsetsController().hide(WindowInsets.Type.systemBars());
    }

    @Override public void onPause() {
        audio.stop();
        super.onPause();
    }

    @Override public void onDestroy() {
        audio.close();
        trace.close();
        super.onDestroy();
    }

    final class Keyboard extends View {
        final Bitmap recorderScreen, guitarScreen;
        final String[] chords = {"C", "Dm", "Em", "F", "G", "Am", "G7"};
        boolean guitar;
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        final int[] xCenters = {682, 899, 1117, 1335, 1553, 1770, 1988};
        final ArrayDeque<String> history = new ArrayDeque<>();
        float scale, left, top, x, y;
        int count, misses, cancelled, held;
        int key = -1;
        boolean down;

        Keyboard(Bitmap recorderScreen, Bitmap guitarScreen) {
            super(RecorderActivity.this);
            this.recorderScreen = recorderScreen;
            this.guitarScreen = guitarScreen;
        }

        @Override protected void onSizeChanged(int w, int h, int prevW, int prevH) {
            scale = Math.min(w / 2670f, h / 1200f);
            left = (w - 2670 * scale) / 2;
            top = (h - 1200 * scale) / 2;
            trace.println("size\t" + w + "\t" + h);
        }

        @Override protected void onDraw(Canvas canvas) {
            canvas.drawColor(0xff281f34);
            canvas.translate(left, top);
            canvas.scale(scale, scale);
            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.WHITE);
            canvas.drawBitmap(guitar ? guitarScreen : recorderScreen, 0, 0, p);
            p.setColor(0xf2443454);
            canvas.drawRoundRect(60, 44, 520, 164, 60, 60, p);
            p.setColor(0xffffc593);
            float start = guitar ? 290 : 70;
            canvas.drawRoundRect(start, 54, start + 220, 154, 50, 50, p);
            p.setTextSize(44);
            p.setTextAlign(Paint.Align.CENTER);
            p.setColor(guitar ? Color.WHITE : 0xff443454);
            canvas.drawText("竖笛", 180, 119, p);
            p.setColor(guitar ? 0xff443454 : Color.WHITE);
            canvas.drawText("吉他", 400, 119, p);
            p.setTextAlign(Paint.Align.LEFT);
            p.setColor(0xf2443454);
            canvas.drawRoundRect(60, 188, 840, 368, 36, 36, p);
            p.setColor(0xff443454);
            canvas.drawRoundRect(2230, 1120, 2650, 1200, 30, 30, p);
            p.setTextSize(34);
            p.setColor(0xffffc593);
            canvas.drawText("模拟台  /  本机触控记录", 2274, 1173, p);
            canvas.drawText("按下 " + count + "    未命中 " + misses + "    取消 " + cancelled, 100, 249, p);
            p.setColor(Color.WHITE);
            p.setTextSize(40);
            canvas.drawText(count == 0 ? "等待按键" : String.join(" ", history) + "   " + (down ? "按下中" : held + " ms"), 100, 324, p);
            if (count == 0) return;
            p.setColor(key == 0 ? 0xfffc5e64 : 0xff34d2ad);
            if (key > 0) {
                p.setStrokeWidth(down ? 12 : 5);
                p.setStyle(Paint.Style.STROKE);
                canvas.drawCircle(xCenters[key-1], 958, 82, p);
            }
            p.setStyle(Paint.Style.FILL);
            canvas.drawCircle(x, y, down ? 16 : 9, p);
        }

        @Override public boolean onTouchEvent(MotionEvent e) {
            String kind;
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    float tx = (e.getX() - left) / scale;
                    float ty = (e.getY() - top) / scale;
                    if (tx >= 60 && tx <= 520 && ty >= 44 && ty <= 164) {
                        if (guitar != (tx >= 290)) {
                            audio.stop();
                            guitar = tx >= 290;
                            history.clear();
                            count = misses = cancelled = 0;
                            invalidate();
                        }
                        return true;
                    }
                    kind = "down";
                    down = true;
                    count++;
                    x = tx;
                    y = ty;
                    key = 0;
                    for (int i=0; i<7; i++) {
                        if (Math.hypot(x - xCenters[i], y - 958) <= 82) key = i + 1;
                    }
                    if (key == 0) misses++;
                    else audio.press(key, guitar);
                    if (history.size() == (guitar ? 7 : 12)) history.removeFirst();
                    history.addLast(key == 0 ? "×" : guitar ? chords[key - 1] : String.valueOf(key));
                    break;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (!down) return true;
                    down = false;
                    kind = e.getActionMasked() == MotionEvent.ACTION_UP ? "up" : "cancel";
                    if (kind.equals("cancel")) {
                        cancelled++;
                        audio.stop();
                    } else if (key > 0) {
                        audio.lift();
                    }
                    held = (int)(e.getEventTime() - e.getDownTime());
                    break;
                default:
                    return true;
            }
            long received = android.os.SystemClock.uptimeMillis();
            trace.println(String.format(Locale.ROOT, "%s\t%d\t%d\t%.2f\t%.2f\t%d\t%d\t%s",
                kind, count, key, e.getX(), e.getY(), e.getEventTime(), received, guitar ? "guitar" : "recorder"));
            invalidate();
            return true;
        }
    }
}
