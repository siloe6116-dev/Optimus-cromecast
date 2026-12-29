package com.percia.iptv;

import android.app.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
    private static final String REMOTE_URL = "https://siloe6116-dev.github.io/Optimus-cromecast/";
    private static final String LOCAL_FALLBACK_URL = "file:///android_asset/index.html";

    private WebView web;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private boolean fallbackLoaded = false;

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        immersive();
        web = new WebView(this);
        web.setBackgroundColor(0xFF101010);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.requestFocus();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // Respaldo automático al index.html local si falla GitHub Pages
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame() && !fallbackLoaded) {
                    fallbackLoaded = true;
                    view.loadUrl(LOCAL_FALLBACK_URL);
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                if (request != null && request.isForMainFrame() && !fallbackLoaded
                        && errorResponse != null && errorResponse.getStatusCode() >= 400) {
                    fallbackLoaded = true;
                    view.loadUrl(LOCAL_FALLBACK_URL);
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) { callback.onCustomViewHidden(); return; }
                customView = view;
                customCallback = callback;
                ((FrameLayout)findViewById(android.R.id.content)).addView(view,
                    new FrameLayout.LayoutParams(-1, -1));
                web.setVisibility(View.GONE);
                immersive();
            }
            @Override public void onHideCustomView() {
                if (customView == null) return;
                ((FrameLayout)findViewById(android.R.id.content)).removeView(customView);
                customView = null;
                web.setVisibility(View.VISIBLE);
                if (customCallback != null) {
                    customCallback.onCustomViewHidden();
                    customCallback = null;
                }
                immersive();
            }
        });

        setContentView(web);
        web.setInitialScale(0);
        web.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT));

        // Limpia caché para recibir siempre la última versión de GitHub Pages
        web.clearCache(true);
        web.loadUrl(REMOTE_URL);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && web != null) {
                web.evaluateJavascript(
                    "(function(){var a=document.activeElement;if(a&&(a.tagName==='BUTTON'||a.getAttribute('role')==='button'||a.tabIndex>=0)){a.click();return true;}return false;})()",
                    value -> {}
                );
                return true;
            }
            if (event.getAction() == KeyEvent.ACTION_UP) {
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override public void onBackPressed() {
        if (customView != null) {
            ((FrameLayout)findViewById(android.R.id.content)).removeView(customView);
            customView = null;
            web.setVisibility(View.VISIBLE);
            if (customCallback != null) {
                customCallback.onCustomViewHidden();
                customCallback = null;
            }
            immersive();
            return;
        }
        if (web != null) {
            web.evaluateJavascript(
                "(window.handleAndroidBack ? window.handleAndroidBack() : false)",
                value -> {
                    if (!"true".equals(value)) {
                        if (web.canGoBack()) web.goBack();
                        else MainActivity.super.onBackPressed();
                    }
                }
            );
        } else {
            super.onBackPressed();
        }
    }
}