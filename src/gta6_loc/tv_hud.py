"""Wireless ADB controller for the Android TV / Xiaomi monitor transparent HUD overlay."""

from __future__ import annotations

import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
from typing import Any

from .config import PROJECT_ROOT

PACKAGE = "com.gta6loc.hud"
SERVICE = f"{PACKAGE}/.HudOverlayService"
ACTION_RELOAD = f"{PACKAGE}.ACTION_RELOAD"
_HOST_RE = re.compile(r"^[A-Za-z0-9.\-]+$")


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


def control_tv_hud(action: str, tv_ip: str, port: int) -> dict[str, Any]:
    ip = (tv_ip or "").strip()
    if not ip or not _HOST_RE.match(ip):
        return {"ok": False, "running": None, "message": "请先填写有效的显示器局域网 IP（如 192.168.x.x）"}

    adb = find_adb()
    if not adb:
        return {"ok": False, "running": None, "message": "未找到 adb.exe（需放在 tools/platform-tools/ 或系统 PATH）"}

    target = ip if ":" in ip else f"{ip}:5555"
    code, out = _run_adb(adb, ["connect", target], timeout=6.0)
    if code != 0 or "unable to connect" in out.lower() or "failed to authenticate" in out.lower():
        hint = "请在显示器屏幕弹窗上勾选允许 ADB 调试" if "authenticate" in out.lower() else out.splitlines()[-1] if out else "连接失败"
        return {"ok": False, "running": None, "message": f"连接 {target} 失败：{hint}"}

    lan_ip = get_lan_ip()
    live_url = f"http://{lan_ip}:{port}/?theme=transparent"
    demo_url = f"{live_url}&demo=1"

    if action == "start":
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "start-foreground-service", "-n", SERVICE, "--es", "url", f"'{live_url}'"])
        if c != 0:
            return {"ok": False, "running": False, "message": f"启动悬浮窗失败：{o}"}
        return {"ok": True, "running": True, "url": live_url, "message": "已开启显示器 HUD（实时模式）"}

    if action == "demo":
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "start-foreground-service", "-n", SERVICE, "--es", "url", f"'{demo_url}'"])
        if c != 0:
            return {"ok": False, "running": False, "message": f"启动演示悬浮窗失败：{o}"}
        return {"ok": True, "running": True, "url": demo_url, "message": "已开启显示器 HUD（演示预览模式）"}

    if action == "reload":
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "start-foreground-service", "-n", SERVICE, "-a", ACTION_RELOAD])
        if c != 0:
            return {"ok": False, "running": None, "message": f"刷新悬浮窗失败：{o}"}
        return {"ok": True, "running": True, "message": "已刷新显示器 HUD 页面"}

    if action == "stop":
        c, o = _run_adb(adb, ["-s", target, "shell", "am", "stopservice", "-n", SERVICE])
        low = o.lower()
        if c == 0 or "service stopped" in low or "was not running" in low:
            return {"ok": True, "running": False, "message": "已关闭显示器悬浮窗"}
        return {"ok": False, "running": None, "message": f"关闭悬浮窗失败：{o}"}

    if action == "status":
        c, o = _run_adb(adb, ["-s", target, "shell", "dumpsys", "activity", "services", PACKAGE])
        running = (c == 0) and ("HudOverlayService" in o) and ("(nothing)" not in o)
        return {
            "ok": c == 0,
            "running": running,
            "message": "显示器悬浮窗运行中" if running else "显示器悬浮窗未运行",
        }

    return {"ok": False, "running": None, "message": f"未知操作: {action}"}
