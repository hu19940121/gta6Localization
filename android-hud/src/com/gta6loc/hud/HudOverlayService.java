package com.gta6loc.hud;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

public class HudOverlayService extends Service {
    private static final String TAG = "Gta6HudOverlay";
    public static final String PREFS = "gta6_hud_prefs";
    public static final String KEY_URL = "hud_url";
    public static final String DEFAULT_URL = "http://192.168.1.100:18765/?theme=transparent";
    public static final String ACTION_RELOAD = "com.gta6loc.hud.ACTION_RELOAD";
    public static final String ACTION_STOP = "com.gta6loc.hud.ACTION_STOP";
    private static final String CHANNEL_ID = "gta6_hud_overlay";
    private static final int NOTIFY_ID = 1001;

    private static volatile boolean running = false;
    private static volatile String activeUrl = DEFAULT_URL;

    private WindowManager windowManager;
    private FrameLayout rootView;
    private WebView webView;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable retryLoad = new Runnable() {
        @Override
        public void run() {
            if (running && webView != null && activeUrl != null) {
                Log.i(TAG, "Retrying HUD URL: " + activeUrl);
                webView.loadUrl(activeUrl);
            }
        }
    };

    public static boolean isRunning() {
        return running;
    }

    public static String getActiveUrl() {
        return activeUrl;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        startAsForeground();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
    }

    private void startAsForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "GTA6 字幕悬浮层", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        Notification notification = nb
                .setContentTitle("GTA6 字幕 HUD 运行中")
                .setContentText("透明悬浮层已覆盖在屏幕上")
                .setSmallIcon(R.drawable.ic_hud)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFY_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFY_ID, notification);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }

        if (!Settings.canDrawOverlays(this)) {
            Log.e(TAG, "Missing SYSTEM_ALERT_WINDOW permission; stopping overlay service.");
            stopSelf();
            return START_NOT_STICKY;
        }

        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        String url = sp.getString(KEY_URL, DEFAULT_URL);
        if (intent != null) {
            String extraUrl = intent.getStringExtra("url");
            if (extraUrl != null && !extraUrl.trim().isEmpty()) {
                url = extraUrl.trim();
            }
        }
        activeUrl = url;

        ensureOverlayAttached();
        handler.removeCallbacks(retryLoad);
        if (webView != null) {
            if (intent != null && ACTION_RELOAD.equals(intent.getAction())) {
                webView.reload();
            } else {
                Log.i(TAG, "Loading HUD URL: " + activeUrl);
                webView.loadUrl(activeUrl);
            }
        }
        running = true;
        return START_STICKY;
    }

    private void ensureOverlayAttached() {
        if (rootView != null) {
            return;
        }

        rootView = new FrameLayout(this);
        rootView.setBackgroundColor(Color.TRANSPARENT);
        rootView.setFocusable(false);
        rootView.setClickable(false);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setFocusable(false);
        webView.setFocusableInTouchMode(false);
        webView.setClickable(false);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req != null && req.isForMainFrame()) {
                    Log.w(TAG, "Main frame load error (" + err.getErrorCode() + "): " + err.getDescription());
                    view.loadDataWithBaseURL(null, "<html><body style='background:transparent'></body></html>",
                            "text/html", "utf-8", null);
                    handler.removeCallbacks(retryLoad);
                    handler.postDelayed(retryLoad, 3000);
                }
            }
        });

        rootView.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        int overlayFlags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED;

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                overlayFlags,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.setTitle("Gta6SubtitleHud");

        windowManager.addView(rootView, lp);
        Log.i(TAG, "Attached transparent TYPE_APPLICATION_OVERLAY HUD.");
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(retryLoad);
        if (webView != null) {
            try {
                webView.stopLoading();
                webView.loadUrl("about:blank");
                webView.destroy();
            } catch (Throwable ignored) {}
            webView = null;
        }
        if (rootView != null && windowManager != null) {
            try {
                windowManager.removeViewImmediate(rootView);
            } catch (Throwable ignored) {}
            rootView = null;
        }
        super.onDestroy();
    }
}
