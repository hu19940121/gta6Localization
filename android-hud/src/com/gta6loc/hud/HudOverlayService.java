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
import android.net.Uri;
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
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

public class HudOverlayService extends Service {
    private static final String TAG = "Gta6HudOverlay";
    public static final String VERSION = "1.2.1";
    public static final String PREFS = "gta6_hud_prefs";
    public static final String KEY_URL = "hud_url";
    public static final String KEY_AUTO_START = "auto_start";
    public static final String DEFAULT_URL = "http://192.168.1.100:18765/?theme=transparent";
    public static final String ACTION_RELOAD = "com.gta6loc.hud.ACTION_RELOAD";
    public static final String ACTION_HIDE = "com.gta6loc.hud.ACTION_HIDE";
    public static final String ACTION_STOP = "com.gta6loc.hud.ACTION_STOP";
    public static final String EXTRA_DELAY_MS = "delay_ms";
    public static final int CONTROL_PORT = 18766;

    private static final String CHANNEL_ID = "gta6_hud_overlay";
    private static final int NOTIFY_ID = 1001;

    private static volatile boolean serviceRunning = false;
    private static volatile boolean overlayVisible = false;
    private static volatile String activeUrl = DEFAULT_URL;

    private WindowManager windowManager;
    private FrameLayout rootView;
    private WebView webView;
    private ServerSocket controlServer;
    private Thread controlThread;
    private volatile boolean stopping = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private long retryDelay = 3500;
    private int navigation;
    private static volatile boolean pageReady;
    private final Runnable retryLoad = () -> {
        if (!stopping && overlayVisible && webView != null) loadHidden(activeUrl);
    };

    public static boolean isPageReady() { return pageReady; }

