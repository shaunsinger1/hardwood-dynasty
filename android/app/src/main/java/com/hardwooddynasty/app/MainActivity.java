package com.hardwooddynasty.app;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setSupportZoom(true);
            settings.setBuiltInZoomControls(true);
            settings.setDisplayZoomControls(false);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);
            webView.addJavascriptInterface(new OrientationBridge(), "HardwoodNative");
        }

        // Route Android hardware Back button & system edge-swipe Back into the game's JS back stack
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().evaluateJavascript(
                        "window.__hardwoodHandleBack && window.__hardwoodHandleBack('android')",
                        null
                    );
                } else {
                    finish();
                }
            }
        });
    }

    private class OrientationBridge {
        @JavascriptInterface
        public void setOrientation(final String mode) {
            runOnUiThread(() -> {
                if ("landscape".equals(mode)) {
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                } else {
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
                }
            });
        }

        @JavascriptInterface
        public void setZoomEnabled(final boolean enabled) {
            runOnUiThread(() -> {
                if (bridge != null && bridge.getWebView() != null) {
                    WebSettings settings = bridge.getWebView().getSettings();
                    settings.setSupportZoom(enabled);
                    settings.setBuiltInZoomControls(enabled);
                    settings.setDisplayZoomControls(false);
                    settings.setUseWideViewPort(true);
                    settings.setLoadWithOverviewMode(enabled);
                }
            });
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> finish());
        }
    }
}
