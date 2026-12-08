package com.gta6loc.hud;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

public class BootReceiver extends BroadcastReceiver {
    private static final String TAG = "Gta6HudBoot";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        String action = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !"android.intent.action.QUICKBOOT_POWERON".equals(action)
                && !"com.htc.intent.action.QUICKBOOT_POWERON".equals(action)) {
            return;
        }
        SharedPreferences sp = context.getSharedPreferences(HudOverlayService.PREFS, Context.MODE_PRIVATE);
        boolean autoStart = sp.getBoolean(HudOverlayService.KEY_AUTO_START, true);
        if (!autoStart) {
            Log.i(TAG, "Auto-start disabled by preference; skipping boot launch.");
            return;
        }
        if (!Settings.canDrawOverlays(context)) {
            Log.w(TAG, "Missing SYSTEM_ALERT_WINDOW on boot; skipping boot launch.");
            return;
        }
        try {
            Intent svc = new Intent(context, HudOverlayService.class);
            svc.putExtra(HudOverlayService.EXTRA_DELAY_MS, 4000L);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc);
            } else {
                context.startService(svc);
            }
            Log.i(TAG, "Triggered HudOverlayService on " + action);
        } catch (Throwable t) {
            Log.e(TAG, "Failed to start HudOverlayService on boot: " + t.getMessage(), t);
        }
    }
}
