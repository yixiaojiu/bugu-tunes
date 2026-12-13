package top.yixiaojiu.recorder_sim;

import android.app.Activity;
import android.graphics.*;
import android.os.Bundle;
import android.view.*;
import java.io.*;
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
             InputStream samples = getAssets().open("recorder.wav")) {
            audio = new RecorderAudio(samples);
            trace = new PrintWriter(openFileOutput("touch.tsv", MODE_PRIVATE), true);
            setContentView(new Keyboard(BitmapFactory.decodeStream(stream)));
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
        final Bitmap screen;
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        final int[] xCenters = {682, 899, 1117, 1335, 1553, 1770, 1988};
        final StringBuilder history = new StringBuilder();
        float scale, left, top, x, y;
        int count, misses, cancelled, held;
        int key = -1;
        boolean down;

        Keyboard(Bitmap bitmap) {
            super(RecorderActivity.this);
            screen = bitmap;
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
            canvas.drawBitmap(screen, 0, 0, p);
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
            canvas.drawText(count == 0 ? "等待按键" : history.toString() + "   " + (down ? "按下中" : held + " ms"), 100, 324, p);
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
                    kind = "down";
                    down = true;
                    count++;
                    x = (e.getX() - left) / scale;
                    y = (e.getY() - top) / scale;
                    key = 0;
                    for (int i=0; i<7; i++) {
                        if (Math.hypot(x - xCenters[i], y - 958) <= 82) key = i + 1;
                    }
                    if (key == 0) misses++;
                    else audio.press(key);
                    if (history.length() >= 23) history.delete(0, 2);
                    if (history.length() > 0) history.append(' ');
                    history.append(key == 0 ? "×" : String.valueOf(key));
                    break;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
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
            trace.println(String.format(Locale.ROOT, "%s\t%d\t%d\t%.2f\t%.2f\t%d\t%d",
                kind, count, key, e.getX(), e.getY(), e.getEventTime(), received));
            invalidate();
            return true;
        }
    }
}
