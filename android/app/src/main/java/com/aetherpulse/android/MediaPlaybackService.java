package com.aetherpulse.android;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android / HarmonyOS Foreground Media Playback Service:
 * - Keeps WebView audio alive reliably under screen lock & HarmonyOS PowerGenie
 * - Publishes native Lock-Screen / Notification-Shade / Bluetooth / CarPlay / Wearable controls via MediaSessionCompat
 * - Handles AudioFocus (pauses on phone/WeChat calls, ducks on navigation prompts) and headphone unplug (BECOMING_NOISY)
 */
public class MediaPlaybackService extends Service {
    public static final String ACTION_SYNC = "com.aetherpulse.android.MEDIA_SYNC";
    public static final String ACTION_PREV = "com.aetherpulse.android.MEDIA_PREV";
    public static final String ACTION_TOGGLE = "com.aetherpulse.android.MEDIA_TOGGLE";
    public static final String ACTION_NEXT = "com.aetherpulse.android.MEDIA_NEXT";
    public static final String ACTION_STOP = "com.aetherpulse.android.MEDIA_STOP";

    private static final String CHANNEL_ID = "aether_media_playback_v1";
    private static final int NOTIFICATION_ID = 4091;
    private static final int MAX_ART_BYTES = 2 * 1024 * 1024;
    private static final long WAKELOCK_MS = 2L * 60L * 60L * 1000L;

    private MediaSessionCompat mediaSession;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private PowerManager.WakeLock wakeLock;
    private boolean noisyRegistered = false;
    private boolean foregroundStarted = false;
    private boolean hasAudioFocus = false;
    private boolean pausedByTransientLoss = false;

    private String curTitle = "Aether Pulse";
    private String curArtist = "Aether Pulse Studio";
    private String curAlbum = "Aether Pulse";
    private String curCoverUrl = "";
    private long curDurationMs = 0L;
    private long curPositionMs = 0L;
    private float curSpeed = 1.0f;
    private boolean curPlaying = false;
    private volatile Bitmap cachedArt = null;
    private volatile String cachedArtUrl = "";
    private volatile String desiredArtUrl = "";

