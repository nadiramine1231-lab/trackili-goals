package app.netlify.trackili;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONObject;

/** L'app kamla: les pages dakhel l'APK (assets/www), w ghir /api/ li kaymchi l internet. */
public class MainActivity extends Activity {
    static final String TAG = "Trackili";
    private static final int ASK = 1, OPEN = 2, SAVE = 3;
    private WebView web;
    private Bundled files;
    private ValueCallback<Uri[]> picking;
    private String saving;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        files = new Bundled(this);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.night));
        root.addView(web);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            // Bla hadchi, l clavier w les barres dyal téléphone kayghettiw l'app
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, in) -> {
                Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "TrackiliApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(files.origin + "/" + place(getIntent()));
        files.update();
    }

    private static String place(Intent i) {
        String p = i.getStringExtra("place");
        return p != null && p.matches("#[a-z]+(/[A-Za-z0-9-]+)?") ? p : "";
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (!place(i).isEmpty()) web.evaluateJavascript("location.hash=" + JSONObject.quote(place(i)), null);
    }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    // Mlli nrej3o l l'app w kayna version jdida, kanbdaw biha nichan (machi ila kan l'user kaykhtar fichier)
    @Override protected void onStart() { super.onStart(); if (files.fresh && picking == null && saving == null) recreate(); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.appBack&&appBack())", done -> {
            if ("true".equals(done)) return;
            if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
        });
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code == ASK) answer(Reminder.allowed(this));
    }
    private void answer(boolean ok) { web.evaluateJavascript("window.onAppPermission&&onAppPermission(" + ok + ")", null); }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code == OPEN && picking != null) {
            picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            picking = null;
        }
        if (code == SAVE && saving != null) {
            if (result == RESULT_OK && data != null && data.getData() != null) {
                try (OutputStream o = getContentResolver().openOutputStream(data.getData())) { o.write(saving.getBytes(StandardCharsets.UTF_8)); }
                catch (Exception e) { Log.e(TAG, "save", e); }
            }
            saving = null;
        }
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            if (!files.ours(u) || path.startsWith("/api/")) return null;
            InputStream in = files.open(path);
            if (in == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), null);
            return new WebResourceResponse(Bundled.type(path), "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), in);
        }
        // Ghir les pages dyal l'app kayt7ellou hna, lba9i f navigateur
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (files.ours(r.getUrl())) return false;
            if ("https".equals(r.getUrl().getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException e) { Log.w(TAG, "no browser"); }
            }
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
            if (picking != null) picking.onReceiveValue(null);
            picking = done;
            try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN); }
            catch (ActivityNotFoundException e) { picking = null; return false; }
            return true;
        }
        @Override public boolean onConsoleMessage(ConsoleMessage m) {
            if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.e(TAG, "JS " + m.message() + " " + m.sourceId() + ":" + m.lineNumber());
            return true;
        }
    }

    /** Li kat3eyyet lih app.js */
    private class Bridge {
        @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public void ready() { files.works(); Log.i(TAG, "APP_READY " + BuildConfig.VERSION_NAME); }
        @JavascriptInterface public boolean allowed() { return Reminder.allowed(MainActivity.this); }
        @JavascriptInterface public void ask() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, ASK);
                else answer(Reminder.allowed(MainActivity.this));
            });
        }
        @JavascriptInterface public void plan(String json) { Reminder.plan(MainActivity.this, json); }
        @JavascriptInterface public void show(String title, String body) { Reminder.show(MainActivity.this, title, body, "", 7); }
        @JavascriptInterface public void save(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE); }
                catch (ActivityNotFoundException e) { saving = null; }
            });
        }
    }
}
