// Run with node --test tests/hud.test.js. Use the shipped markup for ID validation.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = name => fs.readFileSync("src/gta6_loc/static/" + name, "utf8");

function hud(search = "?theme=transparent") {
  let now = 0;
  const elements = new Map();
  const document = {
    getElementById: id => elements.get(id),
    createElement: createNode,
    querySelectorAll: () => [],
    addEventListener() {}
  };
  function createNode() {
    const classes = new Set();
    return {
      style: { setProperty(key, value) { this[key] = value; } }, dataset: {}, children: [], addEventListener() {},
      setAttribute(name, value) { this[name] = value; },
      remove() {
        if (!this.parent) return;
        const siblings = this.parent.children;
        siblings.splice(siblings.indexOf(this), 1);
        this.parent = null;
      },
      append(node) { this.insertBefore(node, null); },
      insertBefore(node, next) {
        if (node.parent) node.remove();
        node.parent = this;
        this.children.splice(next ? this.children.indexOf(next) : this.children.length, 0, node);
      },
      classList: {
        add: cls => classes.add(cls), remove: cls => classes.delete(cls),
        toggle: (cls, on) => on ? classes.add(cls) : classes.delete(cls),
        contains: cls => classes.has(cls)
      }
    };
  }
  for (const [, id] of read("index.html").matchAll(/ id="([^"]+)"/g)) {
    assert.ok(!elements.has(id), id);
    elements.set(id, createNode());
  }
  document.body = elements.get("hud");
  const calls = [];
  const connections = [];
  const timers = new Map();
  const ctx = vm.createContext({
    document, URLSearchParams, performance: { now: () => now },
    location: { search, protocol: "http:", host: "localhost" },
    window: { innerWidth: 1920 }, MutationObserver: class { observe() {} },
    WebSocket: class {
      constructor(url) { this.url = url; connections.push(this); }
      close() { this.closed = true; }
    },
    setInterval(fn) { ctx.tick = fn; },
    setTimeout(fn, delay) { timers.set(fn, now + delay); return fn; },
    clearTimeout(id) { timers.delete(id); },
    fetch: async (path, init) => {
      calls.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({}) };
    }
  });
  vm.runInContext(read("app.js"), ctx);
  vm.runInContext(read("diagnostics.js"), ctx);
  const ws = connections[0];
  ws.onopen();
  const send = msg => ws.onmessage({ data: JSON.stringify(msg) });
  send({ type: "init", caption: { source_kind: "radio", original: "Hello" } });
  return { get: document.getElementById, ws, calls, send, connections, ctx,
    advance(ms) {
      now += ms;
      for (const [fn, at] of [...timers]) {
        if (at > now) continue;
        timers.delete(fn);
        fn();
      }
      ctx.tick();
    } };
}

test("transparent HUD clears live captions, music and police on disconnect", () => {
  const { get, ws, send } = hud();
  assert.match(ws.url, /meter=0/);
  assert.match(get("caption-primary").innerHTML, /Hello/);
  send({ type: "music", music: { title: "Tune", instrumental: true } });
  assert.ok(get("music-zone").classList.contains("visible"));
  send({ type: "caption", caption: { source_kind: "police", original: "Calls" } });
  assert.match(get("police-radio-list").children[0].innerHTML, /Calls/);
  ws.onclose();
  assert.equal(get("police-radio-list").children.length, 0);
  assert.equal(get("caption-primary").innerHTML, "");
  assert.ok(!get("music-zone").classList.contains("visible"));
});

test("heartbeat timeout clears stale display and replaces socket", () => {
  const { advance, get, connections, ws } = hud();
  advance(7000);
  assert.equal(get("caption-primary").innerHTML, "");
  assert.equal(connections.length, 2);
  assert.ok(ws.closed);
});