    private final ExecutorService artExecutor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "AetherMediaArt");
        t.setDaemon(true);
        return t;
    });

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent != null ? intent.getAction() : null)) {
                if (curPlaying) {
                    MainActivity.dispatchWidgetCommand("pause");
                }
            }
        }
    };

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        switch (focusChange) {
            case AudioManager.AUDIOFOCUS_LOSS:
                hasAudioFocus = false;
                pausedByTransientLoss = false;
                if (curPlaying) {
                    MainActivity.dispatchWidgetCommand("pause");
                }
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                if (curPlaying) {
                    pausedByTransientLoss = true;
                    MainActivity.dispatchWidgetCommand("pause");
                }
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                MainActivity.dispatchAudioDuck(true);
                break;
            case AudioManager.AUDIOFOCUS_GAIN:
                hasAudioFocus = true;
                MainActivity.dispatchAudioDuck(false);
                if (pausedByTransientLoss) {
                    pausedByTransientLoss = false;
                    MainActivity.dispatchWidgetCommand("play");
                }
                break;
            default:
                break;
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);

        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AetherPulse::MediaKeepAlive");
                wakeLock.setReferenceCounted(false);
            }
        } catch (Throwable ignored) {}

        mediaSession = new MediaSessionCompat(this, "AetherPulseMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                MainActivity.dispatchWidgetCommand("play");
            }

            @Override
            public void onPause() {
                MainActivity.dispatchWidgetCommand("pause");
            }

            @Override
            public void onSkipToNext() {
                MainActivity.dispatchWidgetCommand("next");
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.dispatchWidgetCommand("prev");
            }

            @Override
            public void onSeekTo(long pos) {
                MainActivity.dispatchSeekCommand(Math.max(0L, pos) / 1000.0);
            }

            @Override
            public void onStop() {
                MainActivity.dispatchWidgetCommand("pause");
                stopSelfSafe();
            }
        });
        mediaSession.setActive(true);

        try {
            IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(noisyReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(noisyReceiver, filter);
            }
            noisyRegistered = true;
        } catch (Throwable ignored) {}
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "Aether Pulse 音乐播放",
                    NotificationManager.IMPORTANCE_LOW
                );
                ch.setDescription("在锁屏、通知栏与蓝牙设备显示播放控制并保持后台流畅播放");
                ch.setShowBadge(false);
                ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                NotificationManager nm = getSystemService(NotificationManager.class);
                if (nm != null) nm.createNotificationChannel(ch);
            } catch (Throwable ignored) {}
        }
    }

    private void requestAudioFocusIfNeeded() {
        if (audioManager == null || hasAudioFocus) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (focusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build();
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(attrs)
                        .setWillPauseWhenDucked(false)
                        .setOnAudioFocusChangeListener(focusListener)
                        .build();
                }
                int res = audioManager.requestAudioFocus(focusRequest);
                hasAudioFocus = (res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
            }
        } catch (Throwable ignored) {}
    }

    private void abandonAudioFocusSafe() {
        if (audioManager == null || !hasAudioFocus) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            }
        } catch (Throwable ignored) {}
        hasAudioFocus = false;
    }

    private void updateWakeLock(boolean playing) {
        if (wakeLock == null) return;
        try {
            if (playing) {
                wakeLock.acquire(WAKELOCK_MS);
            } else if (wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Throwable ignored) {}
    }

    private PendingIntent serviceActionPi(String action, int reqCode) {
        Intent i = new Intent(this, MediaPlaybackService.class);
        i.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, reqCode, i, flags);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentPi = PendingIntent.getActivity(this, 200, openIntent, openFlags);

        int playIcon = curPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play;
        String playLabel = curPlaying ? "暂停" : "播放";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(curTitle)
            .setContentText(curArtist)
            .setSubText(curAlbum)
            .setContentIntent(contentPi)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOnlyAlertOnce(true)
            .setOngoing(curPlaying)
            .setShowWhen(false)
            .addAction(android.R.drawable.ic_media_previous, "上一首", serviceActionPi(ACTION_PREV, 201))
            .addAction(playIcon, playLabel, serviceActionPi(ACTION_TOGGLE, 202))
            .addAction(android.R.drawable.ic_media_next, "下一首", serviceActionPi(ACTION_NEXT, 203))
            .setStyle(
                new MediaStyle()
                    .setMediaSession(mediaSession.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2)
            );

        Bitmap art = cachedArt;
        if (art != null && !art.isRecycled()) {
            builder.setLargeIcon(art);
        }
        return builder.build();
    }

    private void publishSessionAndNotification() {
        try {
            MediaMetadataCompat.Builder mb = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, curTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, curArtist)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, curAlbum);
            if (curDurationMs > 0) {
                mb.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, curDurationMs);
            }
            Bitmap art = cachedArt;
            if (art != null && !art.isRecycled()) {
                mb.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art);
            }
            mediaSession.setMetadata(mb.build());

            long actions = PlaybackStateCompat.ACTION_PLAY
                | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
                | PlaybackStateCompat.ACTION_SEEK_TO
                | PlaybackStateCompat.ACTION_STOP;
            int pbState = curPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
            PlaybackStateCompat state = new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(pbState, Math.max(0L, curPositionMs), curPlaying ? Math.max(0.5f, curSpeed) : 0f)
                .build();
            mediaSession.setPlaybackState(state);

            Notification notification = buildNotification();
            if (!foregroundStarted) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                } else {
                    startForeground(NOTIFICATION_ID, notification);
                }
                foregroundStarted = true;
            } else {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(NOTIFICATION_ID, notification);
            }
        } catch (Throwable ignored) {
            // Guard against OEM foreground restrictions on background launches
        }
    }

    private void fetchCoverAsync(String rawUrl) {
        final String trimmed = rawUrl != null ? rawUrl.trim() : "";
        if (!trimmed.startsWith("http")) {
            desiredArtUrl = "";
            if (cachedArt != null || !cachedArtUrl.isEmpty()) {
                cachedArt = null;
                cachedArtUrl = "";
                publishSessionAndNotification();
            }
            return;
        }
        if (trimmed.equals(cachedArtUrl) && cachedArt != null && !cachedArt.isRecycled()) return;
        desiredArtUrl = trimmed;
        final String requestUrl = trimmed.replace(" ", "%20");
        artExecutor.execute(() -> {
            if (!trimmed.equals(desiredArtUrl)) return;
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
                            if (total > MAX_ART_BYTES) break;
                            baos.write(buf, 0, n);
                        }
                    }
                    if (!trimmed.equals(desiredArtUrl)) return;
                    byte[] data = baos.toByteArray();
                    if (data.length > 64 && data.length <= MAX_ART_BYTES) {
                        BitmapFactory.Options opts = new BitmapFactory.Options();
                        opts.inJustDecodeBounds = true;
                        BitmapFactory.decodeByteArray(data, 0, data.length, opts);
                        int sample = 1;
                        while ((opts.outWidth / (sample * 2)) >= 256 && (opts.outHeight / (sample * 2)) >= 256) {
                            sample *= 2;
                        }
                        opts.inJustDecodeBounds = false;
                        opts.inSampleSize = Math.max(1, sample);
                        opts.inPreferredConfig = Bitmap.Config.RGB_565;
                        Bitmap bmp = BitmapFactory.decodeByteArray(data, 0, data.length, opts);
                        if (bmp != null) {
                            if (!trimmed.equals(desiredArtUrl)) {
                                bmp.recycle();
                                return;
                            }
                            cachedArt = bmp;
                            cachedArtUrl = trimmed;
                            publishSessionAndNotification();
                        }
                    }
                }
            } catch (Throwable ignored) {
                // Allow retry on next sync instead of locking cachedArtUrl on failure
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void stopSelfSafe() {
        updateWakeLock(false);
        abandonAudioFocusSafe();
        try {
            if (foregroundStarted) {
                stopForeground(true);
                foregroundStarted = false;
            }
        } catch (Throwable ignored) {}
        stopSelf();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        String action = intent.getAction();
        if (ACTION_PREV.equals(action)) {
            MainActivity.dispatchWidgetCommand("prev");
            return START_NOT_STICKY;
        }
        if (ACTION_TOGGLE.equals(action)) {
            MainActivity.dispatchWidgetCommand("toggle");
            return START_NOT_STICKY;
        }
        if (ACTION_NEXT.equals(action)) {
            MainActivity.dispatchWidgetCommand("next");
            return START_NOT_STICKY;
        }
        if (ACTION_STOP.equals(action)) {
            stopSelfSafe();
            return START_NOT_STICKY;
        }

        // ACTION_SYNC: update active playback state, metadata & background keep-alive
        String t = intent.getStringExtra("title");
        String a = intent.getStringExtra("artist");
        String al = intent.getStringExtra("album");
        String c = intent.getStringExtra("cover");
        if (t != null && !t.isEmpty()) curTitle = t;
        if (a != null && !a.isEmpty()) curArtist = a;
        if (al != null && !al.isEmpty()) curAlbum = al;
        if (c != null) curCoverUrl = c;
        curDurationMs = Math.max(0L, intent.getLongExtra("durationMs", curDurationMs));
        curPositionMs = Math.max(0L, intent.getLongExtra("positionMs", curPositionMs));
        curSpeed = Math.max(0.5f, Math.min(2.5f, intent.getFloatExtra("speed", 1.0f)));
        curPlaying = intent.getBooleanExtra("playing", false);

        if (curPlaying) {
            requestAudioFocusIfNeeded();
        }
        updateWakeLock(curPlaying);
        publishSessionAndNotification();
        fetchCoverAsync(curCoverUrl);
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        updateWakeLock(false);
        abandonAudioFocusSafe();
        if (noisyRegistered) {
            try { unregisterReceiver(noisyReceiver); } catch (Throwable ignored) {}
            noisyRegistered = false;
        }
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Throwable ignored) {}
        }
        artExecutor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    public static void sync(
        Context context,
        String title,
        String artist,
        String album,
        String cover,
        long durationMs,
        long positionMs,
        float speed,
        boolean playing
    ) {
        if (context == null) return;
        try {
            Intent intent = new Intent(context.getApplicationContext(), MediaPlaybackService.class);
            intent.setAction(ACTION_SYNC);
            intent.putExtra("title", title != null ? title : "Aether Pulse");
            intent.putExtra("artist", artist != null ? artist : "Aether Pulse Studio");
            intent.putExtra("album", album != null ? album : "Aether Pulse");
            intent.putExtra("cover", cover != null ? cover : "");
            intent.putExtra("durationMs", durationMs);
            intent.putExtra("positionMs", positionMs);
            intent.putExtra("speed", speed);
            intent.putExtra("playing", playing);
            if (playing && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context.getApplicationContext(), intent);
            } else {
                context.getApplicationContext().startService(intent);
            }
        } catch (Throwable ignored) {
            // Gracefully ignore background start restrictions when OS limits service start
        }
    }
}
