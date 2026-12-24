package app.hexfront.game;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.IOException;

/**
 * HexFront for Android. The whole game lies inside the app (assets/www), and one web view shows it.
 * There is no code here that knows anything about the game itself.
 */
public final class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowManager.LayoutParams p = window.getAttributes();
        p.preferredRefreshRate = 60f;                        // even steps and a cool phone, also on a 90 or 120 Hz screen
        if (Build.VERSION.SDK_INT >= 28) {
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        window.setAttributes(p);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        try {
            web = new WebView(this);
        } catch (RuntimeException e) {                       // the phone's web view is switched off or being updated
            TextView t = new TextView(this);
            t.setText("HexFront needs Android System WebView. Turn it on or update it in the Play Store, then start the game again.");
            t.setTextColor(Color.WHITE);
            t.setGravity(Gravity.CENTER);
            setContentView(t);
            return;
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                        // the settings live here
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setTextZoom(100);                                  // big system text would break the layout
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setUserAgentString(s.getUserAgentString() + " HexFrontApp/" + version());
        web.setBackgroundColor(0xFF0E1526);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(new View.OnLongClickListener() {
            @Override
            public boolean onLongClick(View v) {
                return true;                                 // no text selection
            }
        });
        web.setWebViewClient(new Inside());
        setContentView(web);
        fill();
        if (Build.VERSION.SDK_INT >= 33) {
            Back.listen(this);
        }
        web.loadUrl("https://" + Files.HOST + "/");
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "0";
        }
    }

    /** Every request of the page is answered from the app itself. */
    private final class Inside extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme();
            if (!"https".equals(scheme) && !"http".equals(scheme)) {
                return null;                                 // blob: and data: stay inside the page
            }
            String file = Files.HOST.equals(u.getHost()) ? Files.name(u.getPath()) : null;
            if (file != null) {
                try {
                    return Files.found(file, getAssets().open("www/" + file));
                } catch (IOException e) {
                    // not one of ours
                }
            }
            return Files.missing();
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !Files.HOST.equals(request.getUrl().getHost());
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            setContentView(new View(MainActivity.this));     // short of memory: start again
            web.destroy();
            web = null;
            recreate();
            return true;
        }
    }

    /** The whole screen, without the phone's bars. They come back for a moment with a swipe from the edge. */
    @SuppressWarnings("deprecation")
    private void fill() {
        View d = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = d.getWindowInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            fill();
        }
    }

    /** One step back inside the game: close a sheet, pause the match. From the menu the app goes to the background. */
    private void back() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("!!(window.hexBack && hexBack())", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) {
                    moveTaskToBack(true);
                }
            }
        });
    }

    @Override
    @SuppressWarnings({"deprecation", "MissingSuperCall"})
    public void onBackPressed() {
        back();
    }

    /** Android 13 and later ask for the back gesture this way. */
    private static final class Back implements OnBackInvokedCallback {
        private final MainActivity owner;

        private Back(MainActivity owner) {
            this.owner = owner;
        }

        static void listen(MainActivity owner) {
            owner.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, new Back(owner));
        }

        @Override
        public void onBackInvoked() {
            owner.back();
        }
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.onPause();                                   // the page sees that it is hidden: match and sound stop
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
