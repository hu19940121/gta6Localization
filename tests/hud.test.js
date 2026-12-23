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
      style: { setProperty() {} }, dataset: {}, children: [], addEventListener() {},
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
