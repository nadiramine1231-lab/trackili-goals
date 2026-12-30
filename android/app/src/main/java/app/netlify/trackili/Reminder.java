package app.netlify.trackili;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Notifications dyal téléphone, bla Chrome w bla internet. app.js kay3ti les messages dyal 30 yom li jayin. */
public class Reminder extends BroadcastReceiver {
    private static final String CHANNEL = "goals2", KEY = "plan";
    private static final long LATE = 3 * 3600_000L;

    static NotificationManager manager(Context c) { return c.getSystemService(NotificationManager.class); }
    static boolean allowed(Context c) { return Build.VERSION.SDK_INT < 24 || manager(c).areNotificationsEnabled(); }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reminders", Context.MODE_PRIVATE); }

    static synchronized void plan(Context c, String json) {
        prefs(c).edit().putString(KEY, json).commit();
        run(c);
    }

    // Kaywerri li wsel wa9to (ila fat 3lih kter mn 3 swaye3 la), w kay3eyyen li men b3do
    private static synchronized void run(Context c) {
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis(), next = Long.MAX_VALUE;
        try {
            JSONArray all = new JSONArray(prefs(c).getString(KEY, "[]"));
            for (int i = 0; i < all.length(); i++) {
                JSONObject m = all.getJSONObject(i);
                long at = m.getLong("at");
                if (at > now) { keep.put(m); next = Math.min(next, at); }
                else if (at > now - LATE) show(c, m.getString("title"), m.getString("body"), m.optString("place"), m.optInt("id", 1));
            }
        } catch (JSONException e) { Log.e(MainActivity.TAG, "plan", e); }
        prefs(c).edit().putString(KEY, keep.toString()).commit();
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, Reminder.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager a = c.getSystemService(AlarmManager.class);
        a.cancel(p);
        if (next != Long.MAX_VALUE) {
            if (Build.VERSION.SDK_INT < 31 || a.canScheduleExactAlarms()) a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, p);
            else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, p);
        }
        Log.i(MainActivity.TAG, "PLAN " + keep.length());
    }

    private static Uri sound(Context c) { return Uri.parse("android.resource://" + c.getPackageName() + "/" + R.raw.goal); }
    // Titre bda b emoji ("💪 Gym"): l'emoji howa l'icon lkbir. Sinon l logo.
    private static Bitmap icon(Context c, String title) {
        String first = title.split(" ", 2)[0];
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        if (first.isEmpty() || first.codePointAt(0) < 0x2190 || !p.hasGlyph(first)) return BitmapFactory.decodeResource(c.getResources(), R.drawable.icon_full);
        Bitmap b = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888);
        p.setTextSize(150);
        p.setTextAlign(Paint.Align.CENTER);
        new Canvas(b).drawText(first, 96, 96 - (p.ascent() + p.descent()) / 2, p);
        return b;
    }

    static void show(Context c, String title, String body, String place, int id) {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            // L son dyal channel ma kaytbeddelch mn b3d: ila tbeddel l fichier, khass smiya jdida dyal channel
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Goals", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(sound(c), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            manager(c).createNotificationChannel(ch);
            manager(c).deleteNotificationChannel("goals");
            b = new Notification.Builder(c, CHANNEL);
        } else b = new Notification.Builder(c).setDefaults(Notification.DEFAULT_LIGHTS | Notification.DEFAULT_VIBRATE).setPriority(Notification.PRIORITY_HIGH).setSound(sound(c));
        Intent open = new Intent(c, MainActivity.class).putExtra("place", place).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        manager(c).notify(id, b.setSmallIcon(R.drawable.ic_notification).setColor(0xFF1F6BFF)
            .setLargeIcon(icon(c, title))
            .setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
    }

    // L'alarme, wla téléphone t3awd che3el, wla l'app t-updatat
    @Override public void onReceive(Context c, Intent i) { run(c); }
}
