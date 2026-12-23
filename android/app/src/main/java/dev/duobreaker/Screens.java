package dev.duobreaker;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Window and WebView setup shared by both screens. */
final class Screens {
    // A private origin served from the APK's assets; nothing touches the network.
    private static final String HOST = "appassets.duobreaker.local";

    private Screens() {
    }

    static void prepare(Window window, Display display) {
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (display == null) return;
        // Ask for the panel's fastest refresh rate (120 Hz on the Duo).
        float fastest = 0;
        for (Display.Mode mode : display.getSupportedModes()) {
            fastest = Math.max(fastest, mode.getRefreshRate());
        }
        WindowManager.LayoutParams params = window.getAttributes();
        params.preferredRefreshRate = fastest;
        window.setAttributes(params);
    }

    @SuppressWarnings("deprecation")
    static void immersive(Window window) {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    static WebView webView(Context context, Bridge bridge, String role) {
        WebView view = new WebView(context);
        view.setBackgroundColor(Color.BLACK);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        view.setLongClickable(false);
        view.setOnLongClickListener(v -> true);
        view.setHapticFeedbackEnabled(false);

        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setUseWideViewPort(true);
        settings.setTextZoom(100);

        view.addJavascriptInterface(bridge, "NativeBridge");
        view.setWebViewClient(new AssetClient(context));
        view.loadUrl("https://" + HOST + "/index.html?role=" + role);
        return view;
    }

    private static final class AssetClient extends WebViewClient {
        private final Context context;

        AssetClient(Context context) {
            this.context = context;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true; // The game is a single page; never navigate away.
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (!HOST.equals(request.getUrl().getHost())) return notFound();
            String path = request.getUrl().getPath();
            if (path == null || path.length() < 2) return notFound();
            path = path.substring(1);
            try {
                return new WebResourceResponse(mime(path), "utf-8", context.getAssets().open(path));
            } catch (IOException e) {
                return notFound();
            }
        }

        private static WebResourceResponse notFound() {
            Map<String, String> headers = new HashMap<>();
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, null);
        }

        private static String mime(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".js")) return "text/javascript";
            if (path.endsWith(".woff2")) return "font/woff2";
            return "text/plain";
        }
    }
}