test("music hides NPC, later restores it and demo police card renders", () => {
  const { send, get, ctx } = hud();
  send({ type: "caption", caption: { source_kind: "npc", original: "NPC" } });
  send({ type: "music", music: { title: "Song" } });
  assert.equal(get("caption-primary").innerHTML, "");
  send({ type: "music", music: null });
  assert.match(get("caption-primary").innerHTML, /NPC/);
  get("btn-demo").onclick();
  assert.ok(get("police-card").classList.contains("visible"));
  assert.match(get("pc-details").innerHTML, /华盛顿海滩/);
  vm.runInContext("renderAll()", ctx);
});

test("demo cycles through live HUD animations and resumes the latest real caption", () => {
  const { get, send, advance, calls } = hud();
  get("demo-scene").value = "police";
  const button = get("btn-demo");
  const list = get("police-radio-list");
  send({ type: "settings", settings: { reduced_motion: true } });
  button.onclick();
  assert.equal(button.textContent, "退出演示");
  assert.ok(get("police-zone").classList.contains("demo-motion"));
  assert.equal(list.children.length, 1);
  const first = list.children[0];
  advance(2000);
  assert.equal(list.children.length, 2);
  assert.equal(list.children[1], first);
  advance(2000);
  assert.equal(list.children.length, 3);
  assert.match(get("pc-details").innerHTML, /跑车/);
  send({ type: "caption", caption: { source_kind: "police", original: "Live update" } });
  advance(3000);
  assert.ok(!list.children.includes(first));
  assert.ok(get("police-major").classList.contains("visible"));
  send({ type: "clock", clock_s: 3000 });
  advance(6000);
  send({ type: "clock", clock_s: 3006 });
  advance(2000);
  assert.ok(!get("police-major").classList.contains("visible"));
  assert.doesNotMatch(get("pc-details").innerHTML, /跑车/);
  advance(3000);
  assert.equal(list.children.length, 1);
  assert.equal(list.children[0].innerHTML, first.innerHTML);
  assert.notEqual(list.children[0], first);
  send({ type: "clock", clock_s: 3011 });
  advance(3000);
  button.onclick();
  assert.equal(list.children.length, 1);
  assert.match(list.children[0].innerHTML, /Live update/);
  assert.ok(!get("police-zone").classList.contains("demo-motion"));
  assert.ok(get("hud").classList.contains("reduced-motion"));
  button.onclick();
  assert.equal(list.children.length, 1);
  assert.equal(list.children[0].innerHTML, first.innerHTML);
  assert.deepEqual(calls, []);
});

test("TV demo starts from the URL and continues without a server connection", () => {
  const { get, ws, advance } = hud("?theme=transparent&demo=1");
  assert.equal(get("police-radio-list").children.length, 1);
  ws.onclose();
  advance(4000);
  assert.equal(get("police-radio-list").children.length, 3);
  get("btn-demo").onclick();
  assert.equal(get("police-radio-list").children.length, 0);
});

test("police keeps utterances stable across inserts, updates, language and position changes", () => {
  const { send, get } = hud();
  const list = get("police-radio-list");
  const cue = n => ({ source_kind: "police", audio_id: "clip", presentation_id: String(n),
    original: "Line " + n, translation: "播报" + n, speaker_role: "officer" });
  const show = (...channels) => send({ type: "caption", caption: { channels } });
  show(cue(1));
  const first = list.children[0];
  show(cue(2), cue(1));
  assert.equal(list.children[1], first);
  const second = list.children[0];
  show(cue(3), { ...cue(2), valid_until_us: 999 }, cue(1));
  assert.equal(list.children[1], second);
  assert.equal(list.children[2], first);
  show(cue(3), { ...cue(2), translation: "<更新>" });
  assert.equal(list.children.length, 2);
  assert.equal(list.children[1], second);
  assert.match(second.innerHTML, /&lt;更新&gt;/);
  send({ type: "settings", settings: { display_mode: "source", police_radio_position: "bottomRight" } });
  assert.equal(list.dataset.detached, "bottomRight");
  assert.equal(list.children[1], second);
  assert.doesNotMatch(second.innerHTML, /更新/);
  send({ type: "settings", settings: { police_enabled: false } });
  assert.equal(list.children.length, 0);
});

