package app.netlify.trackili;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Iterator;
import org.json.JSONObject;

/**
 * Les fichiers dyal l'app. Lwel mn l'APK. Ila kan tbdil f l'site, kaytnezzel f lkhfa w kaykhdem f l'ouverture jaya.
 * Kola fichier kayt7e99e9 b SHA-256, w ila version jdida ma khdamtch kanrej3o l dyal l'APK.
 */
class Bundled {
    final String origin;
    private final Context app;
    private final SharedPreferences prefs;
    volatile boolean fresh; // version jdida wajda
    private final File dir; // null = dyal l'APK

    Bundled(Context c) {
        app = c.getApplicationContext();
        origin = "https://" + app.getString(R.string.host);
        prefs = app.getSharedPreferences("files", Context.MODE_PRIVATE);
        // APK jdid: les fichiers dyalo jdad kter
        if (prefs.getInt("apk", 0) != BuildConfig.VERSION_CODE) {
            wipe(root());
            prefs.edit().clear().putInt("apk", BuildConfig.VERSION_CODE).commit();
        }
        String id = prefs.getString("id", "");
        if (!id.isEmpty() && prefs.getInt("tries", 0) >= 2) { // ma 3eyytatch l ready() jouj merrat
            prefs.edit().putString("bad", id).remove("id").putInt("tries", 0).commit();
            id = "";
        }
        File d = new File(root(), id);
        dir = !id.isEmpty() && new File(d, "index.html").isFile() ? d : null;
        if (dir != null) prefs.edit().putInt("tries", prefs.getInt("tries", 0) + 1).commit();
    }
    private File root() { return new File(app.getFilesDir(), "www"); }
    void works() { prefs.edit().putInt("tries", 0).apply(); }
    boolean ours(Uri u) { return "https".equals(u.getScheme()) && app.getString(R.string.host).equals(u.getHost()); }

    InputStream open(String path) {
        if (path.contains("..")) return null;
        try { return dir != null ? new FileInputStream(new File(dir, path)) : app.getAssets().open("www" + path); }
        catch (IOException e) { return null; }
    }
    static String type(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        return "text/plain";
    }

    void update() {
        new Thread(() -> {
            try {
                JSONObject list = new JSONObject(new String(get("/bundle.json"), StandardCharsets.UTF_8));
                String id = list.getString("id");
                if (!id.matches("[0-9a-f]{16}") || id.equals(prefs.getString("bad", "")) || id.equals(current())) return;
                File next = new File(root(), id);
                JSONObject files = list.getJSONObject("files");
                for (Iterator<String> it = files.keys(); it.hasNext(); ) {
                    String path = it.next(), want = files.getString(path);
                    if (!path.matches("/[A-Za-z0-9._/-]+") || path.contains("..")) throw new IOException("path " + path);
                    InputStream mine = open(path);
                    byte[] data = mine == null ? null : read(mine);
                    if (data == null || !want.equals(sha(data))) data = path.equals("/index.html") ? list.getString("html").getBytes(StandardCharsets.UTF_8) : get(path);
                    if (!want.equals(sha(data))) throw new IOException("sha " + path);
                    File f = new File(next, path);
                    if (!f.getParentFile().isDirectory() && !f.getParentFile().mkdirs()) throw new IOException("mkdir");
                    try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
                }
                prefs.edit().putString("id", id).putInt("tries", 0).commit();
                File[] old = root().listFiles();
                if (old != null) for (File f : old) if (!f.equals(next) && !f.equals(dir)) wipe(f);
                fresh = true;
                Log.i(MainActivity.TAG, "UPDATE_READY " + id);
            } catch (Exception e) { Log.w(MainActivity.TAG, "update: " + e.getMessage()); }
        }).start();
    }
    private String current() throws Exception {
        InputStream in = dir != null ? null : open("/bundle.json");
        return dir != null ? dir.getName() : in == null ? "" : new JSONObject(new String(read(in), StandardCharsets.UTF_8)).getString("id");
    }
    private byte[] get(String path) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(origin + path).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(20000); c.setInstanceFollowRedirects(false); c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode() + " " + path);
            return read(c.getInputStream());
        } finally { c.disconnect(); }
    }
    private static byte[] read(InputStream in) throws IOException {
        try (InputStream i = in; ByteArrayOutputStream o = new ByteArrayOutputStream()) {
            byte[] b = new byte[16384];
            for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n);
            return o.toByteArray();
        }
    }
    private static String sha(byte[] data) throws Exception {
        StringBuilder s = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(data)) s.append(String.format("%02x", b));
        return s.toString();
    }
    private static void wipe(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) wipe(x);
        f.delete();
    }
}
