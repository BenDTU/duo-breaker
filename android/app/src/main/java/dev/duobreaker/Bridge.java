package dev.duobreaker;

import android.content.Context;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;

import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Connects the two WebViews. Both sides pull once per frame: the game drains
 * the input queue, the touchpad reads the latest game state.
 */
final class Bridge {
    private static final int MAX_QUEUED = 512;

    private final ConcurrentLinkedQueue<String> input = new ConcurrentLinkedQueue<>();
    private final AtomicInteger queued = new AtomicInteger();
    private final Vibrator vibrator;
    private volatile String state = "";

    @SuppressWarnings("deprecation")
    Bridge(Context context) {
        vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    void push(String message) {
        input.add(message);
        if (queued.incrementAndGet() > MAX_QUEUED && input.poll() != null) {
            queued.decrementAndGet();
        }
    }

    @JavascriptInterface
    public String poll() {
        StringBuilder out = new StringBuilder("[");
        String message;
        while ((message = input.poll()) != null) {
            queued.decrementAndGet();
            if (out.length() > 1) out.append(',');
            out.append(message);
        }
        return out.append(']').toString();
    }

    @JavascriptInterface
    public void send(String message) {
        push(message);
    }

    @JavascriptInterface
    public void publish(String json) {
        state = json;
    }

    @JavascriptInterface
    public String state() {
        return state;
    }

    @JavascriptInterface
    public void vibrate(int milliseconds) {
        if (vibrator != null && vibrator.hasVibrator()) {
            int clamped = Math.max(1, Math.min(200, milliseconds));
            vibrator.vibrate(VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE));
        }
    }
}
