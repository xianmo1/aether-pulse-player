package com.aetherpulse.android;

import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static volatile WeakReference<MainActivity> activeInstance = new WeakReference<>(null);
    private LocalMediaProxy mediaProxy;
    private volatile boolean landscapeImmersiveActive = false;

    public static boolean dispatchWidgetCommand(String cmd) {
        MainActivity act = activeInstance.get();
        if (act == null || act.isFinishing() || act.isDestroyed()) return false;
        act.runOnUiThread(() -> {
            WebView wv = act.getBridge() != null ? act.getBridge().getWebView() : null;
            if (wv != null) {
                String safe = cmd.replaceAll("[^a-zA-Z0-9_-]", "");
                wv.evaluateJavascript(
                    "window.__aetherWidgetCommand && window.__aetherWidgetCommand('" + safe + "');",
                    null
                );
            }
        });
        return true;
    }

    private void applyDarkEdgeToEdgeChrome(boolean hideSystemBars) {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
            if (hideSystemBars) {
                controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsetsCompat.Type.systemBars());
            } else {
                controller.show(WindowInsetsCompat.Type.systemBars());
            }
        }
    }

    private void injectSafeAreaInsets(Insets insets) {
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
            wv.post(() -> wv.evaluateJavascript(js, null));
        }
    }

    private static final class NativeBridge {
        private final MainActivity activity;
        private final LocalMediaProxy proxy;
        private final AtomicBoolean updateCancelled = new AtomicBoolean(false);
        private volatile File downloadedApkFile = null;

        NativeBridge(MainActivity activity, LocalMediaProxy proxy) {
            this.activity = activity;
            this.proxy = proxy;
        }

        private void emitUpdateEvent(JSONObject payload) {
            final String json = payload.toString();
            activity.runOnUiThread(() -> {
                WebView wv = activity.getBridge() != null ? activity.getBridge().getWebView() : null;
                if (wv != null) {
                    wv.evaluateJavascript(
                        "window.__aetherAndroidUpdateEvent && window.__aetherAndroidUpdateEvent(" + json + ");",
                        null
                    );
                }
            });
        }

        private static boolean isValidApkFile(File file) {
            if (file == null || !file.exists() || file.length() < 512 * 1024) return false;
            try (FileInputStream fis = new FileInputStream(file)) {
                byte[] header = new byte[2];
                if (fis.read(header) < 2) return false;
                return header[0] == 0x50 && header[1] == 0x4B; // ZIP/APK 'PK'
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String getProxyBase() {
            return proxy != null ? proxy.getBaseUrl() : "";
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
                return info != null && info.versionName != null ? info.versionName : "1.3.0";
            } catch (Exception e) {
                return "1.3.0";
            }
        }

        @JavascriptInterface
        public boolean canInAppUpdate() {
            return true;
        }

        @JavascriptInterface
        public void setLandscapeImmersive(boolean enabled) {
            activity.landscapeImmersiveActive = enabled;
            activity.runOnUiThread(() -> {
                if (enabled) {
                    activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                    activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    activity.applyDarkEdgeToEdgeChrome(true);
                } else {
                    activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                    activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    activity.applyDarkEdgeToEdgeChrome(false);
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
            } catch (Exception ignored) {
                // ignore malformed widget sync payload
            }
        }

        @JavascriptInterface
        public void cancelApkUpdate() {
            updateCancelled.set(true);
        }

        @JavascriptInterface
        public void startApkUpdate(String candidatesJson, String fileName) {
            updateCancelled.set(false);
            downloadedApkFile = null;
            final String safeName = (fileName == null || fileName.trim().isEmpty())
                ? "Aether-Pulse-Update.apk"
                : fileName.replaceAll("[^a-zA-Z0-9._-]", "_");

            new Thread(() -> {
                File updatesDir = new File(activity.getCacheDir(), "updates");
                if (!updatesDir.exists()) updatesDir.mkdirs();
                File targetFile = new File(updatesDir, safeName);
                File partFile = new File(updatesDir, safeName + ".part");
                String lastErr = "下载失败，请切换加速节点或稍后重试";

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
                            startEv.put("total", 0);
                            startEv.put("speedBps", 0);
                            startEv.put("mirrorId", mirrorId);
                            startEv.put("mirrorLabel", label);
                            emitUpdateEvent(startEv);

                            conn = (HttpURLConnection) new URL(urlStr).openConnection();
                            conn.setRequestMethod("GET");
                            conn.setConnectTimeout(15000);
                            conn.setReadTimeout(25000);
                            conn.setInstanceFollowRedirects(true);
                            conn.setRequestProperty("User-Agent", "Aether-Pulse-Android-Updater/1.3");

                            int code = conn.getResponseCode();
                            String ct = conn.getContentType();
                            if (code < 200 || code >= 300 || (ct != null && ct.toLowerCase().contains("text/html"))) {
                                throw new Exception("HTTP " + code);
                            }

                            long total = conn.getContentLengthLong();
                            long transferred = 0;
                            long lastEmit = System.currentTimeMillis();
                            long lastBytes = 0;

                            try (InputStream is = conn.getInputStream();
                                 FileOutputStream fos = new FileOutputStream(partFile)) {
                                byte[] buf = new byte[16384];
                                int n;
                                while ((n = is.read(buf)) != -1) {
                                    if (updateCancelled.get()) {
                                        throw new Exception("CANCELLED");
                                    }
                                    fos.write(buf, 0, n);
                                    transferred += n;
                                    long now = System.currentTimeMillis();
                                    if (now - lastEmit >= 200) {
                                        long dtMs = Math.max(50, now - lastEmit);
                                        long speedBps = ((transferred - lastBytes) * 1000L) / dtMs;
                                        int pct = total > 0 ? (int) Math.min(99, (transferred * 100L) / total) : 0;
                                        JSONObject prog = new JSONObject();
                                        prog.put("status", "downloading");
                                        prog.put("percent", pct);
                                        prog.put("transferred", transferred);
                                        prog.put("total", Math.max(0, total));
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

                            if (!isValidApkFile(partFile)) {
                                partFile.delete();
                                throw new Exception("APK 文件校验失败");
                            }
                            if (targetFile.exists()) targetFile.delete();
                            if (!partFile.renameTo(targetFile)) {
                                throw new Exception("无法保存更新包");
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
                            emitUpdateEvent(doneEv);
                            return;
                        } catch (Exception err) {
                            partFile.delete();
                            if (updateCancelled.get() || "CANCELLED".equals(err.getMessage())) {
                                JSONObject cEv = new JSONObject();
                                cEv.put("status", "cancelled");
                                emitUpdateEvent(cEv);
                                return;
                            }
                            lastErr = label + ": " + (err.getMessage() != null ? err.getMessage() : err.toString());
                        } finally {
                            if (conn != null) conn.disconnect();
                        }
                    }

                    JSONObject errEv = new JSONObject();
                    errEv.put("status", "error");
                    errEv.put("error", lastErr);
                    emitUpdateEvent(errEv);
                } catch (Exception fatal) {
                    try {
                        JSONObject errEv = new JSONObject();
                        errEv.put("status", "error");
                        errEv.put("error", fatal.getMessage() != null ? fatal.getMessage() : "更新任务初始化失败");
                        emitUpdateEvent(errEv);
                    } catch (Exception ignored) {}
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
                        } catch (Exception ignored) {}
                    });
                    return "need_permission";
                }
                final Uri apkUri = FileProvider.getUriForFile(
                    activity,
                    activity.getPackageName() + ".fileprovider",
                    apk
                );
                activity.runOnUiThread(() -> {
                    Intent installIntent = new Intent(Intent.ACTION_VIEW);
                    installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                    installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(installIntent);
                });
                return "ok";
            } catch (Exception e) {
                return "error:" + (e.getMessage() != null ? e.getMessage() : e.toString());
            }
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        activeInstance = new WeakReference<>(this);
        mediaProxy = new LocalMediaProxy();
        mediaProxy.start();

        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        super.onCreate(savedInstanceState);
        applyDarkEdgeToEdgeChrome(false);

        View rootView = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, windowInsets) -> {
            Insets sysBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            injectSafeAreaInsets(sysBars);
            return windowInsets;
        });

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.setBackgroundColor(Color.parseColor("#060914"));
            webView.addJavascriptInterface(new NativeBridge(this, mediaProxy), "AetherNative");
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            settings.setDomStorageEnabled(true);
        }

        // Smart back gesture: exit landscape / close overlays first, then background cleanly while keeping music playing
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) {
                    moveTaskToBack(true);
                    return;
                }
                wv.evaluateJavascript(
                    "(function(){ return Boolean(window.__aetherHandleBack && window.__aetherHandleBack()); })()",
                    result -> {
                        if (!"true".equals(result)) {
                            moveTaskToBack(true);
                        }
                    }
                );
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
            ViewCompat.requestApplyInsets(getWindow().getDecorView());
        }
    }

    @Override
    public void onDestroy() {
        if (activeInstance.get() == this) {
            activeInstance.clear();
        }
        if (mediaProxy != null) {
            mediaProxy.stop();
        }
        super.onDestroy();
    }
}