    // Never expose Chromium's error page or an unrelated server over HDMI.
    private void loadHidden(String url) {
        handler.removeCallbacks(retryLoad);
        final int id = ++navigation;
        pageReady = false;
        webView.setVisibility(View.INVISIBLE);
        webView.stopLoading();
        webView.setWebViewClient(new WebViewClient() {
            private boolean failed;

            private boolean current(WebView view) {
                return !failed && !stopping && id == navigation && view == webView;
            }

            private void retry(WebView view) {
                if (!current(view)) return;
                failed = true;
                pageReady = false;
                view.setVisibility(View.INVISIBLE);
                Log.w(TAG, "HUD unavailable, retrying hidden in " + retryDelay + " ms");
                handler.postDelayed(retryLoad, retryDelay);
                retryDelay = Math.min(30000L, retryDelay * 2);
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) retry(view);
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
                if (req.isForMainFrame()) retry(view);
            }

            @Override public void onPageFinished(WebView view, String finishedUrl) {
                if (!current(view) || !finishedUrl.equals(view.getUrl())) return;
                view.evaluateJavascript("!!(document.getElementById('hud') && "
                        + "document.body.dataset.theme === 'transparent' && typeof renderAll === 'function' "
                        + "&& getComputedStyle(document.getElementById('hud')).position === 'fixed')", ok -> {
                    if (!current(view) || !finishedUrl.equals(view.getUrl())) return;
                    if (!"true".equals(ok)) { retry(view); return; }
                    view.postVisualStateCallback(id, new WebView.VisualStateCallback() {
                        @Override public void onComplete(long requestId) {
                            if (!current(view) || !finishedUrl.equals(view.getUrl())) return;
                            retryDelay = 3500;
                            pageReady = true;
                            view.setVisibility(View.VISIBLE);
                            saveDefaultIfLive(url);
                            Log.i(TAG, "Transparent HUD ready");
                        }
                    });
                });
            }
        });
        webView.loadUrl(url);
    }

    private Runnable pendingAttach;

    public static boolean isRunning() {
        return overlayVisible;
    }

    public static boolean isServiceAlive() {
        return serviceRunning;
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
        stopping = false;
        serviceRunning = true;
        startAsForeground();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        startControlServer();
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
                .setContentTitle("GTA6 字幕 HUD 服务运行中")
                .setContentText("免 ADB 局域网遥控端口 " + CONTROL_PORT)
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
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_HIDE.equals(action)) {
            cancelPendingAttach();
            detachOverlay();
            return START_STICKY;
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
            if (isValidHttpUrl(extraUrl)) {
                url = extraUrl.trim();
            }
        }
        activeUrl = url;

        long delayMs = intent != null ? Math.max(0L, Math.min(15000L, intent.getLongExtra(EXTRA_DELAY_MS, 0L))) : 0L;
        if (delayMs > 0L) {
            // Detach first so leaving MainActivity to Xiaomi tvhome sees 0 system windows.
            cancelPendingAttach();
            detachOverlay();
            final String targetUrl = activeUrl;
            pendingAttach = () -> {
                pendingAttach = null;
                if (!stopping) {
                    attachAndLoad(targetUrl);
                }
            };
            handler.postDelayed(pendingAttach, delayMs);
            Log.i(TAG, "Scheduled delayed HUD attach in " + delayMs + " ms for " + targetUrl);
            return START_STICKY;
        }

        attachAndLoad(activeUrl);
        return START_STICKY;
    }

    private void saveDefaultIfLive(String url) {
        if (url != null && !url.contains("demo=1")) {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, url).apply();
        }
    }

    private void cancelPendingAttach() {
        if (pendingAttach != null) {
            handler.removeCallbacks(pendingAttach);
            pendingAttach = null;
        }
    }

    private void attachAndLoad(String url) {
        cancelPendingAttach();
        if (!Settings.canDrawOverlays(this)) {
            Log.e(TAG, "Missing SYSTEM_ALERT_WINDOW when attaching overlay.");
            return;
        }
        ensureOverlayAttached();
        retryDelay = 3500;
        loadHidden(url);
        overlayVisible = true;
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

        webView.setVisibility(View.INVISIBLE);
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

    private void detachOverlay() {
        overlayVisible = false;
        pageReady = false;
        navigation++;
        handler.removeCallbacks(retryLoad);
        if (webView != null) {
            try {
                webView.stopLoading();
                webView.setVisibility(View.INVISIBLE);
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
        Log.i(TAG, "Detached HUD overlay (service stays alive for LAN control).");
    }

    private void startControlServer() {
        if (controlThread != null) {
            return;
        }
        controlThread = new Thread(() -> {
            try {
                ServerSocket ss = new ServerSocket();
                ss.setReuseAddress(true);
                ss.bind(new java.net.InetSocketAddress(CONTROL_PORT));
                controlServer = ss;
                Log.i(TAG, "LAN HTTP control server listening on port " + CONTROL_PORT);
                while (!stopping && !ss.isClosed()) {
                    try (Socket client = ss.accept()) {
                        client.setSoTimeout(3000);
                        handleHttpClient(client);
                    } catch (Throwable t) {
                        if (!stopping) {
                            Log.w(TAG, "Control client error: " + t.getMessage());
                        }
                    }
                }
            } catch (Throwable t) {
                Log.e(TAG, "Failed to bind LAN HTTP control port " + CONTROL_PORT + ": " + t.getMessage());
            }
        }, "HudLanControl");
        controlThread.setDaemon(true);
        controlThread.start();
    }

    private void handleHttpClient(Socket client) throws Exception {
        InetAddress addr = client.getInetAddress();
        if (addr == null || !(addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress())) {
            writeJson(client, 403, "{\"ok\":false,\"message\":\"forbidden\"}");
            return;
        }
        BufferedReader reader = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8));
        String requestLine = reader.readLine();
        if (requestLine == null || requestLine.isEmpty()) {
            return;
        }
        String[] parts = requestLine.split(" ");
        if (parts.length < 2) {
            writeJson(client, 400, "{\"ok\":false,\"message\":\"bad request\"}");
            return;
        }
        Uri uri = Uri.parse("http://localhost" + parts[1]);
        String path = uri.getPath() == null ? "/" : uri.getPath();

        if ("/status".equals(path) || "/".equals(path)) {
            writeJson(client, 200, statusJson(true, overlayVisible, activeUrl));
            return;
        }
        if ("/start".equals(path)) {
            String rawUrl = uri.getQueryParameter("url");
            String nextUrl = activeUrl;
            if (rawUrl != null && !rawUrl.trim().isEmpty()) {
                String decoded = rawUrl.trim();
                if (!isValidHttpUrl(decoded)) {
                    writeJson(client, 400, "{\"ok\":false,\"message\":\"invalid url\"}");
                    return;
                }
                nextUrl = decoded;
            }
            activeUrl = nextUrl;
            final String loadTarget = nextUrl;
            handler.post(() -> attachAndLoad(loadTarget));
            writeJson(client, 200, statusJson(true, true, loadTarget));
            return;
        }
        if ("/reload".equals(path)) {
            final String loadTarget = activeUrl;
            handler.post(() -> attachAndLoad(loadTarget));
            writeJson(client, 200, statusJson(true, true, loadTarget));
            return;
        }
        if ("/hide".equals(path)) {
            handler.post(() -> {
                cancelPendingAttach();
                detachOverlay();
            });
            writeJson(client, 200, statusJson(true, false, activeUrl));
            return;
        }
        if ("/stop".equals(path)) {
            writeJson(client, 200, statusJson(true, false, activeUrl));
            handler.post(this::stopSelf);
            return;
        }
        writeJson(client, 404, "{\"ok\":false,\"message\":\"not found\"}");
    }

    static boolean isValidHttpUrl(String url) {
        if (url == null) return false;
        try {
            java.net.URI u = java.net.URI.create(url.trim());
            return ("http".equalsIgnoreCase(u.getScheme()) || "https".equalsIgnoreCase(u.getScheme()))
                    && u.getHost() != null && u.getUserInfo() == null && u.getPort() != 0 && u.getPort() <= 65535;
        } catch (IllegalArgumentException e) { return false; }
    }

    private static String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\r", "").replace("\n", "");
    }

    private static String statusJson(boolean ok, boolean visible, String url) {
        return "{\"ok\":" + ok
                + ",\"service\":true"
                + ",\"ready\":" + pageReady
                + ",\"running\":" + visible
                + ",\"version\":\"" + VERSION + "\""
                + ",\"url\":\"" + escapeJson(url) + "\"}";
    }

    private static void writeJson(Socket client, int code, String body) throws Exception {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        String header = "HTTP/1.1 " + code + " OK\r\n"
                + "Content-Type: application/json; charset=utf-8\r\n"
                + "Content-Length: " + bytes.length + "\r\n"
                + "Connection: close\r\n\r\n";
        OutputStream out = client.getOutputStream();
        out.write(header.getBytes(StandardCharsets.US_ASCII));
        out.write(bytes);
        out.flush();
    }

    @Override
    public void onDestroy() {
        stopService(new Intent(this, HdmiAudioService.class));
        stopping = true;
        serviceRunning = false;
        cancelPendingAttach();
        if (controlServer != null) {
            try {
                controlServer.close();
            } catch (Throwable ignored) {}
            controlServer = null;
        }
        controlThread = null;
        detachOverlay();
        super.onDestroy();
    }
}