test("expired lines fade outside the active list, with immediate cleanup on clear or reduced motion", () => {
  const { send, get, ctx } = hud();
  const list = get("police-radio-list");
  const zone = get("police-zone");
  const createNode = ctx.document.createElement;
  ctx.getComputedStyle = () => ({ opacity: "1" });
  list.animate = function(frames) {
    this.motion = { frames, cancel() { this.cancelled = true; } };
    return this.motion;
  };
  ctx.document.createElement = () => ({
    ...createNode(), animate: list.animate,
    getBoundingClientRect: () => ({ left: 20, top: 35, width: 420 })
  });
  const show = original => send({ type: "caption", caption: { source_kind: "police", original } });
  show("First");
  const first = list.children[0];
  assert.ok(first.classList.contains("receiving"));
  show("Second");
  assert.equal(list.children.length, 1);
  assert.equal(zone.children[0], first);
  assert.equal(first["aria-hidden"], "true");
  assert.equal(first.motion.frames[1].opacity, 0);
  first.motion.onfinish();
  assert.equal(zone.children.length, 0);
  const second = list.children[0];
  send({ type: "caption", caption: null });
  assert.equal(zone.children[0], second);
  send({ type: "clear" });
  assert.ok(second.motion.cancelled);
  assert.equal(zone.children.length, 0);
  send({ type: "settings", settings: { reduced_motion: true } });
  show("Third");
  assert.ok(!list.children[0].classList.contains("receiving"));
  send({ type: "caption", caption: null });
  assert.equal(zone.children.length, 0);
});

test("police status and event countdown update without disturbing speech or stale details", () => {
  const { get, send } = hud();
  send({ type: "caption", caption: { source_kind: "police", original: "Radio" } });
  const line = get("police-radio-list").children[0];
  send({ type: "police", clock_s: 100, status: {
    visual: { state: "lost", updatedAt: 100 },
    location: { place: "位置", updatedAt: 100 },
    majorEvent: { label: "事件", updatedAt: 100 }
  } });
  const details = get("pc-details").innerHTML;
  assert.match(details, /位置/);
  assert.equal(get("pm-label").textContent, "事件");
  send({ type: "clock", clock_s: 105 });
  assert.equal(get("pc-details").innerHTML, details);
  assert.equal(get("pc-age").textContent, "5秒前");
  assert.ok(get("police-major").classList.contains("visible"));
  send({ type: "clock", clock_s: 107 });
  assert.equal(get("pm-label").textContent, "");
  assert.ok(!get("police-major").classList.contains("visible"));
  assert.equal(get("police-radio-list").children[0], line);
  send({ type: "settings", settings: { police_display_mode: 0 } });
  assert.equal(get("pc-details").innerHTML, "");
  assert.equal(get("police-radio-list").children[0], line);
  send({ type: "clear" });
  assert.equal(get("police-radio-list").children.length, 0);
});

test("HDMI status follows transport, signal and device changes", () => {
  const { get, send } = hud("");
  const hdmi = { ip: "192.168.1.8", port: 18765, connected: false };
  send({ type: "device_changed", device_index: -2, device_name: "电视 HDMI", hdmi });
  assert.equal(get("status-label").textContent, "等待电视取音");
  assert.match(get("hdmi-help").textContent, /192\.168\.1\.8/);
  send({ type: "heartbeat", hdmi: { ...hdmi, connected: true, raw_dbfs: -120 } });
  assert.equal(get("status-label").textContent, "HDMI 暂无声音");
  send({ type: "heartbeat", hdmi: { ...hdmi, connected: true, raw_dbfs: -49, gain_db: 24 } });
  assert.match(get("hdmi-help").textContent, /-49 dBFS/);
  send({ type: "device_changed", device_index: 0, device_name: "local" });
  assert.doesNotMatch(get("hdmi-help").textContent, /192\.168\.1\.8/);
});

