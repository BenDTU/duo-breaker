package dev.duobreaker;

import android.app.Activity;
import android.app.Presentation;
import android.os.Bundle;
import android.view.Display;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebView;

/** The touchpad, shown on the second display. */
final class BottomScreen extends Presentation {
    private final Activity activity;
    private final Bridge bridge;
    private WebView view;

    BottomScreen(Activity activity, Display display, Bridge bridge) {
        super(activity, display);
        this.activity = activity;
        this.bridge = bridge;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setCancelable(false);
        // Never take focus, so the controller keeps talking to the game while
        // a finger is on this screen. Touches are still delivered.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
        Screens.prepare(getWindow(), getDisplay());
        view = Screens.webView(getContext(), bridge, "bottom");
        setContentView(view);
        Screens.immersive(getWindow());
    }

    void close() {
        dismiss();
        if (view != null) {
            if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
            view.destroy();
            view = null;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        return activity.dispatchKeyEvent(event);
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent event) {
        return activity.dispatchGenericMotionEvent(event) || super.dispatchGenericMotionEvent(event);
    }
}
