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
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private EditText urlInput;
    private TextView statusText;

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
        title.setText("GTA 6 离线字幕 HUD");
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
        lbl.setText("电脑 HUD 服务地址 (默认透明叠层模式)：");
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

        LinearLayout row1 = makeRow();
        Button btnStart = makeButton("开启 / 更新悬浮窗", "#D95D98", "#F38DBD");
        btnStart.setOnClickListener(v -> launchOverlay(currentUrl(), false));
        Button btnDemo = makeButton("开启演示预览", "#2B5E8A", "#56A8EE");
        btnDemo.setOnClickListener(v -> launchOverlay(withDemo(currentUrl()), false));
        row1.addView(btnStart, weightLp(0, dp(10)));
        row1.addView(btnDemo, weightLp(dp(10), 0));
        card.addView(row1);

        LinearLayout row2 = makeRow();
        LinearLayout.LayoutParams r2Lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        r2Lp.topMargin = dp(12);
        Button btnStop = makeButton("关闭悬浮窗", "#3A232B", "#D95B6E");
        btnStop.setOnClickListener(v -> {
            stopService(new Intent(this, HudOverlayService.class));
            refreshStatus();
            Toast.makeText(this, "已关闭 HUD 悬浮窗", Toast.LENGTH_SHORT).show();
        });
        Button btnBack = makeButton("隐藏页面 / 返回信号源", "#232B3A", "#7A8CA8");
        btnBack.setOnClickListener(v -> moveTaskToBack(true));
        row2.addView(btnStop, weightLp(0, dp(10)));
        row2.addView(btnBack, weightLp(dp(10), 0));
        card.addView(row2, r2Lp);

        LinearLayout.LayoutParams cardLp = new LinearLayout.LayoutParams(dp(640), LinearLayout.LayoutParams.WRAP_CONTENT);
        root.addView(card, cardLp);
        setContentView(root);
        btnStart.requestFocus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        refreshStatus();
    }

    private String currentUrl() {
        String s = urlInput.getText().toString().trim();
        return s.isEmpty() ? HudOverlayService.DEFAULT_URL : s;
    }

    private String withDemo(String url) {
        if (url.contains("demo=1")) return url;
        return url + (url.contains("?") ? "&demo=1" : "?demo=1");
    }

    private void launchOverlay(String targetUrl, boolean saveAsDefault) {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "请先授予悬浮窗权限", Toast.LENGTH_LONG).show();
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName()));
                startActivity(i);
            } catch (Throwable ignored) {}
            return;
        }
        String baseUrl = currentUrl();
        getSharedPreferences(HudOverlayService.PREFS, MODE_PRIVATE)
                .edit().putString(HudOverlayService.KEY_URL, saveAsDefault ? targetUrl : baseUrl).apply();
        Intent svc = new Intent(this, HudOverlayService.class);
        svc.putExtra("url", targetUrl);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(svc);
        } else {
            startService(svc);
        }
        refreshStatus();
        Toast.makeText(this, "HUD 悬浮窗已启动，请切回 HDMI 信号源", Toast.LENGTH_SHORT).show();
    }

    private void refreshStatus() {
        boolean perm = Settings.canDrawOverlays(this);
        boolean run = HudOverlayService.isRunning();
        statusText.setText("权限：" + (perm ? "已授予悬浮窗权限" : "未授权（需授权）")
                + "   ·   状态：" + (run ? "悬浮窗运行中" : "未运行"));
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
