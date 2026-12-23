"""LAN Wi-Fi HTTP (ADB-free) + Wireless ADB fallback controller for the Android TV HUD overlay."""

from __future__ import annotations

import json
import re
import shutil
import socket
import subprocess
import sys
from typing import Any
import urllib.error
import urllib.parse
import urllib.request

from .config import PROJECT_ROOT

PACKAGE = "com.gta6loc.hud"
SERVICE = f"{PACKAGE}/.HudOverlayService"
ACTION_RELOAD = f"{PACKAGE}.ACTION_RELOAD"
ACTION_HIDE = f"{PACKAGE}.ACTION_HIDE"
HTTP_CONTROL_PORT = 18766
_HOST_RE = re.compile(r"^[A-Za-z0-9.\-:]+$")


def get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def find_adb() -> str | None:
    bundled = PROJECT_ROOT / "tools" / "platform-tools" / "adb.exe"
    if bundled.is_file():
        return str(bundled)
    return shutil.which("adb")


def _extract_host(tv_ip: str) -> str:
    ip = (tv_ip or "").strip()
    if ":" in ip:
        return ip.split(":", 1)[0].strip()
    return ip


def _try_http_control(host: str, action: str, live_url: str, demo_url: str) -> dict[str, Any] | None:
    """Attempt fast ADB-free LAN HTTP control against HudOverlayService on port 18766."""
    base = f"http://{host}:{HTTP_CONTROL_PORT}"
    if action == "start":
        endpoint = f"{base}/start?url={urllib.parse.quote(live_url, safe='')}"
    elif action == "demo":
        endpoint = f"{base}/start?url={urllib.parse.quote(demo_url, safe='')}"
    elif action == "reload":
        endpoint = f"{base}/reload"
    elif action == "stop":
        endpoint = f"{base}/hide"
    elif action == "kill":
        endpoint = f"{base}/stop"
    elif action == "status":
        endpoint = f"{base}/status"
    else:
        return None

    req = urllib.request.Request(endpoint, method="GET", headers={"User-Agent": "gta6-loc-hud"})
    try:
        with urllib.request.urlopen(req, timeout=2.0) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            data = json.loads(raw)
    except (OSError, urllib.error.URLError, ValueError):
        return None

    if not isinstance(data, dict) or not data.get("ok"):
        return None

    visible = bool(data.get("running", False))
    if action == "start":
        return {"ok": True, "running": True, "url": live_url, "via": "http", "message": "已开启显示器 HUD（免 ADB 局域网直连）"}
    if action == "demo":
        return {"ok": True, "running": True, "url": demo_url, "via": "http", "message": "已开启显示器演示预览（免 ADB 局域网直连）"}
    if action == "reload":
        return {"ok": True, "running": True, "via": "http", "message": "已刷新显示器 HUD 页面（免 ADB 局域网直连）"}
    if action == "stop":
        return {"ok": True, "running": False, "via": "http", "message": "已隐藏显示器悬浮窗（后台保持免 ADB 待命）"}
    if action == "kill":
        return {"ok": True, "running": False, "via": "http", "message": "已彻底退出显示器后台服务（下次需在显示器重新点开 App 启动）"}
    if action == "status":
        msg = "显示器悬浮窗运行中（免 ADB 直连）" if visible else "显示器后台待命中（免 ADB 直连，点开启立即显示）"
        return {"ok": True, "running": visible, "via": "http", "message": msg}
    return None


