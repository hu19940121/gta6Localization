// Run with node --test tests/hud.test.js. Use the shipped markup for ID validation.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = name => fs.readFileSync("src/gta6_loc/static/" + name, "utf8");

function hud(preview = "") {
  let now = 0;
  const elements = new Map();
  const document = {
    getElementById: id => elements.get(id),
    querySelectorAll: () => [],
    addEventListener() {}
  };
  for (const [, id] of read("index.html").matchAll(/ id="([^"]+)"/g)) {
    assert.ok(!elements.has(id), id);
    const classes = new Set();
    elements.set(id, {
      style: { setProperty() {} }, dataset: {}, children: [], addEventListener() {},
      classList: {
        add: cls => classes.add(cls), remove: cls => classes.delete(cls),
        toggle: (cls, on) => on ? classes.add(cls) : classes.delete(cls),
        contains: cls => classes.has(cls)
      }
    });
  }
  document.body = elements.get("hud");
  const calls = [];
  const connections = [];
  const ctx = vm.createContext({
    document, URLSearchParams, performance: { now: () => now },
    location: { search: "?theme=transparent" + preview, protocol: preview ? "file:" : "http:", host: "localhost" },
    window: { innerWidth: 1920 }, MutationObserver: class { observe() {} },
    WebSocket: class {
      constructor(url) { this.url = url; connections.push(this); }
      close() { this.closed = true; }
    },
    setInterval(fn) { ctx.tick = fn; }, setTimeout() {}, clearTimeout() {},
    fetch: async (path, init) => {
      calls.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({}) };
    }
  });
  vm.runInContext(read("app.js"), ctx);
  vm.runInContext(read("diagnostics.js"), ctx);
  if (preview) return { get: document.getElementById, document, calls, connections };
  const ws = connections[0];
  ws.onopen();
  const send = msg => ws.onmessage({ data: JSON.stringify(msg) });
  send({ type: "init", caption: { source_kind: "radio", original: "Hello" } });
  return { get: document.getElementById, ws, calls, send, connections, ctx,
    advance(ms) { now += ms; ctx.tick(); } };
}

test("transparent HUD clears live captions, music and police on disconnect", () => {
  const { get, ws, send } = hud();
  assert.match(ws.url, /meter=0/);
  assert.match(get("caption-primary").innerHTML, /Hello/);
  send({ type: "music", music: { title: "Tune", instrumental: true } });
  assert.ok(get("music-zone").classList.contains("visible"));
  send({ type: "caption", caption: { source_kind: "police", original: "Calls" } });
  assert.match(get("police-radio-list").innerHTML, /Calls/);
  ws.onclose();
  assert.equal(get("police-radio-list").innerHTML, "");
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
  assert.ok(get("police-card").innerHTML);
  vm.runInContext("renderAll()", ctx);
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

test("offline preview uses each real style and never opens a service connection", () => {
  for (const name of ["classic", "coast", "cinema", "grid"]) {
    const { get, calls, document, connections } = hud("&preview=" + name);
    assert.equal(document.body.dataset.skin, name);
    assert.equal(document.body.dataset.theme, "transparent");
    assert.match(get("caption-primary").innerHTML, /海滨大道/);
    assert.equal(calls.length + connections.length, 0);
  }
});

test("live style changes preserve the transparent overlay and reset correctly", () => {
  const { send, get } = hud();
  for (const ui_style of ["coast", "grid", "cinema", "classic"]) {
    send({type:"settings", settings:{ ui_style }});
    assert.equal(get("hud").dataset.skin, ui_style);
    assert.equal(get("hud").dataset.theme, "transparent");
    assert.equal(get("caption-primary").innerHTML.includes("："), ui_style === "classic");
  }
});