test("calibration steps are signed and serialized", async () => {
  const { calls, get, ctx } = hud();
  get("offset-earlier").onclick();
  get("offset-earlier").onclick();
  get("offset-later").onclick();
  await vm.runInContext("settingsPending", ctx);
  assert.deepEqual(calls.map(p => p.offset_ms), [50, 100, 50]);
});

test("diagnostic panel displays live metrics and channel configuration", async () => {
  const { get, ctx } = hud();
  ctx.AbortController = AbortController;
  ctx.fetch = async () => ({ ok: true, json: async () => ({
    recognition: { profile: "balanced", channels: { npc: { processed: 8, replaced: 1, extra: 3 } } },
    resources: { message: "Ready" }, profiles: [{ id: "npc", interval_ms: 500, warmup_ms: 1500 }],
    format: { sample_rate: 48000, channels: 2 }, queue_ms: 11, clients: 2, uptime_s: 90
  }) });
  get("drawer-settings").classList.add("open");
  get("diagnostics").open = true;
  await get("diagnostics").ontoggle();
  assert.match(get("diag-stats").innerHTML, /48000 Hz/);
  assert.match(get("diag-stats").innerHTML, /11 ms/);
  assert.match(get("diag-channels").innerHTML, /500 ms . 1500 ms/);
  assert.equal(get("diag-health").textContent, "Ready");
  assert.match(get("diag-scans").innerHTML, /8 . 1 . 3/);
  assert.match(get("diag-matches").textContent, /均衡/);
});

test("profile hints follow server settings independently from NPC mode", () => {
  const { send, get } = hud();
  send({ type: "settings", settings: { recognition_profile: "fast", npc_mode: "completion" } });
  assert.match(get("profile-hint").textContent, /125 ms/);
  send({ type: "settings", settings: { recognition_profile: "balanced" } });
  assert.match(get("profile-hint").textContent, /250 ms/);
});

test("story song mission lyrics render cinematic mode, song 03 vertical Chinese and obstacle avoidance", () => {
  const { send, get } = hud();
  send({
    type: "music",
    music: {
      visible: true,
      audio_id: "mission:03",
      lyrics_source: "mission",
      title: "Story",
      artist: "Artist",
      current_index: 0,
      cues: [{ index: 0, start_seconds: 0, end_seconds: 5, original: "Night falls", translation: "夜幕降临" }]
    }
  });
  assert.ok(!get("music-zone").classList.contains("visible"));
  assert.ok(get("mission-lyric-zone").classList.contains("visible"));
  assert.equal(get("mission-lyric-zone").dataset.songKey, "03");
  assert.ok(get("mission-lyric-box").classList.contains("vertical"));
  assert.equal(get("mission-lyric-primary").textContent, "夜\n幕\n降\n临");
  assert.equal(get("mission-lyric-original").textContent, "Night falls");

  // Condensed song 12 uppercases English original
  send({
    type: "music",
    music: {
      visible: true,
      audio_id: "mission:12a",
      lyrics_source: "mission",
      current_index: 0,
      cues: [{ index: 0, start_seconds: 0, end_seconds: 5, original: "drive fast", translation: "疾驰" }]
    }
  });
  assert.equal(get("mission-lyric-zone").dataset.songKey, "12");
  assert.ok(!get("mission-lyric-box").classList.contains("vertical"));
  assert.equal(get("mission-lyric-original").textContent, "DRIVE FAST");

  // Clearing mission music hides cinematic layer
  send({ type: "music", music: null });
  assert.ok(!get("mission-lyric-zone").classList.contains("visible"));
});