def _run_adb(adb: str, args: list[str], timeout: float = 8.0) -> tuple[int, str]:
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
    try:
        res = subprocess.run(
            [adb, *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            creationflags=creationflags,
        )
        out = ((res.stdout or "") + "\n" + (res.stderr or "")).strip()
        return res.returncode, out
    except subprocess.TimeoutExpired:
        return 124, "ADB 连接超时，请确认显示器已开机且与电脑在同一局域网"
    except OSError as exc:
        return 1, f"无法执行 ADB: {exc}"


def control_tv_hud(action: str, tv_ip: str, port: int, scene: str = "all") -> dict[str, Any]:
    ip = (tv_ip or "").strip()
    if not ip or not _HOST_RE.match(ip):
        return {"ok": False, "running": None, "message": "请先填写有效的显示器局域网 IP（如 192.168.x.x）"}

    host = _extract_host(ip)
    lan_ip = get_lan_ip()
    live_url = f"http://{lan_ip}:{port}/?theme=transparent"
    demo_url = f"{live_url}&demo=1&scene={urllib.parse.quote(scene, safe='')}"

    # 1. Always try ADB-free LAN HTTP control first (fast ~20ms, works with Developer Mode OFF).
    http_res = _try_http_control(host, action, live_url, demo_url)
    if http_res is not None:
        return http_res

    # 2. Fallback to wireless ADB if the TV service hasn't started yet.
    adb = find_adb()
    if not adb:
        return {
            "ok": False,
            "running": False,
            "message": "免 ADB 端口(18766)未响应且未找到 adb.exe；请用显示器遥控器打开「GTA6 字幕」点一下开启即可",
        }

    target = ip if ":" in ip else f"{ip}:5555"
    code, out = _run_adb(adb, ["connect", target], timeout=5.0)
    low_out = out.lower()
    if code != 0 or ("connected to" not in low_out):
        if "authenticate" in low_out:
            hint = "请在显示器屏幕弹窗上勾选允许 ADB 调试"
        else:
            hint = "显示器后台服务已停止且未开 ADB；请先用遥控器打开显示器「GTA6 字幕」点一下「开启悬浮窗(5秒后挂起)」，启动后手机和电脑即可免 ADB 遥控"
        return {"ok": False, "running": False, "message": f"无法唤醒 {host}：{hint}"}

    if action == "start":
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "start-foreground-service", "-n", SERVICE, "--es", "url", f"'{live_url}'"])
        if c != 0:
            return {"ok": False, "running": False, "message": f"启动悬浮窗失败：{o}"}
        return {"ok": True, "running": True, "url": live_url, "via": "adb", "message": "已通过 ADB 启动显示器 HUD（后续将自动切为免 ADB 直连）"}

    if action == "demo":
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "start-foreground-service", "-n", SERVICE, "--es", "url", f"'{demo_url}'"])
        if c != 0:
            return {"ok": False, "running": False, "message": f"启动演示悬浮窗失败：{o}"}
        return {"ok": True, "running": True, "url": demo_url, "via": "adb", "message": "已通过 ADB 开启演示预览（后续将自动切为免 ADB 直连）"}

    if action == "reload":
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "start-foreground-service", "-n", SERVICE, "-a", ACTION_RELOAD])
        if c != 0:
            return {"ok": False, "running": None, "message": f"刷新悬浮窗失败：{o}"}
        return {"ok": True, "running": True, "via": "adb", "message": "已刷新显示器 HUD 页面"}

    if action in ("stop", "kill"):
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "stopservice", "-n", SERVICE])
        low = o.lower()
        if action == "kill":
            _run_adb(adb, ["-s", target, "shell", "am", "force-stop", PACKAGE])
            return {"ok": True, "running": False, "via": "adb", "message": "已通过 ADB 彻底退出显示器后台服务"}
        if c == 0 or "service stopped" in low or "was not running" in low:
            return {"ok": True, "running": False, "via": "adb", "message": "已关闭显示器悬浮窗"}
        return {"ok": False, "running": None, "message": f"关闭悬浮窗失败：{o}"}

    if action == "status":
        c, o = _run_adb(adb, ["-s", target, "shell", "dumpsys", "activity", "services", PACKAGE])
        running = (c == 0) and ("HudOverlayService" in o) and ("(nothing)" not in o)
        return {
            "ok": c == 0,
            "running": running,
            "via": "adb",
            "message": "显示器悬浮窗运行中" if running else "显示器悬浮窗未运行",
        }

    return {"ok": False, "running": None, "message": f"未知操作: {action}"}
