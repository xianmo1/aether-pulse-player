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
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android / HarmonyOS Home-Screen Liquid Glass Music Widget (4x2 Resizable).
 * Zero-OOM hardened: skips all cover downloads & binder IPC when no widget is pinned,
 * downsamples artwork via inSampleSize (<150 KB RAM), and runs asynchronously off UI/JS threads.
 */
public class MusicWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_PREV = "com.aetherpulse.android.WIDGET_ACTION_PREV";
    public static final String ACTION_TOGGLE = "com.aetherpulse.android.WIDGET_ACTION_TOGGLE";
    public static final String ACTION_NEXT = "com.aetherpulse.android.WIDGET_ACTION_NEXT";

    private static final String PREFS_NAME = "aether_widget_state_v1";
    private static final int MAX_COVER_BYTES = 2 * 1024 * 1024;
    private static volatile String lastCoverUrl = "";
    private static volatile String desiredCoverUrl = "";
    private static final ExecutorService WIDGET_EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "AetherWidgetWorker");
        t.setDaemon(true);
        return t;
    });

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

    private static boolean hasActiveWidgets(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            if (mgr == null) return false;
            ComponentName cn = new ComponentName(context, MusicWidgetProvider.class);
            int[] ids = mgr.getAppWidgetIds(cn);
            return ids != null && ids.length > 0;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static Bitmap decodeSampledBitmap(byte[] data, int reqSize) {
        if (data == null || data.length == 0) return null;
        try {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, opts);
            int inSampleSize = 1;
            int w = opts.outWidth;
            int h = opts.outHeight;
            while ((w / (inSampleSize * 2)) >= reqSize && (h / (inSampleSize * 2)) >= reqSize) {
                inSampleSize *= 2;
            }
            opts.inJustDecodeBounds = false;
            opts.inSampleSize = Math.max(1, inSampleSize);
            opts.inPreferredConfig = Bitmap.Config.RGB_565;
            return BitmapFactory.decodeByteArray(data, 0, data.length, opts);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static Bitmap makeRoundedBitmap(Bitmap src, int sizePx, float radiusPx) {
        Bitmap scaled = null;
        try {
            scaled = Bitmap.createScaledBitmap(src, sizePx, sizePx, true);
            Bitmap out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(out);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            Rect rect = new Rect(0, 0, sizePx, sizePx);
            RectF rectF = new RectF(rect);
            canvas.drawRoundRect(rectF, radiusPx, radiusPx, paint);
            paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
            canvas.drawBitmap(scaled, rect, rect, paint);
            if (scaled != null && scaled != src) scaled.recycle();
            return out;
        } catch (Throwable ignored) {
            if (scaled != null && scaled != src) {
                try { scaled.recycle(); } catch (Throwable ignore2) {}
            }
            return null;
        }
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
        try {
            SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                .putString("title", title != null && !title.isEmpty() ? title : "Aether Pulse · 星云律动")
                .putString("artist", artist != null && !artist.isEmpty() ? artist : "Aether Pulse Studio")
                .putString("lyric", lyric != null ? lyric : "")
                .putString("badge", badge != null && !badge.isEmpty() ? badge : "无损")
                .putBoolean("playing", playing)
                .apply();
        } catch (Throwable ignored) {
            return;
        }

        // Fast-path: if user hasn't added a Home-Screen widget, skip ALL bitmap/network/Binder IPC!
        if (!hasActiveWidgets(appCtx)) {
            return;
        }

        final String targetCover = coverUrl != null ? coverUrl.trim() : "";
        desiredCoverUrl = targetCover;
        WIDGET_EXECUTOR.execute(() -> {
            if (!targetCover.startsWith("http")) {
                if (!lastCoverUrl.isEmpty()) {
                    lastCoverUrl = "";
                    try {
                        File oldCover = getCoverCacheFile(appCtx);
                        if (oldCover.exists()) oldCover.delete();
                    } catch (Throwable ignored) {}
                }
                updateAllWidgets(appCtx);
                return;
            }

            updateAllWidgets(appCtx);

            if (!targetCover.equals(lastCoverUrl) && targetCover.equals(desiredCoverUrl)) {
                final String requestUrl = targetCover.replace(" ", "%20");
                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(requestUrl).openConnection();
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(10000);
                    conn.setInstanceFollowRedirects(true);
                    conn.setRequestProperty(
                        "User-Agent",
                        "Mozilla/5.0 (Linux; Android 12; HUAWEI) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
                    );
                    if (requestUrl.contains("qq.com") || requestUrl.contains("gtimg")) {
                        conn.setRequestProperty("Referer", "https://y.qq.com/");
                    } else if (requestUrl.contains("kugou") || requestUrl.contains("kgimg")) {
                        conn.setRequestProperty("Referer", "https://www.kugou.com/");
                    } else if (requestUrl.contains("kuwo")) {
                        conn.setRequestProperty("Referer", "https://www.kuwo.cn/");
                    } else if (requestUrl.contains("126.net") || requestUrl.contains("163.com")) {
                        conn.setRequestProperty("Referer", "https://music.163.com/");
                    }
                    if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        try (InputStream is = conn.getInputStream()) {
                            byte[] buf = new byte[8192];
                            int n;
                            int total = 0;
                            while ((n = is.read(buf)) != -1) {
                                total += n;
                                if (total > MAX_COVER_BYTES) break;
                                baos.write(buf, 0, n);
                            }
                        }
                        if (!targetCover.equals(desiredCoverUrl)) return;
                        if (baos.size() > 64 && baos.size() <= MAX_COVER_BYTES) {
                            Bitmap bmp = decodeSampledBitmap(baos.toByteArray(), 168);
                            if (bmp != null) {
                                Bitmap rounded = makeRoundedBitmap(bmp, 144, 24f);
                                bmp.recycle();
                                if (rounded != null) {
                                    if (!targetCover.equals(desiredCoverUrl)) {
                                        rounded.recycle();
                                        return;
                                    }
                                    File outFile = getCoverCacheFile(appCtx);
                                    File tmpFile = new File(outFile.getParentFile(), outFile.getName() + ".tmp");
                                    try (FileOutputStream fos = new FileOutputStream(tmpFile)) {
                                        rounded.compress(Bitmap.CompressFormat.PNG, 90, fos);
                                        fos.flush();
                                    } finally {
                                        rounded.recycle();
                                    }
                                    if (tmpFile.exists()) {
                                        if (outFile.exists()) outFile.delete();
                                        if (tmpFile.renameTo(outFile)) {
                                            lastCoverUrl = targetCover;
                                            updateAllWidgets(appCtx);
                                        } else {
                                            tmpFile.delete();
                                        }
                                    }
                                }
                            }
                        }
                    }
                } catch (Throwable ignored) {
                    // keep previous cover on transient fetch failure and allow retry on next refresh
                } finally {
                    if (conn != null) conn.disconnect();
                }
            }
        });
    }

    public static void updateAllWidgets(Context context) {
        if (context == null) return;
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            if (mgr == null) return;
            ComponentName cn = new ComponentName(context, MusicWidgetProvider.class);
            int[] ids = mgr.getAppWidgetIds(cn);
            if (ids == null || ids.length == 0) return;
            for (int appWidgetId : ids) {
                updateWidget(context, mgr, appWidgetId);
            }
        } catch (Throwable ignored) {
            // prevent HarmonyOS launcher Binder exceptions from crashing app
        }
    }

    private static PendingIntent actionPendingIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, MusicWidgetProvider.class);
        intent.setAction(action);
        return PendingIntent.getBroadcast(context, requestCode, intent, pendingFlags());
    }

    private static void updateWidget(Context context, AppWidgetManager mgr, int appWidgetId) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String title = prefs.getString("title", "Aether Pulse · 星云律动");
            String artist = prefs.getString("artist", "点按播放星海无损音乐");
            String lyric = prefs.getString("lyric", "♪ 星芒粒子 × 3D 浮动歌词");
            String badge = prefs.getString("badge", "无损");
            boolean playing = prefs.getBoolean("playing", false);

            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_aether_player);
            views.setTextViewText(R.id.widget_title, title);
            views.setTextViewText(R.id.widget_artist, artist);
            views.setTextViewText(R.id.widget_lyric, lyric.isEmpty() ? "♪ " + title : "♪ " + lyric);
            views.setTextViewText(R.id.widget_badge, badge);
            views.setTextViewText(R.id.widget_btn_play, playing ? "⏸" : "▶");

            File coverFile = getCoverCacheFile(context);
            Bitmap bmp = null;
            if (coverFile.exists() && coverFile.length() > 100 && coverFile.length() < 512 * 1024) {
                try {
                    bmp = BitmapFactory.decodeFile(coverFile.getAbsolutePath());
                } catch (Throwable ignored) {
                    bmp = null;
                }
            }
            if (bmp != null) {
                views.setImageViewBitmap(R.id.widget_cover, bmp);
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
        } catch (Throwable ignored) {
            // guard against HarmonyOS TransactionTooLargeException / Launcher IPC errors
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null || appWidgetManager == null || appWidgetIds == null) return;
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            super.onReceive(context, intent);
        } catch (Throwable ignored) {}
        if (context == null || intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        String cmd = null;
        if (ACTION_PREV.equals(action)) cmd = "prev";
        else if (ACTION_TOGGLE.equals(action)) cmd = "toggle";
        else if (ACTION_NEXT.equals(action)) cmd = "next";

        if (cmd != null) {
            boolean handled = MainActivity.dispatchWidgetCommand(cmd);
            if (!handled) {
                Intent launch = new Intent(context, MainActivity.class);
                launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                launch.putExtra("aether_widget_cmd", cmd);
                try {
                    context.startActivity(launch);
                } catch (Throwable ignored) {
                    // ignore background launch restriction
                }
            }
        }
    }
}