test("radio interlude centers dim next lyric and bottom layout yields to bottom radio speech", () => {
  const { send, get } = hud();
  send({ type: "caption", caption: null });
  send({
    type: "music",
    music: {
      visible: true,
      audio_id: "radio-song",
      title: "Interlude Track",
      artist: "Band",
      current_index: -1,
      position_seconds: 5,
      cues: [
        { index: 0, start_seconds: 0, end_seconds: 3, original: "Past", translation: "上一句" },
        { index: 1, start_seconds: 8, end_seconds: 12, original: "Next", translation: "下一句" },
        { index: 2, start_seconds: 13, end_seconds: 16, original: "After", translation: "再下一句" }
      ]
    }
  });
  assert.ok(get("music-zone").classList.contains("visible"));
  assert.match(get("lyrics-lines").innerHTML, /lyric-item center-dim[\s\S]*下一句/);
  assert.doesNotMatch(get("lyrics-lines").innerHTML, /lyric-item current/);

  // Bottom lyrics temporarily yield when bottom radio caption is present, then resume
  send({ type: "settings", settings: { music_position: "bottom", music_scale: 137 } });
  assert.equal(get("music-zone").dataset.pos, "bottom");
  assert.equal(get("hud").style["--music-scale"], "1.37");
  assert.ok(!get("music-zone").classList.contains("preempted"));
  send({ type: "caption", caption: { source_kind: "radio", original: "DJ", translation: "电台插播" } });
  assert.ok(get("music-zone").classList.contains("preempted"));
  send({ type: "caption", caption: null });
  assert.ok(!get("music-zone").classList.contains("preempted"));
});

test("police support notice holds 2s before handing off to status board and resets on idle_timeout", () => {
  const { send, get, advance } = hud();
  send({
    type: "police",
    clock_s: 100,
    status: {
      visual: { state: "visual", updatedAt: 100 },
      deployments: [{ unit: "路障", unitId: "roadblock", stage: "on_scene", updatedAt: 100 }]
    }
  });
  assert.equal(get("police-card").dataset.wanted, "pursuit");
  assert.ok(get("police-major").classList.contains("visible"));
  assert.equal(get("police-major").dataset.kind, "support");
  assert.equal(get("pm-label").textContent, "路障已设置");
  assert.doesNotMatch(get("pc-details").innerHTML, /路障已设置/);

  // After 2s handoff, notice collapses and deployment moves onto the status board
  advance(2100);
  assert.ok(!get("police-major").classList.contains("visible"));
  assert.match(get("pc-details").innerHTML, /路障已设置/);

  // Backend idle_timeout clears police state cleanly
  send({ type: "police", clock_s: 225, status: null, reason: "idle_timeout" });
  assert.ok(!get("police-card").classList.contains("visible"));
  assert.equal(get("pc-details").innerHTML, "");
});

test("per-channel display modes and NPC styling work independently from global mode", () => {
  const { send, get } = hud();
  send({
    type: "settings",
    settings: {
      display_mode: "zh",
      npc_display_mode: "bilingual",
      police_language_mode: "source",
      police_radio_scale: 118,
      police_radio_position: "aboveMinimap"
    }
  });
  assert.equal(get("hud").style["--police-radio-scale"], "1.18");
  assert.equal(get("police-radio-list").dataset.detached, "aboveMinimap");

  send({ type: "caption", caption: { source_kind: "npc", original: "Watch it!", translation: "小心点！" } });
  assert.equal(get("caption-zone").dataset.kind, "npc");
  assert.match(get("caption-primary").innerHTML, /路人：.*小心点！/);
  assert.equal(get("caption-secondary").textContent, "Watch it!");

  send({ type: "caption", caption: { source_kind: "radio", original: "Radio EN", translation: "电台中文" } });
  assert.equal(get("caption-zone").dataset.kind, "radio");
  assert.match(get("caption-primary").innerHTML, /电台中文/);
  assert.equal(get("caption-secondary").textContent, "");

  send({ type: "caption", caption: { source_kind: "police", original: "Suspect fled", translation: "嫌犯逃逸", speaker_role: "officer" } });
  assert.match(get("police-radio-list").children[0].innerHTML, /Suspect fled/);
  assert.doesNotMatch(get("police-radio-list").children[0].innerHTML, /嫌犯逃逸/);
});

