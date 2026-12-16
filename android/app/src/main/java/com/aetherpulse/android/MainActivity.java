package com.aetherpulse.android;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private LocalMediaProxy mediaProxy;

    private static final class NativeBridge {
        private final LocalMediaProxy proxy;

        NativeBridge(LocalMediaProxy proxy) {
            this.proxy = proxy;
        }

        @JavascriptInterface
        public String getProxyBase() {
            return proxy != null ? proxy.getBaseUrl() : "";
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        mediaProxy = new LocalMediaProxy();
        mediaProxy.start();

        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        super.onCreate(savedInstanceState);

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.setBackgroundColor(Color.parseColor("#060914"));
            webView.addJavascriptInterface(new NativeBridge(mediaProxy), "AetherNative");
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            settings.setDomStorageEnabled(true);
        }

        // Smart back gesture: close open drawers/modals first, then background app cleanly while keeping music playing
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
    public void onDestroy() {
        if (mediaProxy != null) {
            mediaProxy.stop();
        }
        super.onDestroy();
    }
}
