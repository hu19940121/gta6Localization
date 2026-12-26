Android TV 透明悬浮窗与无线 HDMI 取音客户端（`com.gta6loc.hud` `v{{APK_VERSION}}`）。

### 更新说明

- 修复地址错误时电视反复闪屏，启动前校验字幕地址，连接失败时隐藏错误页并在后台重试。

- 支持局域网无线抓取电视 HDMI 音频（48 kHz 立体声 PCM16，UDP 推流至电脑端识别），PS5 直连电视免采集卡即可叠字幕
- 支持全屏透明 WebView 悬浮窗叠加与免 ADB 局域网 HTTP 遥控（端口 `18766`）
- 校验 HDMI 音频路由并拒绝回退至麦克风；仅在手动启动后推流，音频全程不落盘

### 安装步骤

1. 下载下方 `gta6-hud-overlay.apk` 并安装到 Android TV / 智能显示器；
2. 授予应用「显示在其他应用上层（悬浮窗）」权限（若系统隐藏了该开关，可通过 ADB 执行 `adb -s <电视IP>:5555 shell appops set com.gta6loc.hud SYSTEM_ALERT_WINDOW allow`）；
3. 打开应用核对电脑端局域网地址，按仓库 [README](https://github.com/hu19940121/gta6Localization#主机与电视悬浮窗指南) 完成配置即可。

### SHA-256 校验

```text
{{SHA256}}
```
