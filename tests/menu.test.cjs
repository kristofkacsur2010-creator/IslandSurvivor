/* Headless menu/gameplay test: loads index.html in a DOM, executes the real
   bundled game, clicks the menu buttons and checks the game state. */
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const results = [];
function check(name, fn) {
  try {
    const detail = fn();
    results.push({ name, ok: true, detail: detail === undefined ? "" : String(detail) });
  } catch (err) {
    results.push({ name, ok: false, detail: err.message });
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function makeWindow() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
    .replace(/<script[\s\S]*?<\/script>/g, "");
  const dom = new JSDOM(html, { url: "http://localhost:3000/", pretendToBeVisual: true, runScripts: "outside-only" });
  const { window } = dom;

  const noop = () => {};
  const gradient = { addColorStop: noop };
  window.HTMLCanvasElement.prototype.getContext = function () {
    const target = {
      canvas: this,
      measureText: () => ({ width: 10 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    };
    return new Proxy(target, {
      get: (t, k) => (k in t ? t[k] : noop),
      set: () => true,
    });
  };
  window.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
  window.Image = class Image {
    constructor() { this.complete = false; this.naturalWidth = 0; }
    set src(v) { this._src = v; }
    get src() { return this._src; }
  };
  window.matchMedia = () => ({ matches: false, addEventListener: noop, removeEventListener: noop });
  window.AudioContext = class AudioContext {
    constructor() { this.state = "running"; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
    createGain() { return { gain: { value: 0, setValueAtTime: noop, linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop, setTargetAtTime: noop }, connect: noop }; }
    createBiquadFilter() { return { type: "", frequency: { value: 0, setValueAtTime: noop, exponentialRampToValueAtTime: noop }, Q: { value: 0 }, connect: noop }; }
    createOscillator() { return { type: "", frequency: { value: 0, setValueAtTime: noop, exponentialRampToValueAtTime: noop }, detune: { setValueAtTime: noop }, connect: noop, start: noop, stop: noop }; }
    createBuffer() { return { getChannelData: () => new Float32Array(64) }; }
    createBufferSource() { return { buffer: null, loop: false, playbackRate: { value: 1 }, connect: noop, start: noop, stop: noop }; }
    resume() {}
  };
  // track how many animation frames are simultaneously scheduled
  const pending = new Set();
  let nextId = 1;
  window.requestAnimationFrame = (cb) => {
    const id = nextId++;
    const t = setTimeout(() => { pending.delete(id); cb(window.performance.now() + 16); }, 16);
    pending.add(id);
    window.__frameTimers = window.__frameTimers || new Map();
    window.__frameTimers.set(id, t);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    pending.delete(id);
    if (window.__frameTimers && window.__frameTimers.has(id)) clearTimeout(window.__frameTimers.get(id));
  };
  window.__pendingFrames = pending;
  window.__consoleErrors = [];
  window.console.error = (...args) => { window.__consoleErrors.push(args.map(String).join(" ")); };

  return window;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* The game boots on DOMContentLoaded, which jsdom fires asynchronously,
   so give it a moment to attach window.__islandGame. */
async function bootGame(window) {
  const bundle = fs.readFileSync(path.join(ROOT, "js/game.bundle.js"), "utf8");
  window.eval(bundle);
  for (let i = 0; i < 50 && !window.__islandBooted; i++) await wait(20);
  await wait(60);
}

(async () => {
  const window = makeWindow();
  const { document } = window;
  await bootGame(window);

  check("boot attaches game and UI to window", () => {
    assert(window.__islandGame, "window.__islandGame missing");
    assert(window.__islandUI, "window.__islandUI missing");
    assert(window.__islandBooted === true, "boot flag not set");
    return `mode=${window.__islandGame.mode}`;
  });

  check("menu is visible and game starts in MENU state", () => {
    const g = window.__islandGame;
    assert(g.mode === "menu", `expected menu, got ${g.mode}`);
    assert(!document.getElementById("menu-screen").classList.contains("hidden"), "menu hidden");
    assert(document.getElementById("hud").classList.contains("hidden"), "HUD visible in menu");
  });

  check("Continue is disabled without a save", () => {
    const btn = document.getElementById("btn-continue");
    assert(btn, "continue button missing");
    assert(btn.disabled === true, "continue should be disabled with no save");
  });

  check("canvas is initialised to 480x270", () => {
    const c = document.getElementById("game");
    assert(c.width === 480 && c.height === 270, `canvas is ${c.width}x${c.height}`);
  });

  check("New Game click enters PLAYING with a live world", () => {
    document.getElementById("btn-play").click();
    const g = window.__islandGame;
    assert(g.mode === "playing", `mode after click: ${g.mode}`);
    assert(g.world && g.world.objects.length > 100, "world resources missing");
    assert(g.world.terrain, "terrain canvas not painted");
    assert(g.player && g.player.hp > 0, "player not created");
    assert(Number.isFinite(g.camera.x) && Number.isFinite(g.camera.y), "camera not positioned");
    assert(g.enemies.length > 0, "no creatures spawned");
    assert(!document.getElementById("menu-screen").classList.contains("hidden") === false, "menu still visible");
    assert(!document.getElementById("hud").classList.contains("hidden"), "HUD not shown");
    return `objects=${g.world.objects.length} enemies=${g.enemies.length} spawn=(${Math.round(g.player.x)},${Math.round(g.player.y)})`;
  });

  check("game loop runs once and advances simulation", () => {
    const g = window.__islandGame;
    assert(g.loopStarted === true, "loop not started");
    assert(window.__pendingFrames.size <= 1, `multiple rAF chains: ${window.__pendingFrames.size}`);
    return `pendingFrames=${window.__pendingFrames.size}`;
  });

  await wait(400);

  check("simulation ticks and player can move", () => {
    const g = window.__islandGame;
    const before = { x: g.player.x, y: g.player.y, elapsed: g.elapsed };
    g.keys.add("d");
    const t0 = Date.now();
    while (Date.now() - t0 < 120) {
      g.update(0.016);
    }
    g.keys.delete("d");
    const movedX = g.player.x - before.x;
    assert(g.elapsed > before.elapsed, "elapsed time not advancing");
    assert(movedX > 0.5, `player did not move right (${movedX.toFixed(2)})`);
    return `dx=${movedX.toFixed(1)}`;
  });

  check("crafting menu opens and can craft with resources", () => {
    const g = window.__islandGame;
    document.getElementById("btn-craft").click();
    assert(!document.getElementById("crafting-modal").classList.contains("hidden"), "crafting modal did not open");
    assert(document.querySelectorAll("#craft-grid .recipe").length > 0, "no recipes rendered");
    g.inv.wood = 9; g.inv.stone = 9; g.inv.fiber = 9;
    g.craft("axe");
    assert(g.crafted.axe === true, "axe was not crafted");
    assert(g.equipped === "axe", "axe not equipped");
    document.getElementById("btn-craft").click();
    assert(document.getElementById("crafting-modal").classList.contains("hidden"), "crafting modal did not close");
  });

  check("inventory opens and lists items", () => {
    const g = window.__islandGame;
    document.getElementById("btn-bag").click();
    assert(!document.getElementById("inventory-modal").classList.contains("hidden"), "inventory did not open");
    assert(document.querySelectorAll("#inv-grid .inv-item").length > 0, "inventory grid empty");
    document.getElementById("btn-bag").click();
    return `items=${g.getInventoryList().length}`;
  });

  check("pause and resume work", () => {
    const g = window.__islandGame;
    g.pauseGame();
    assert(g.mode === "paused", "not paused");
    g.resumeGame();
    assert(g.mode === "playing", "did not resume");
  });

  check("manual save writes a restorable payload", () => {
    const g = window.__islandGame;
    g.inv.stone = 12;
    g.day = 3;
    g.clock = 0.4;
    const ok = g.saveGame(true);
    assert(ok, "saveGame returned false");
    const raw = window.localStorage.getItem("island-survivor.save.v1");
    assert(raw, "no save in localStorage");
    const data = JSON.parse(raw);
    assert(data.player && data.seed, "save payload incomplete");
    assert(data.inv.stone === 12, "inventory not saved");
    return `bytes=${raw.length}`;
  });

  check("Continue loads saved game from localStorage", () => {
    const g = window.__islandGame;
    g.enterMenu();
    const ui = window.__islandUI;
    ui.renderMenu(g.meta, true);
    const btn = document.getElementById("btn-continue");
    assert(btn.disabled === false, "continue still disabled with a save");
    btn.click();
    assert(g.mode === "playing", `mode after continue: ${g.mode}`);
    assert(!document.getElementById("menu-screen").classList.contains("hidden") === false, "menu still visible after continue");
    assert(g.inv.stone === 12, `inventory not restored (${g.inv.stone})`);
    assert(g.day === 3, `day not restored (${g.day})`);
    assert(g.world && g.player, "world/player missing after load");
    return `day=${g.day} stone=${g.inv.stone}`;
  });

  const w2 = makeWindow();
  // copy the save across as a real reload would
  w2.localStorage.setItem("island-survivor.save.v1", window.localStorage.getItem("island-survivor.save.v1"));
  await bootGame(w2);

  check("save survives a full page reload and Continue works", () => {
    const g2 = w2.__islandGame;
    const btn = w2.document.getElementById("btn-continue");
    assert(btn.disabled === false, "continue disabled after reload");
    btn.click();
    assert(g2.mode === "playing", `mode after reload continue: ${g2.mode}`);
    assert(g2.inv.stone === 12, "state not restored after reload");
    assert(g2.day === 3, "day not restored after reload");
    return `day=${g2.day}`;
  });

  check("no console errors during the session", () => {
    assert(window.__consoleErrors.length === 0, window.__consoleErrors.slice(0, 3).join(" | "));
  });

  const failed = results.filter((r) => !r.ok);
  fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
  fs.writeFileSync(
    path.join(ROOT, "test-results/menu-report.json"),
    JSON.stringify({ ranAt: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2),
  );
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  — " + r.detail : ""}`);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})();
