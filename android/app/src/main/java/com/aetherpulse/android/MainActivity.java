package com.aetherpulse.android;

import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String PREFS_RUNTIME = "aether_runtime_guard_v1";
    private static final String CHROME_MOBILE_UA =
        "Mozilla/5.0 (Linux; Android 12; HUAWEI) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

    private static volatile WeakReference<MainActivity> activeInstance = new WeakReference<>(null);
    private static volatile long lastRenderRecoverMs = 0L;

    private LocalMediaProxy mediaProxy;
    private volatile boolean landscapeImmersiveActive = false;
    private volatile Insets lastSystemInsets = null;
    private final AtomicBoolean notifPermissionRequested = new AtomicBoolean(false);

    public static void dispatchSeekCommand(double seconds) {
        MainActivity act = activeInstance.get();
        if (act == null || act.isFinishing() || act.isDestroyed()) return;
        final double safeSec = Math.max(0.0, seconds);
        act.runOnUiThread(() -> {
            try {
                WebView wv = act.getBridge() != null ? act.getBridge().getWebView() : null;
                if (wv != null) {
                    wv.evaluateJavascript("window.__aetherSeekTo && window.__aetherSeekTo(" + safeSec + ");", null);
                }
            } catch (Throwable ignored) {}
        });
    }

    public static void dispatchAudioDuck(boolean ducked) {
        MainActivity act = activeInstance.get();
        if (act == null || act.isFinishing() || act.isDestroyed()) return;
        act.runOnUiThread(() -> {
            try {
                WebView wv = act.getBridge() != null ? act.getBridge().getWebView() : null;
                if (wv != null) {
                    wv.evaluateJavascript("window.__aetherAudioDuck && window.__aetherAudioDuck(" + ducked + ");", null);
                }
            } catch (Throwable ignored) {}
        });
    }

    private void ensureNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (!notifPermissionRequested.compareAndSet(false, true)) return;
        try {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> {
                    try {
                        ActivityCompat.requestPermissions(
                            this,
                            new String[] { Manifest.permission.POST_NOTIFICATIONS },
                            9031
                        );
                    } catch (Throwable ignored) {}
                });
            }
        } catch (Throwable ignored) {}
    }

    private static boolean detectHarmonyOS() {
        try {
            Class<?> buildEx = Class.forName("com.huawei.system.BuildEx");
            Object brand = buildEx.getMethod("getOsBrand").invoke(null);
            if (brand != null && "harmony".equalsIgnoreCase(String.valueOf(brand))) {
                return true;
            }
        } catch (Throwable ignored) {}
        String mfr = Build.MANUFACTURER != null ? Build.MANUFACTURER.toUpperCase(Locale.ROOT) : "";
        String brd = Build.BRAND != null ? Build.BRAND.toUpperCase(Locale.ROOT) : "";
        return mfr.contains("HUAWEI") || mfr.contains("HONOR") || brd.contains("HUAWEI") || brd.contains("HONOR");
    }

    public static boolean dispatchWidgetCommand(String cmd) {
        MainActivity act = activeInstance.get();
        if (act == null || act.isFinishing() || act.isDestroyed()) return false;
        act.runOnUiThread(() -> {
            try {
                WebView wv = act.getBridge() != null ? act.getBridge().getWebView() : null;
                if (wv != null) {
                    String safe = cmd.replaceAll("[^a-zA-Z0-9_-]", "");
                    wv.evaluateJavascript(
                        "window.__aetherWidgetCommand && window.__aetherWidgetCommand('" + safe + "');",
                        null
                    );
                }
            } catch (Throwable ignored) {}
        });
        return true;
    }

    private void openUrlInSystemBrowser(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return;
        final String clean = rawUrl.trim();
        if (!clean.startsWith("http://") && !clean.startsWith("https://")) return;
        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(clean));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Throwable ignored) {}
        });
    }

    private void applyDarkEdgeToEdgeChrome(boolean hideSystemBars) {
        try {
            if (getWindow() == null) return;
            WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                if (lp != null) {
                    lp.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                    getWindow().setAttributes(lp);
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                getWindow().setStatusBarContrastEnforced(false);
                getWindow().setNavigationBarContrastEnforced(false);
            }
            if (getSupportActionBar() != null) {
                getSupportActionBar().hide();
            }
            if (getActionBar() != null) {
                getActionBar().hide();
            }
            getWindow().getDecorView().setBackgroundColor(Color.parseColor("#060914"));
            View decor = getWindow().getDecorView();
            if (decor != null) {
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), decor);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(false);
                    controller.setAppearanceLightNavigationBars(false);
                    if (hideSystemBars) {
                        controller.setSystemBarsBehavior(
                            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                        );
                        controller.hide(WindowInsetsCompat.Type.systemBars());
                    } else {
                        controller.show(WindowInsetsCompat.Type.systemBars());
                    }
                }
            }
        } catch (Throwable ignored) {
            // Protect against HarmonyOS floating-window / parallel-vision Window quirks
        }
    }

    private void injectSafeAreaInsets(Insets insets) {
        try {
            float density = Math.max(1f, getResources().getDisplayMetrics().density);
            int topDp = Math.round(insets.top / density);
            int bottomDp = Math.round(insets.bottom / density);
            int leftDp = Math.round(insets.left / density);
            int rightDp = Math.round(insets.right / density);
            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
            if (wv != null) {
                String js =
                    "(function(){var r=document.documentElement.style;" +
                    "r.setProperty('--android-inset-top','" + topDp + "px');" +
                    "r.setProperty('--android-inset-bottom','" + bottomDp + "px');" +
                    "r.setProperty('--android-inset-left','" + leftDp + "px');" +
                    "r.setProperty('--android-inset-right','" + rightDp + "px');" +
                    "window.__AETHER_ANDROID__=true;})();";
                wv.post(() -> {
                    try {
                        wv.evaluateJavascript(js, null);
                    } catch (Throwable ignored) {}
                });
            }
        } catch (Throwable ignored) {}
    }

    private static final class NativeBridge {
        private final MainActivity activity;
        private final LocalMediaProxy proxy;
        private final AtomicBoolean updateCancelled = new AtomicBoolean(false);
        private final AtomicBoolean updateRunning = new AtomicBoolean(false);
        private volatile File downloadedApkFile = null;

        NativeBridge(MainActivity activity, LocalMediaProxy proxy) {
            this.activity = activity;
            this.proxy = proxy;
        }

        private void emitUpdateEvent(JSONObject payload) {
            final String json = payload.toString();
            activity.runOnUiThread(() -> {
                try {
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    WebView wv = activity.getBridge() != null ? activity.getBridge().getWebView() : null;
                    if (wv != null) {
                        wv.evaluateJavascript(
                            "window.__aetherAndroidUpdateEvent && window.__aetherAndroidUpdateEvent(" + json + ");",
                            null
                        );
                    }
                } catch (Throwable ignored) {}
            });
        }

        private File resolveWritableUpdatesDir() {
            File[] candidates = new File[] {
                activity.getExternalCacheDir(),
                activity.getFilesDir(),
                activity.getCacheDir()
            };
            for (File root : candidates) {
                if (root == null) continue;
                try {
                    File dir = new File(root, "updates");
                    if (!dir.exists()) dir.mkdirs();
                    if (dir.exists() && dir.canWrite()) return dir;
                } catch (Throwable ignored) {}
            }
            File fallback = new File(activity.getCacheDir(), "updates");
            fallback.mkdirs();
            return fallback;
        }

        private boolean isValidApkFile(File file) {
            if (file == null || !file.exists() || file.length() < 512 * 1024) return false;
            try (FileInputStream fis = new FileInputStream(file)) {
                byte[] header = new byte[2];
                if (fis.read(header) < 2) return false;
                if (header[0] != 0x50 || header[1] != 0x4B) return false; // ZIP/APK 'PK'
            } catch (Throwable e) {
                return false;
            }
            try {
                PackageInfo pkg = activity.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(), 0);
                if (pkg == null || pkg.packageName == null || pkg.packageName.isEmpty()) {
                    return false;
                }
            } catch (Throwable ignored) {
                // If OEM PackageParser throws on archive inspection, PK + size validation still holds
            }
            return true;
        }

        /**
         * Explicitly follow 301/302/303/307/308 redirects across hosts & protocols (fixes HarmonyOS/Android
         * HttpURLConnection failing on gh-proxy.com -> gh-proxy.org -> release-assets.githubusercontent.com).
         */
        private HttpURLConnection openFollowingRedirects(String initialUrl, int maxHops) throws IOException {
            String currentUrl = initialUrl;
            for (int hop = 0; hop <= maxHops; hop++) {
                if (updateCancelled.get()) {
                    throw new IOException("CANCELLED");
                }
                HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(28000);
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setRequestProperty("User-Agent", CHROME_MOBILE_UA);
                conn.setRequestProperty("Accept", "*/*");
                conn.setRequestProperty("Accept-Encoding", "identity");

                int code = conn.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (loc == null || loc.trim().isEmpty()) {
                        throw new IOException("Redirect HTTP " + code + " without Location");
                    }
                    URL resolved = new URL(new URL(currentUrl), loc.trim());
                    currentUrl = resolved.toString();
                    continue;
                }
                return conn;
            }
            throw new IOException("Too many redirects");
        }

        @JavascriptInterface
        public String getProxyBase() {
            return proxy != null ? proxy.getBaseUrl() : "";
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
                return info != null && info.versionName != null ? info.versionName : "2.9.46";
            } catch (Throwable e) {
                return "2.9.46";
            }
        }

        @JavascriptInterface
        public boolean canInAppUpdate() {
            return true;
        }

        @JavascriptInterface
        public boolean isHarmonyDevice() {
            return detectHarmonyOS();
        }

        @JavascriptInterface
        public boolean isLowGpuRecovery() {
            try {
                SharedPreferences sp = activity.getSharedPreferences(PREFS_RUNTIME, MODE_PRIVATE);
                return sp.getBoolean("low_gpu_recovery", false);
            } catch (Throwable ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openExternal(String rawUrl) {
            if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
            activity.openUrlInSystemBrowser(rawUrl);
            return true;
        }

        @JavascriptInterface
        public void setLandscapeImmersive(boolean enabled) {
            activity.landscapeImmersiveActive = enabled;
            activity.runOnUiThread(() -> {
                try {
                    if (enabled) {
                        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                        activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        activity.applyDarkEdgeToEdgeChrome(true);
                    } else {
                        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        activity.applyDarkEdgeToEdgeChrome(false);
                    }
                } catch (Throwable ignored) {
                    // Protect against HarmonyOS floating window orientation lock exceptions
                }
            });
        }

        @JavascriptInterface
        public void syncWidgetState(String payloadJson) {
            try {
                JSONObject obj = new JSONObject(payloadJson);
                MusicWidgetProvider.saveAndRefresh(
                    activity.getApplicationContext(),
                    obj.optString("title", ""),
                    obj.optString("artist", ""),
                    obj.optString("lyric", ""),
                    obj.optString("badge", ""),
                    obj.optBoolean("playing", false),
                    obj.optString("cover", "")
                );
            } catch (Throwable ignored) {
                // ignore malformed widget sync payload
            }
        }

        @JavascriptInterface
        public void cancelApkUpdate() {
            updateCancelled.set(true);
        }

        @JavascriptInterface
        public void syncMediaSession(String payloadJson) {
            try {
                JSONObject obj = new JSONObject(payloadJson);
                boolean playing = obj.optBoolean("playing", false);
                if (playing) {
                    activity.ensureNotificationPermissionIfNeeded();
                }
                MediaPlaybackService.sync(
                    activity.getApplicationContext(),
                    obj.optString("title", "Aether Pulse"),
                    obj.optString("artist", "Aether Pulse Studio"),
                    obj.optString("album", "Aether Pulse"),
                    obj.optString("cover", ""),
                    Math.round(obj.optDouble("duration", 0.0) * 1000.0),
                    Math.round(obj.optDouble("elapsed", 0.0) * 1000.0),
                    (float) obj.optDouble("speed", 1.0),
                    playing
                );
            } catch (Throwable ignored) {}
        }

        private static String bytesToHex(byte[] bytes) {
            StringBuilder sb = new StringBuilder(bytes.length * 2);
            for (byte b : bytes) {
                sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
            }
            return sb.toString();
        }

        private static boolean isValidSha256Hex(String val) {
            return val != null && val.matches("^[0-9a-fA-F]{64}$");
        }

        @JavascriptInterface
        public void startApkUpdate(String candidatesJson, String fileName) {
            startApkUpdateSecure(candidatesJson, fileName, 0L, "");
        }

        @JavascriptInterface
        public void startApkUpdateWithSize(String candidatesJson, String fileName, long expectedSize) {
            startApkUpdateSecure(candidatesJson, fileName, expectedSize, "");
        }

        @JavascriptInterface
        public void startApkUpdateSecure(String candidatesJson, String fileName, long expectedSize, String expectedSha256) {
            if (!updateRunning.compareAndSet(false, true)) {
                return; // Prevent concurrent double-tap corrupting the .part file
            }
            updateCancelled.set(false);
            downloadedApkFile = null;
            final String targetSha = expectedSha256 != null ? expectedSha256.trim().toLowerCase(Locale.ROOT) : "";
            final boolean verifySha = isValidSha256Hex(targetSha);
            final String safeName = (fileName == null || fileName.trim().isEmpty())
                ? "Aether-Pulse-Update.apk"
                : fileName.replaceAll("[^a-zA-Z0-9._-]", "_");

            new Thread(() -> {
                File updatesDir = resolveWritableUpdatesDir();
                File targetFile = new File(updatesDir, safeName);
                File partFile = new File(updatesDir, safeName + ".part");
                String lastErr = "下载失败，可点击下方「浏览器下载」直接获取安装包";

                try {
                    JSONArray arr = new JSONArray(candidatesJson);
                    for (int i = 0; i < arr.length(); i++) {
                        if (updateCancelled.get()) break;
                        JSONObject cand = arr.getJSONObject(i);
                        String urlStr = cand.optString("url", "");
                        String mirrorId = cand.optString("mirrorId", "auto");
                        String label = cand.optString("label", "高速节点");
                        if (urlStr.isEmpty()) continue;

                        HttpURLConnection conn = null;
                        try {
                            JSONObject startEv = new JSONObject();
                            startEv.put("status", "downloading");
                            startEv.put("percent", 0);
                            startEv.put("transferred", 0);
                            startEv.put("total", Math.max(0L, expectedSize));
                            startEv.put("speedBps", 0);
                            startEv.put("mirrorId", mirrorId);
                            startEv.put("mirrorLabel", label);
                            emitUpdateEvent(startEv);

                            conn = openFollowingRedirects(urlStr, 8);
                            int code = conn.getResponseCode();
                            String ct = conn.getContentType();
                            if (code < 200 || code >= 300 || (ct != null && ct.toLowerCase(Locale.ROOT).contains("text/html"))) {
                                throw new IOException("HTTP " + code + (ct != null ? " (" + ct + ")" : ""));
                            }

                            long contentLen = conn.getContentLengthLong();
                            long total = contentLen > 0 ? contentLen : Math.max(0L, expectedSize);
                            long transferred = 0L;
                            long lastEmit = System.currentTimeMillis();
                            long lastBytes = 0L;
                            MessageDigest sha256Digest = MessageDigest.getInstance("SHA-256");

                            if (partFile.exists()) partFile.delete();
                            try (InputStream is = conn.getInputStream();
                                 FileOutputStream fos = new FileOutputStream(partFile)) {
                                byte[] buf = new byte[32768];
                                int n;
                                while ((n = is.read(buf)) != -1) {
                                    if (updateCancelled.get()) {
                                        throw new IOException("CANCELLED");
                                    }
                                    fos.write(buf, 0, n);
                                    sha256Digest.update(buf, 0, n);
                                    transferred += n;
                                    long now = System.currentTimeMillis();
                                    if (now - lastEmit >= 180) {
                                        long dtMs = Math.max(50L, now - lastEmit);
                                        long speedBps = ((transferred - lastBytes) * 1000L) / dtMs;
                                        int pct = total > 0
                                            ? (int) Math.min(99L, (transferred * 100L) / total)
                                            : (int) Math.min(95L, (transferred * 100L) / (5_500_000L));
                                        JSONObject prog = new JSONObject();
                                        prog.put("status", "downloading");
                                        prog.put("percent", Math.max(1, pct));
                                        prog.put("transferred", transferred);
                                        prog.put("total", Math.max(total, transferred));
                                        prog.put("speedBps", speedBps);
                                        prog.put("mirrorId", mirrorId);
                                        prog.put("mirrorLabel", label);
                                        emitUpdateEvent(prog);
                                        lastEmit = now;
                                        lastBytes = transferred;
                                    }
                                }
                                fos.flush();
                            }

                            String actualSha = bytesToHex(sha256Digest.digest());
                            if (!isValidApkFile(partFile)) {
                                partFile.delete();
                                throw new IOException("安装包不完整，自动切换下一个加速节点");
                            }
                            if (verifySha && !targetSha.equals(actualSha)) {
                                partFile.delete();
                                throw new IOException("SHA-256 完整性校验失败（镜像异常），已拦截并切换下一节点");
                            }
                            if (targetFile.exists()) targetFile.delete();
                            if (!partFile.renameTo(targetFile)) {
                                throw new IOException("无法保存更新包到本机存储");
                            }
                            downloadedApkFile = targetFile;

                            JSONObject doneEv = new JSONObject();
                            doneEv.put("status", "downloaded");
                            doneEv.put("percent", 100);
                            doneEv.put("transferred", targetFile.length());
                            doneEv.put("total", targetFile.length());
                            doneEv.put("speedBps", 0);
                            doneEv.put("mirrorId", mirrorId);
                            doneEv.put("mirrorLabel", label);
                            doneEv.put("sha256", actualSha);
                            doneEv.put("sha256Verified", verifySha);
                            emitUpdateEvent(doneEv);
                            return;
                        } catch (Throwable err) {
                            try { partFile.delete(); } catch (Throwable ignored) {}
                            if (updateCancelled.get() || "CANCELLED".equals(err.getMessage())) {
                                JSONObject cEv = new JSONObject();
                                cEv.put("status", "cancelled");
                                emitUpdateEvent(cEv);
                                return;
                            }
                            lastErr = label + " 失败: " + (err.getMessage() != null ? err.getMessage() : err.getClass().getSimpleName());
                        } finally {
                            if (conn != null) {
                                try { conn.disconnect(); } catch (Throwable ignored) {}
                            }
                        }
                    }

                    JSONObject errEv = new JSONObject();
                    errEv.put("status", "error");
                    errEv.put("error", lastErr);
                    emitUpdateEvent(errEv);
                } catch (Throwable fatal) {
                    try {
                        JSONObject errEv = new JSONObject();
                        errEv.put("status", "error");
                        errEv.put("error", fatal.getMessage() != null ? fatal.getMessage() : "更新任务初始化失败");
                        emitUpdateEvent(errEv);
                    } catch (Throwable ignored) {}
                } finally {
                    updateRunning.set(false);
                }
            }, "AetherApkUpdater").start();
        }

        @JavascriptInterface
        public String installDownloadedApk() {
            final File apk = downloadedApkFile;
            if (apk == null || !apk.exists()) return "missing";
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !activity.getPackageManager().canRequestPackageInstalls()) {
                    activity.runOnUiThread(() -> {
                        try {
                            Intent permIntent = new Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + activity.getPackageName())
                            );
                            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            activity.startActivity(permIntent);
                        } catch (Throwable ignored) {}
                    });
                    return "need_permission";
                }
                final Uri apkUri = FileProvider.getUriForFile(
                    activity,
                    activity.getPackageName() + ".fileprovider",
                    apk
                );
                activity.runOnUiThread(() -> {
                    try {
                        Intent installIntent = new Intent(Intent.ACTION_VIEW);
                        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        activity.startActivity(installIntent);
                    } catch (Throwable firstErr) {
                        try {
                            @SuppressWarnings("deprecation")
                            Intent fallbackIntent = new Intent(Intent.ACTION_INSTALL_PACKAGE);
                            fallbackIntent.setData(apkUri);
                            fallbackIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            activity.startActivity(fallbackIntent);
                        } catch (Throwable secondErr) {
                            try {
                                JSONObject errEv = new JSONObject();
                                errEv.put("status", "error");
                                errEv.put("error", "无法调起系统安装器，请点击下方「浏览器下载」手动安装");
                                emitUpdateEvent(errEv);
                            } catch (Throwable ignored) {}
                        }
                    }
                });
                return "ok";
            } catch (Throwable e) {
                return "error:" + (e.getMessage() != null ? e.getMessage() : e.toString());
            }
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        activeInstance = new WeakReference<>(this);
        mediaProxy = new LocalMediaProxy();
        mediaProxy.start();

        try {
            supportRequestWindowFeature(Window.FEATURE_NO_TITLE);
        } catch (Throwable ignored) {}
        try {
            EdgeToEdge.enable(
                this,
                SystemBarStyle.dark(Color.TRANSPARENT),
                SystemBarStyle.dark(Color.TRANSPARENT)
            );
        } catch (Throwable ignored) {
            // HarmonyOS / OEM older WindowInsets fallback handled below
        }
        super.onCreate(savedInstanceState);
        applyDarkEdgeToEdgeChrome(false);

        try {
            View rootView = getWindow().getDecorView();
            if (rootView != null) {
                ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, windowInsets) -> {
                    try {
                        Insets sysBars = windowInsets.getInsets(
                            WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                        );
                        lastSystemInsets = sysBars;
                        injectSafeAreaInsets(sysBars);
                    } catch (Throwable ignored) {}
                    return windowInsets;
                });
                ViewCompat.requestApplyInsets(rootView);
            }
        } catch (Throwable ignored) {}

        Bridge bridge = getBridge();
        if (bridge != null) {
            // Re-inject safe-area insets on page load (prevents cold-start inset loss on Android/HarmonyOS)
            // + Critical HarmonyOS anti-crash shield: handle WebView renderer OOM/GPU kill gracefully instead of crashing!
            bridge.addWebViewListener(new WebViewListener() {
                @Override
                public void onPageStarted(WebView webView) {
                    applyDarkEdgeToEdgeChrome(landscapeImmersiveActive);
                    if (lastSystemInsets != null) {
                        injectSafeAreaInsets(lastSystemInsets);
                    }
                }

                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    if (lastSystemInsets != null) {
                        injectSafeAreaInsets(lastSystemInsets);
                    }
                }

                @Override
                public void onPageLoaded(WebView webView) {
                    applyDarkEdgeToEdgeChrome(landscapeImmersiveActive);
                    if (lastSystemInsets != null) {
                        injectSafeAreaInsets(lastSystemInsets);
                    }
                    try {
                        View decor = getWindow() != null ? getWindow().getDecorView() : null;
                        if (decor != null) ViewCompat.requestApplyInsets(decor);
                    } catch (Throwable ignored) {}
                }

                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    long now = System.currentTimeMillis();
                    try {
                        getSharedPreferences(PREFS_RUNTIME, MODE_PRIVATE)
                            .edit()
                            .putBoolean("low_gpu_recovery", true)
                            .putLong("last_render_crash_ms", now)
                            .apply();
                    } catch (Throwable ignored) {}
                    if (now - lastRenderRecoverMs > 4000L && !isFinishing() && !isDestroyed()) {
                        lastRenderRecoverMs = now;
                        runOnUiThread(() -> {
                            try {
                                recreate();
                            } catch (Throwable ignored) {}
                        });
                    }
                    return true;
                }
            });
        }

        WebView webView = bridge != null ? bridge.getWebView() : null;
        if (webView != null) {
            try {
                webView.setBackgroundColor(Color.parseColor("#060914"));
                webView.addJavascriptInterface(new NativeBridge(this, mediaProxy), "AetherNative");
                webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) ->
                    openUrlInSystemBrowser(url)
                );
                WebSettings settings = webView.getSettings();
                settings.setMediaPlaybackRequiresUserGesture(false);
                settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
                settings.setDomStorageEnabled(true);
            } catch (Throwable ignored) {}
        }

        // Smart back gesture: exit landscape / close overlays first, then background cleanly while keeping music playing
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                try {
                    WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                    if (wv == null) {
                        moveTaskToBack(true);
                        return;
                    }
                    wv.evaluateJavascript(
                        "(function(){ return Boolean(window.__aetherHandleBack && window.__aetherHandleBack()); })()",
                        result -> {
                            if (!"true".equals(result)) {
                                try {
                                    moveTaskToBack(true);
                                } catch (Throwable ignored) {}
                            }
                        }
                    );
                } catch (Throwable ignored) {
                    try { moveTaskToBack(true); } catch (Throwable ignore2) {}
                }
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null) {
            String cmd = intent.getStringExtra("aether_widget_cmd");
            if (cmd != null && !cmd.isEmpty()) {
                dispatchWidgetCommand(cmd);
            }
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyDarkEdgeToEdgeChrome(landscapeImmersiveActive);
            try {
                View decor = getWindow() != null ? getWindow().getDecorView() : null;
                if (decor != null) ViewCompat.requestApplyInsets(decor);
            } catch (Throwable ignored) {}
        }
    }

    @Override
    public void onDestroy() {
        try {
            if (activeInstance.get() == this) {
                activeInstance.clear();
            }
            if (mediaProxy != null) {
                mediaProxy.stop();
            }
        } catch (Throwable ignored) {}
        super.onDestroy();
    }
}
