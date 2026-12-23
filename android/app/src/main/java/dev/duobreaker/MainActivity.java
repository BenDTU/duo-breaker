package dev.duobreaker;

import android.app.Activity;
import android.app.ActivityOptions;
import android.content.Intent;
import android.hardware.display.DisplayManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.webkit.WebView;

/**
 * Runs the game on the main (top) screen and, when the device has a second
 * screen, shows the touchpad there.
 */
public class MainActivity extends Activity implements DisplayManager.DisplayListener {
    private static final String RELOCATED = "relocated";

    private Bridge bridge;
    private Gamepad gamepad;
    private WebView game;
    private BottomScreen bottom;
    private DisplayManager displays;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (moveToMainDisplay()) return;

        bridge = new Bridge(this);
        gamepad = new Gamepad(bridge);
        displays = (DisplayManager) getSystemService(DISPLAY_SERVICE);

        Screens.prepare(getWindow(), currentDisplay());
        game = Screens.webView(this, bridge, secondDisplay() != null ? "top" : "single");
        setContentView(game);
        game.requestFocus();
    }

    /** Launched from the bottom screen's launcher: restart on the top one. */
    private boolean moveToMainDisplay() {
        Display display = currentDisplay();
        if (display == null || display.getDisplayId() == Display.DEFAULT_DISPLAY
                || getIntent().getBooleanExtra(RELOCATED, false)) {
            return false;
        }
        Intent intent = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK)
                .putExtra(RELOCATED, true);
        ActivityOptions options = ActivityOptions.makeBasic().setLaunchDisplayId(Display.DEFAULT_DISPLAY);
        try {
            startActivity(intent, options.toBundle());
        } catch (SecurityException e) {
            return false;
        }
        finish();
        return true;
    }

    @SuppressWarnings("deprecation")
    private Display currentDisplay() {
        return Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay();
    }

    private Display secondDisplay() {
        Display mine = currentDisplay();
        for (Display display : displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)) {
            if (mine == null || display.getDisplayId() != mine.getDisplayId()) return display;
        }
        return null;
    }

    private void syncBottomScreen() {
        Display display = secondDisplay();
        if (bottom != null && (display == null || bottom.getDisplay().getDisplayId() != display.getDisplayId())) {
            bottom.close();
            bottom = null;
        }
        if (bottom == null && display != null) {
            BottomScreen screen = new BottomScreen(this, display, bridge);
            try {
                screen.show();
                bottom = screen;
            } catch (RuntimeException e) {
                // Another app holds that screen; fall back to the stacked layout.
                screen.close();
            }
        }
        bridge.push("{\"t\":\"layout\",\"role\":\"" + (bottom != null ? "top" : "single") + "\"}");
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (game == null) return;
        displays.registerDisplayListener(this, null);
        syncBottomScreen();
    }

    @Override
    protected void onStop() {
        if (game != null) {
            displays.unregisterDisplayListener(this);
            if (bottom != null) {
                bottom.close();
                bottom = null;
            }
        }
        super.onStop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (game == null) return;
        game.onResume();
        game.evaluateJavascript("window.duo && window.duo.resume()", null);
    }

    @Override
    protected void onPause() {
        if (game != null) {
            // Pause the game and silence audio before the WebView goes to sleep.
            game.evaluateJavascript("window.duo && window.duo.suspend()", null);
            game.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (game != null) game.destroy();
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && game != null) Screens.immersive(getWindow());
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        return (gamepad != null && gamepad.onKey(event)) || super.dispatchKeyEvent(event);
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent event) {
        return (gamepad != null && gamepad.onMotion(event)) || super.dispatchGenericMotionEvent(event);
    }

    @Override
    public void onDisplayAdded(int displayId) {
        syncBottomScreen();
    }

    @Override
    public void onDisplayRemoved(int displayId) {
        syncBottomScreen();
    }

    @Override
    public void onDisplayChanged(int displayId) {
        // Fires for brightness and refresh-rate changes too; nothing to do.
    }
}
