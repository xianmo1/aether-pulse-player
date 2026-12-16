package com.aetherpulse.android;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Build;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Native Android / HarmonyOS Home-Screen Liquid Glass Music Widget (4x2 Resizable).
 * Displays live album artwork, title, artist, current synced lyric line, and prev/play/next controls.
 */
public class MusicWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_PREV = "com.aetherpulse.android.WIDGET_ACTION_PREV";
    public static final String ACTION_TOGGLE = "com.aetherpulse.android.WIDGET_ACTION_TOGGLE";
    public static final String ACTION_NEXT = "com.aetherpulse.android.WIDGET_ACTION_NEXT";

    private static final String PREFS_NAME = "aether_widget_state_v1";
    private static volatile String lastCoverUrl = "";

    private static int pendingFlags() {
        int base = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            base |= PendingIntent.FLAG_IMMUTABLE;
        }
        return base;
    }

    private static File getCoverCacheFile(Context context) {
        return new File(context.getCacheDir(), "widget_cover_rounded.png");
    }

    private static Bitmap makeRoundedBitmap(Bitmap src, int sizePx, float radiusPx) {
        Bitmap scaled = Bitmap.createScaledBitmap(src, sizePx, sizePx, true);
        Bitmap out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        Rect rect = new Rect(0, 0, sizePx, sizePx);
        RectF rectF = new RectF(rect);
        canvas.drawRoundRect(rectF, radiusPx, radiusPx, paint);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        canvas.drawBitmap(scaled, rect, rect, paint);
        if (scaled != src) scaled.recycle();
        return out;
    }

    public static void saveAndRefresh(
        Context context,
        String title,
        String artist,
        String lyric,
        String badge,
        boolean playing,
        String coverUrl
    ) {
        if (context == null) return;
        final Context appCtx = context.getApplicationContext();
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString("title", title != null && !title.isEmpty() ? title : "Aether Pulse · 星云律动")
            .putString("artist", artist != null && !artist.isEmpty() ? artist : "Aether Pulse Studio")
            .putString("lyric", lyric != null ? lyric : "")
            .putString("badge", badge != null && !badge.isEmpty() ? badge : "无损")
            .putBoolean("playing", playing)
            .apply();

        updateAllWidgets(appCtx);

        if (coverUrl != null && coverUrl.startsWith("http") && !coverUrl.equals(lastCoverUrl)) {
            lastCoverUrl = coverUrl;
            new Thread(() -> {
                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(coverUrl).openConnection();
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(10000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty(
                        "User-Agent",
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36"
                    );
                    if (coverUrl.contains("qq.com") || coverUrl.contains("gtimg")) {
                        conn.setRequestProperty("Referer", "https://y.qq.com/");
                    } else if (coverUrl.contains("kugou") || coverUrl.contains("kgimg")) {
                        conn.setRequestProperty("Referer", "https://www.kugou.com/");
                    } else if (coverUrl.contains("kuwo")) {
                        conn.setRequestProperty("Referer", "https://www.kuwo.cn/");
                    } else if (coverUrl.contains("126.net") || coverUrl.contains("163.com")) {
                        conn.setRequestProperty("Referer", "https://music.163.com/");
                    }
                    if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                        try (InputStream is = conn.getInputStream()) {
                            Bitmap bmp = BitmapFactory.decodeStream(is);
                            if (bmp != null) {
                                Bitmap rounded = makeRoundedBitmap(bmp, 168, 28f);
                                bmp.recycle();
                                File outFile = getCoverCacheFile(appCtx);
                                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                                    rounded.compress(Bitmap.CompressFormat.PNG, 92, fos);
                                }
                                rounded.recycle();
                                updateAllWidgets(appCtx);
                            }
                        }
                    }
                } catch (Exception ignored) {
                    // keep previous cover on transient fetch failure
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }, "AetherWidgetCover").start();
        }
    }

    public static void updateAllWidgets(Context context) {
        if (context == null) return;
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, MusicWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        if (ids == null || ids.length == 0) return;
        for (int appWidgetId : ids) {
            updateWidget(context, mgr, appWidgetId);
        }
    }

    private static PendingIntent actionPendingIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, MusicWidgetProvider.class);
        intent.setAction(action);
        return PendingIntent.getBroadcast(context, requestCode, intent, pendingFlags());
    }

    private static void updateWidget(Context context, AppWidgetManager mgr, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String title = prefs.getString("title", "Aether Pulse · 星云律动");
        String artist = prefs.getString("artist", "点按播放星海无损音乐");
        String lyric = prefs.getString("lyric", "♪ 89K 星芒粒子 × 3D 浮动歌词");
        String badge = prefs.getString("badge", "免VIP");
        boolean playing = prefs.getBoolean("playing", false);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_aether_player);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_artist, artist);
        views.setTextViewText(R.id.widget_lyric, lyric.isEmpty() ? "♪ " + title : "♪ " + lyric);
        views.setTextViewText(R.id.widget_badge, badge);
        views.setTextViewText(R.id.widget_btn_play, playing ? "⏸" : "▶");

        File coverFile = getCoverCacheFile(context);
        if (coverFile.exists() && coverFile.length() > 100) {
            Bitmap bmp = BitmapFactory.decodeFile(coverFile.getAbsolutePath());
            if (bmp != null) {
                views.setImageViewBitmap(R.id.widget_cover, bmp);
            } else {
                views.setImageViewResource(R.id.widget_cover, R.mipmap.ic_launcher);
            }
        } else {
            views.setImageViewResource(R.id.widget_cover, R.mipmap.ic_launcher);
        }

        // Open Aether Pulse when tapping cover or track text
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(context, 100, openIntent, pendingFlags());
        views.setOnClickPendingIntent(R.id.widget_root, openPi);
        views.setOnClickPendingIntent(R.id.widget_cover, openPi);

        // Bind direct playback commands
        views.setOnClickPendingIntent(R.id.widget_btn_prev, actionPendingIntent(context, ACTION_PREV, 101));
        views.setOnClickPendingIntent(R.id.widget_btn_play, actionPendingIntent(context, ACTION_TOGGLE, 102));
        views.setOnClickPendingIntent(R.id.widget_btn_next, actionPendingIntent(context, ACTION_NEXT, 103));

        mgr.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        String cmd = null;
        if (ACTION_PREV.equals(action)) cmd = "prev";
        else if (ACTION_TOGGLE.equals(action)) cmd = "toggle";
        else if (ACTION_NEXT.equals(action)) cmd = "next";

        if (cmd != null) {
            boolean handled = MainActivity.dispatchWidgetCommand(cmd);
            if (!handled) {
                // App process wasn't alive: launch MainActivity cleanly and pass pending command
                Intent launch = new Intent(context, MainActivity.class);
                launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                launch.putExtra("aether_widget_cmd", cmd);
                try {
                    context.startActivity(launch);
                } catch (Exception ignored) {
                    // ignore background launch restriction
                }
            }
        }
    }
}
