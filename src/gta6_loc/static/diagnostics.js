// Settings drawer tools. Only poll while the diagnostics panel is visible.
(() => {
  const panel = $("diagnostics");
  const health = $("diag-health");
  const labels = { radio: "电台", npc: "路人", music: "音乐", police_unified: "警频" };
  const ms = value => value == null ? "—" : value + " ms";
  let latest;
  let timer;
  let pending = false;

  function showRows(element, rows, tags) {
    replaceMarkup(element, rows.map(([name, value]) =>
      "<" + tags[0] + ">" + esc(name) + "</" + tags[0] + "><" + tags[1] + ">" +
      esc(String(value)) + "</" + tags[1] + ">").join(""));
  }

  function nativeSummary(n) {
    if (!n) return "未知";
    if (n.loaded && !n.fallback_active) return "完整原生加速（v2.2.6.1）";
    if (n.loaded) return "旧版 DLL · 已降级兼容";
    return "Python/SciPy 降级运行";
  }

  function render(d, rtt) {
    const fmt = d.format;
    const rs = d.resources || {};
    const warnings = [
      d.failure,
      d.audio_error,
      ...(d.setup_warnings || []),
      ...(rs.issues || []).map(i => i.channel + " · " + i.message)
    ].filter(Boolean);
    const warning = warnings.join(" / ");
    health.textContent = warning || (state.paused ? "识别已暂停" : rs.message);
    health.classList.toggle("warning", !!warning);
    $("diag-version").textContent = "v" + d.version;

    const langText = Array.isArray(d.languages) && d.languages.length
      ? d.languages.map(p => `${p.locale}(${(p.resources || []).length})`).join(" · ")
      : "未检测到";

    showRows($("diag-stats"), [
      ["运行时长 / 连接", Math.floor(d.uptime_s / 60) + " 分 " + d.uptime_s % 60 + " 秒 · " + d.clients + " 端"],
      ["采集格式", fmt ? fmt.sample_rate + " Hz · " + fmt.channels + " 声道" : "等待设备"],
      ...(d.hdmi ? [
        ["HDMI 接收 / 丢失 / 迟到", [d.hdmi.received, d.hdmi.lost, d.hdmi.late].join(" / ") + " 包"],
        ["距上次收包", ms(d.hdmi.last_packet_ms)],
        ["原始电平 / 增益", d.hdmi.connected ? d.hdmi.raw_dbfs + " dBFS / " + d.hdmi.gain_db + " dB" : "等待电视"]
      ] : []),
      ...(d.native ? [["原生加速", nativeSummary(d.native)]] : []),
      ...(Array.isArray(d.languages) ? [["已安装语言包", langText]] : []),
      ["最近采集排队", ms(d.queue_ms)],
      ["采集丢弃 / 修复", d.dropped_blocks + " / " + d.sanitized_blocks + " 块"],
      ["引擎前丢弃", d.worker_dropped_frames + " 帧"],
      ["待确认音频", d.in_flight_bytes + " B · " + ms(d.credit_wait_ms)],
      ["最近字幕音频年龄", ms(d.caption_age_ms)],
      ["请求往返", ms(rtt)],
      ["引擎重启", d.restarts + " 次"]
    ], ["dt", "dd"]);

    const metrics = d.recognition || {};
    const modes = { precision: "精准", balanced: "均衡", fast: "极速" };
    const scans = Object.entries(metrics.channels || {});
    showRows($("diag-scans"), scans.map(([id, row]) => [
      labels[id] || id, [row.processed, row.replaced, row.extra ?? 0].join(" / ")
    ]), ["span", "b"]);
    const count = key => scans.reduce((total, [, row]) => total + (row[key] || 0), 0);
    $("diag-matches").textContent = metrics.profile
      ? "当前" + modes[metrics.profile] + " · 分段确认 " + count("early") + " · 前置声道命中 " +
        count("front") + " · 负载限速 " + count("throttled")
      : "等待引擎报告扫描统计…";
    const issues = new Set((rs.issues || []).map(i => i.channel));
    showRows($("diag-channels"), (d.profiles || []).map(p => {
      const ready = (rs.stage === "ready" || rs.stage === "partial") && (rs.channels || []).includes(p.id);
      const status = issues.has(p.id) ? "异常" : ready ? "就绪" : "待确认";
      return [(labels[p.id] || p.id) + " · " + status, ms(p.interval_ms) + " / " + ms(p.warmup_ms)];
    }), ["span", "b"]);

    if ($("diag-install-hint")) {
      const nativeHint = d.native && d.native.fallback_active && d.native.error ? d.native.error + " " : "";
      $("diag-install-hint").textContent = nativeHint + "资源与语言包需手动放入 GameSub/（v2.2.6.1 识别库 + v1.3.0 语言包），详见 docs/upstream-2.2.6.1.md。";
    }
  }

  async function refresh() {
    clearTimeout(timer);
    if (pending || !panel.open || document.hidden || !$("drawer-settings").classList.contains("open")) return;
    pending = true;
    const start = performance.now();
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 4000);
    try {
      const response = await fetch("/api/diagnostics", { cache: "no-store", signal: abort.signal });
      if (!response.ok) throw new Error();
      latest = await response.json();
      render(latest, Math.round(performance.now() - start));
    } catch {
      health.textContent = "暂时无法读取诊断数据";
      health.classList.add("warning");
    } finally {
      clearTimeout(timeout);
      pending = false;
      timer = setTimeout(refresh, 1000);
    }
  }
  panel.ontoggle = refresh;
  document.addEventListener("visibilitychange", refresh);
  new MutationObserver(() => {
    if (!$("drawer-settings").classList.contains("open")) stopPreview();
    refresh();
  }).observe($("drawer-settings"), { attributes: true, attributeFilter: ["class"] });

  for (const [id, path] of [["reconnect-audio", "/api/reconnect"], ["restart-worker", "/api/restart"]]) {
    $(id).onclick = async () => {
      $(id).disabled = true;
      settingsError();
      try {
        await postJson(path);
        if (id === "reconnect-audio") await loadDevices();
      } catch (err) {
        settingsError(err.message);
      } finally {
        $(id).disabled = false;
        refresh();
      }
    };
  }
  $("export-log").onclick = () => {
    if (!latest) return settingsError("请等待读取诊断数据");
    const link = document.createElement("a");
    link.download = "hud-diagnostics-" + Date.now() + ".json";
    link.href = URL.createObjectURL(new Blob([JSON.stringify(latest, null, 2)], { type: "application/json" }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const marker = $("sync-marker");
  const hint = marker.textContent;
  let context;
  let timers = [];
  function stopPreview() {
    timers.forEach(clearTimeout);
    timers = [];
    if (context) context.close();
    context = null;
    marker.classList.remove("lit");
    marker.textContent = hint;
    $("test-sync").textContent = "试听校准";
  }
  function step(delta) {
    stopPreview();
    patchSettings({ offset_ms: Math.max(-5000, Math.min(5000, state.settings.offset_ms + delta)) });
  }
  $("offset-later").onclick = () => step(-50);
  $("offset-earlier").onclick = () => step(50);
  $("rng-offset").addEventListener("input", stopPreview);
  $("btn-offset-zero").addEventListener("click", stopPreview);
  $("test-sync").onclick = async () => {
    if (context) return stopPreview();
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      context = ctx;
      $("test-sync").textContent = "停止试听";
      await ctx.resume();
      if (ctx !== context) return;
      const offset = state.settings.offset_ms;
      const soundAt = 450 + Math.max(0, offset);
      const flashAt = soundAt - offset;
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + soundAt / 1000;
      tone.frequency.value = 660;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.08, start + .01);
      gain.gain.linearRampToValueAtTime(0, start + .13);
      tone.connect(gain).connect(ctx.destination);
      tone.start(start);
      tone.stop(start + .14);
      marker.textContent = "准备试听 · " + ms(offset);
      timers.push(setTimeout(() => {
        marker.textContent = "♪ 同步测试";
        marker.classList.add("lit");
      }, flashAt), setTimeout(() => marker.classList.remove("lit"), flashAt + 280),
      setTimeout(stopPreview, Math.max(soundAt, flashAt) + 650));
    } catch {
      stopPreview();
      marker.textContent = "此浏览器无法播放提示音，请用游戏对白校准";
    }
  };
})();
