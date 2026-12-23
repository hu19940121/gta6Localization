package com.gta6loc.hud;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final long SAFE_ATTACH_DELAY_MS = 5000L;

    private EditText urlInput;
    private TextView statusText;
    private Button hdmi;
    private String pendingUrl;
    private final Runnable statusTick = new Runnable() {
        @Override public void run() {
            refreshStatus();
            statusText.postDelayed(this, 1000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        SharedPreferences sp = getSharedPreferences(HudOverlayService.PREFS, MODE_PRIVATE);
        String savedUrl = sp.getString(HudOverlayService.KEY_URL, HudOverlayService.DEFAULT_URL);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#0B0E16"));
        int pad = dp(32);
        root.setPadding(pad, pad, pad, pad);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.parseColor("#141925"));
        cardBg.setCornerRadius(dp(16));
        cardBg.setStroke(dp(1), Color.parseColor("#2A3245"));
        card.setBackground(cardBg);
        int cPad = dp(28);
        card.setPadding(cPad, cPad, cPad, cPad);

        TextView title = new TextView(this);
        title.setText("GTA 6 离线字幕 HUD · v" + HudOverlayService.VERSION);
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        card.addView(title);

        statusText = new TextView(this);
        statusText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        statusText.setTextColor(Color.parseColor("#B8C4D8"));
        LinearLayout.LayoutParams stLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        stLp.topMargin = dp(8);
        stLp.bottomMargin = dp(18);
        card.addView(statusText, stLp);

        TextView lbl = new TextView(this);
        lbl.setText("电脑 HUD 服务地址 · HDMI 原声仅发送至下方电脑，请核对 IP 和端口");
        lbl.setTextColor(Color.parseColor("#8FA0BC"));
        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        card.addView(lbl);

        urlInput = new EditText(this);
        urlInput.setText(savedUrl);
        urlInput.setSingleLine(true);
        urlInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInput.setTextColor(Color.WHITE);
        urlInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        urlInput.setPadding(dp(14), dp(10), dp(14), dp(10));
        GradientDrawable inputBg = new GradientDrawable();
        inputBg.setColor(Color.parseColor("#0B0E16"));
        inputBg.setCornerRadius(dp(8));
        inputBg.setStroke(dp(1), Color.parseColor("#39445C"));
        urlInput.setBackground(inputBg);
        LinearLayout.LayoutParams inLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        inLp.topMargin = dp(8);
        inLp.bottomMargin = dp(20);
        card.addView(urlInput, inLp);

        hdmi = makeButton("开启 HDMI 取音和字幕", "#146657", "#70E6C7");
        hdmi.setOnClickListener(v -> {
            if (!HdmiAudioService.status().isEmpty()) {
                stopService(new Intent(this, HdmiAudioService.class));
                return;
            }
            if (!Settings.canDrawOverlays(this)) {
                requestOverlay();
                return;
            }
            try {
                HdmiAudioService.destination(currentUrl());
            } catch (IllegalArgumentException e) {
                Toast.makeText(this, e.getMessage(), Toast.LENGTH_LONG).show();
                return;
            }
            pendingUrl = currentUrl();
            if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != 0) {
                requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 1);
            } else startHdmi();
        });
        LinearLayout.LayoutParams audioLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(48));
        audioLp.bottomMargin = dp(12);
        card.addView(hdmi, audioLp);

        LinearLayout row1 = makeRow();
        Button btnStart = makeButton("仅显示字幕（停止取音）", "#D95D98", "#F38DBD");
        btnStart.setOnClickListener(v -> launchOverlayDelayed(currentUrl(), false));
        Button btnDemo = makeButton("开启演示预览 (5秒后挂起)", "#2B5E8A", "#56A8EE");
        btnDemo.setOnClickListener(v -> launchOverlayDelayed(withDemo(currentUrl()), false));
        row1.addView(btnStart, weightLp(0, dp(10)));
        row1.addView(btnDemo, weightLp(dp(10), 0));
        card.addView(row1);

        LinearLayout row2 = makeRow();
        LinearLayout.LayoutParams r2Lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        r2Lp.topMargin = dp(12);
        Button btnHide = makeButton("隐藏字幕 (保留免ADB遥控)", "#2E3548", "#8EA4C8");
        btnHide.setOnClickListener(v -> {
            Intent svc = new Intent(this, HudOverlayService.class);
            svc.setAction(HudOverlayService.ACTION_HIDE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc);
            } else {
                startService(svc);
            }
            refreshStatus();
            Toast.makeText(this, "已隐藏字幕，电脑网页仍可直接 Wi-Fi 遥控开启", Toast.LENGTH_SHORT).show();
        });
        Button btnStop = makeButton("彻底退出服务", "#3A232B", "#D95B6E");
        btnStop.setOnClickListener(v -> {
            stopService(new Intent(this, HdmiAudioService.class));
            stopService(new Intent(this, HudOverlayService.class));
            refreshStatus();
            Toast.makeText(this, "已彻底退出 HUD 服务", Toast.LENGTH_SHORT).show();
        });
        row2.addView(btnHide, weightLp(0, dp(10)));
        row2.addView(btnStop, weightLp(dp(10), 0));
        card.addView(row2, r2Lp);

        LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(dp(680), LinearLayout.LayoutParams.WRAP_CONTENT);
        root.addView(card, cardLp);
        setContentView(root);
        hdmi.requestFocus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        statusTick.run();
    }

    @Override protected void onPause() {
        statusText.removeCallbacks(statusTick);
        super.onPause();
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 1 && results.length > 0 && results[0] == 0 && pendingUrl != null) startHdmi();
        else Toast.makeText(this, "未授权，HDMI 取音未开启", Toast.LENGTH_LONG).show();
    }

    private void startHdmi() {
        if (!Settings.canDrawOverlays(this)) return;
        startForegroundService(new Intent(this, HdmiAudioService.class).putExtra("url", pendingUrl));
        launchOverlayDelayed(pendingUrl, true);
    }

    private String currentUrl() {
        String s = urlInput.getText().toString().trim();
        return s.isEmpty() ? HudOverlayService.DEFAULT_URL : s;
    }

    private String withDemo(String url) {
        if (url.contains("demo=1")) return url;
        return url + (url.contains("?") ? "&demo=1" : "?demo=1");
    }

    private void requestOverlay() {
            Toast.makeText(this, "请先授予悬浮窗权限", Toast.LENGTH_LONG).show();
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            } catch (Throwable ignored) {}
    }

    private void launchOverlayDelayed(String targetUrl, boolean withAudio) {
        if (!Settings.canDrawOverlays(this)) {
            requestOverlay();
            return;
        }
        if (!withAudio) stopService(new Intent(this, HdmiAudioService.class));
        String baseUrl = currentUrl();
        getSharedPreferences(HudOverlayService.PREFS, MODE_PRIVATE)
                .edit()
                .putString(HudOverlayService.KEY_URL, withAudio ? targetUrl : baseUrl)
                .putBoolean(HudOverlayService.KEY_AUTO_START, true)
                .apply();
        Intent svc = new Intent(this, HudOverlayService.class);
        svc.putExtra("url", targetUrl);
        svc.putExtra(HudOverlayService.EXTRA_DELAY_MS, SAFE_ATTACH_DELAY_MS);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(svc);
        } else {
            startService(svc);
        }
        Toast.makeText(this, "请切回 HDMI，5 秒后显示字幕", Toast.LENGTH_LONG).show();
        finish();
    }

    private void refreshStatus() {
        boolean perm = Settings.canDrawOverlays(this);
        boolean visible = HudOverlayService.isRunning();
        boolean alive = HudOverlayService.isServiceAlive();
        String stateLabel = visible ? "悬浮窗显示中" : (alive ? "后台待命中 (Wi-Fi:" + HudOverlayService.CONTROL_PORT + ")" : "未运行");
        String audio = HdmiAudioService.status();
        hdmi.setText(audio.isEmpty() ? "开启 HDMI 取音和字幕" : "停止 HDMI 取音（保留字幕）");
        statusText.setText((perm ? "已授权悬浮窗" : "未授权悬浮窗") + "   ·   " + stateLabel
                + "   ·   " + (audio.isEmpty() ? "未取音" : audio));
    }

    private LinearLayout makeRow() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        return row;
    }

    private LinearLayout.LayoutParams weightLp(int left, int right) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(48), 1f);
        lp.leftMargin = left;
        lp.rightMargin = right;
        return lp;
    }

    private Button makeButton(String text, String normalHex, String focusStrokeHex) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        b.setFocusable(true);

        GradientDrawable normal = new GradientDrawable();
        normal.setColor(Color.parseColor(normalHex));
        normal.setCornerRadius(dp(10));

        GradientDrawable focused = new GradientDrawable();
        focused.setColor(Color.parseColor(normalHex));
        focused.setCornerRadius(dp(10));
        focused.setStroke(dp(3), Color.parseColor(focusStrokeHex));

        StateListDrawable bg = new StateListDrawable();
        bg.addState(new int[]{android.R.attr.state_focused}, focused);
        bg.addState(new int[]{android.R.attr.state_pressed}, focused);
        bg.addState(new int[]{}, normal);
        b.setBackground(bg);
        return b;
    }

    private int dp(int v) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }
}