test("diagnostics renders native fallback status, languages and setup warnings", async () => {
  const { get, ctx } = hud();
  ctx.AbortController = AbortController;
  ctx.fetch = async () => ({
    ok: true,
    json: async () => ({
      version: "0.5.0",
      recognition: { profile: "precision", channels: {} },
      resources: { message: "Ready" },
      native: { loaded: true, fallback_active: true, error: "旧版 DLL 已降级" },
      languages: [{ locale: "zh-Hans", resources: ["radio", "music", "npc", "police_unified"] }],
      setup_warnings: ["缺少语言包测试警告"],
      profiles: [],
      format: { sample_rate: 48000, channels: 2 },
      queue_ms: 5,
      clients: 1,
      uptime_s: 12
    })
  });
  get("drawer-settings").classList.add("open");
  get("diagnostics").open = true;
  await get("diagnostics").ontoggle();
  assert.match(get("diag-stats").innerHTML, /旧版 DLL/);
  assert.match(get("diag-stats").innerHTML, /zh-Hans\(4\)/);
  assert.match(get("diag-health").textContent, /缺少语言包测试警告/);
});

test("all demo scenes loop, including interlude and all 17 cinematic styles", () => {
  const { get, send, advance, calls, ctx } = hud("?demo=1");
  send({ type: "settings", settings: { music_enabled: false, npc_enabled: false, police_enabled: false } });
  assert.equal(get("police-card").dataset.wanted, "reported");
  advance(5000);
  assert.equal(get("pm-tag").textContent, "支援动态");
  assert.equal(get("police-card").dataset.wanted, "pursuit");
  advance(5000);
  assert.equal(get("police-card").dataset.wanted, "visual_lost");
  advance(8000);
  assert.equal(get("caption-zone").dataset.kind, "radio");
  advance(9000);
  assert.equal(get("caption-zone").dataset.kind, "npc");
  advance(9000);
  assert.ok(get("music-zone").classList.contains("visible"));
  advance(1000);
  const first = get("lyrics-lines").innerHTML;
  advance(3000);
  assert.notEqual(first, get("lyrics-lines").innerHTML);
  advance(3000);
  assert.match(get("lyrics-lines").innerHTML, /center-dim/);
  advance(9000);
  for (let i = 1; i <= 17; i++) {
    assert.equal(get("mission-lyric-zone").dataset.songKey, String(i).padStart(2, "0"));
    assert.ok(get("mission-lyric-zone").classList.contains("visible"));
    assert.equal(get("mission-lyric-box").classList.contains("vertical"), i === 3);
    advance(3000);
  }
  assert.equal(get("police-card").dataset.wanted, "reported");
  assert.ok(!get("mission-lyric-zone").classList.contains("visible"));
  get("btn-demo").onclick();
  assert.equal(vm.runInContext("state.settings.music_enabled", ctx), false);
  assert.ok(!get("music-zone").classList.contains("visible"));
  assert.deepEqual(calls, []);
});

test("TV scene URL, local scene switching and both remote controls", async () => {
  const { get, advance, calls } = hud("?theme=transparent&demo=1&scene=npc");
  assert.equal(get("caption-zone").dataset.kind, "npc");
  advance(18000);
  assert.equal(get("caption-zone").dataset.kind, "npc");
  get("demo-scene").value = "mission";
  get("demo-scene").onchange();
  assert.equal(get("mission-lyric-zone").dataset.songKey, "01");
  for (const prefix of ["mc", "btn"]) {
    get(prefix + "-tv-scene").value = "music";
    await get(prefix + "-tv-demo").onclick();
    assert.equal(calls.at(-1).scene, "music");
    assert.equal(calls.at(-1).action, "demo");
    await get(prefix + "-tv-start").onclick();
    assert.equal(calls.at(-1).action, "start");
    assert.ok(!("scene" in calls.at(-1)));
  }
});

test("six font sliders preview independently, coalesce drag updates and reset", async () => {
  const { get, ctx, send, calls } = hud();
  const control = key => vm.runInContext('fontControls.get("' + key + '")', ctx);
  const { slider, reset } = control("npc_scale");
  assert.equal(get("font-rows").children.length, 3);
  assert.equal(slider.min, "50");
  assert.equal(slider.max, "200");
  send({ type: "settings", settings: { radio_scale: 112, police_card_scale: 118 } });
  for (const value of ["116", "140", "167"]) {
    slider.value = value;
    slider.oninput();
  }
  assert.equal(calls.length, 0);
  assert.equal(reset.textContent, "167%");
  assert.equal(get("hud").style["--npc-scale"], "1.67");
  assert.equal(get("hud").style["--radio-scale"], "1.12");
  send({ type: "settings", settings: { npc_scale: 110 } });
  assert.equal(slider.value, "167");
  await slider.onchange();
  assert.deepEqual(calls, [{ npc_scale: 167 }]);
  await reset.onclick();
  assert.equal(slider.value, "100");
  assert.equal(control("police_card_scale").slider.value, "118");
  await get("reset-fonts").onclick();
  assert.deepEqual(calls.at(-1), { radio_scale: 100, npc_scale: 100, music_scale: 100,
    mission_scale: 100, police_radio_scale: 100, police_card_scale: 100 });
});

test("vertical story lyric font and line spacing scale independently from radio lyrics", () => {
  const { send, get } = hud();
  send({ type: "music", music: { lyrics_source: "mission", audio_id: "mission:03",
    current_index: 0, cues: [{ index: 0, translation: "月光" }] } });
  const style = get("mission-lyric-primary").style;
  const size = parseFloat(style.fontSize);
  send({ type: "settings", settings: { mission_scale: 150, music_scale: 75 } });
  assert.equal(parseFloat(style.fontSize), size * 1.5);
  assert.equal(style.lineHeight, "61.5px");
  assert.equal(get("hud").style["--music-scale"], "0.75");
});

test("TV NPC captions use shadow outlines and keep their independent scale", () => {
  const css = read("hud.css");
  const rules = [...css.matchAll(/([^{}]*#caption-zone[^{}]*)\{([^{}]*)\}/g)];
  const primary = rules.filter(([_, selector]) => selector.includes('[data-kind="npc"] .caption-primary'));
  assert.equal(primary.length, 1);
  assert.match(primary[0][2], /-webkit-text-stroke:\s*0;/);
  assert.match(primary[0][2], /text-shadow:\s*var\(/);
  assert.doesNotMatch(css, /#caption-zone\[data-kind="npc"\] .caption-secondary\s*\{[^}]*text-shadow:\s*none/);
  const scales = rules.filter(([_, selector, body]) => body.includes("--caption-scale:"));
  assert.equal(scales.length, 2);
  assert.match(scales[1][2], /--caption-scale:\s*var\(--npc-scale\)/);
});

test("mission lyrics stay right aligned above native dialogue and move above police", () => {
  const { ctx, get, advance } = hud("?demo=1&scene=mission");
  for (let i = 1; i <= 17; ++i) {
    const style = get("mission-lyric-box").style;
    assert.equal(style.textAlign, "right");
    assert.equal(parseFloat(style.left) + parseFloat(style.width), i === 3 ? 1771 : 1790);
    advance(3000);
  }
  const place = vm.runInContext("placeMissionLyric", ctx);
  const normal = place(460, 100, 20, false, []);
  assert.ok(normal.y + normal.height <= 1080 * .748);
  const shifted = place(460, 100, 20, false, [{ x: 1500, y: 560, width: 350, height: 420 }]);
  assert.equal(shifted.y + shifted.height, 552);
  assert.equal(place(460, 100, 20, false, [{ x: 1500, y: 60, width: 350, height: 900 }]), null);
});
