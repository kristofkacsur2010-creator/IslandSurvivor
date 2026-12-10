/* Release checks: version number/display, storage fallback, standalone build. */
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const results = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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

function stubs(window, { blockStorage = false } = {}) {
  const noop = () => {};
  const gradient = { addColorStop: noop };
  window.HTMLCanvasElement.prototype.getContext = function () {
    const target = { canvas: this, measureText: () => ({ width: 10 }), createLinearGradient: () => gradient, createRadialGradient: () => gradient };
    return new Proxy(target, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });
  };
  window.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
  window.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; } set src(v) { this._src = v; } get src() { return this._src; } };
  window.matchMedia = () => ({ matches: false, addEventListener: noop, removeEventListener: noop });
  window.AudioContext = class {
    constructor() { this.state = "running"; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; }
    createGain() { return { gain: { value: 0, setValueAtTime: noop, linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop, setTargetAtTime: noop }, connect: noop }; }
    createBiquadFilter() { return { type: "", frequency: { value: 0, setValueAtTime: noop, exponentialRampToValueAtTime: noop }, Q: { value: 0 }, connect: noop }; }
    createOscillator() { return { type: "", frequency: { value: 0, setValueAtTime: noop, exponentialRampToValueAtTime: noop }, detune: { setValueAtTime: noop }, connect: noop, start: noop, stop: noop }; }
    createBuffer() { return { getChannelData: () => new Float32Array(64) }; }
    createBufferSource() { return { buffer: null, loop: false, playbackRate: { value: 1 }, connect: noop, start: noop, stop: noop }; }
    resume() {}
  };
  window.requestAnimationFrame = (cb) => setTimeout(() => cb(window.performance.now() + 16), 16);
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  window.__errors = [];
  window.console.error = (...a) => window.__errors.push(a.map(String).join(" "));
  window.console.warn = () => {};
  if (blockStorage) {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() { throw new Error("SecurityError: storage blocked"); },
    });
  }
}

function htmlPage() {
  return fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
}

function bootBundle(window) {
  window.eval(fs.readFileSync(path.join(ROOT, "js/game.bundle.js"), "utf8"));
}

// Boot happens on DOMContentLoaded, which jsdom fires asynchronously.
async function bootBundleAsync(window) {
  bootBundle(window);
  for (let i = 0; i < 40 && !window.__islandBooted; i++) await wait(20);
  await wait(60);
}

(async () => {
  const configSrc = fs.readFileSync(path.join(ROOT, "js/config.js"), "utf8");
  const versionMatch = /export const VERSION = "([^"]+)";/.exec(configSrc);

  check("VERSION is defined once, in js/config.js", () => {
    assert(versionMatch, "no VERSION constant found");
    const uses = fs
      .readdirSync(path.join(ROOT, "js"))
      .filter((f) => f.endsWith(".js") && f !== "game.bundle.js")
      .filter((f) => /(?:const|let|var)\s+VERSION\s*=/.test(fs.readFileSync(path.join(ROOT, "js", f), "utf8")));
    assert(uses.length === 1, `VERSION declared in ${uses.join(", ")}`);
    return `VERSION=${versionMatch[1]} in js/config.js`;
  });

  check("version format is 0.01v and never decreases", () => {
    const v = versionMatch[1];
    assert(/^\d+\.\d{2}v$/.test(v), `bad format: ${v}`);
    const [maj, min] = v.replace(/v$/, "").split(".").map(Number);
    assert(maj > 0 || min >= 1, "version was reset");
    const changelog = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");
    assert(changelog.includes(`Current version: **${v}**`), "CHANGELOG header out of sync");
    const released = changelog.replace(/<!--[\s\S]*?-->/g, "");
    const entries = [...released.matchAll(/^## (\d+)\.(\d{2})v/gm)].map((m) => Number(m[1]) * 100 + Number(m[2]));
    assert(entries.length >= 1, "no changelog entries");
    for (let i = 1; i < entries.length; i++) {
      assert(entries[i] <= entries[i - 1], "changelog versions are not descending");
    }
    const newest = entries[0];
    assert(newest === maj * 100 + min, "newest changelog entry does not match VERSION");
    return `${v}, ${entries.length} entry(ies)`;
  });

  // ---- dev build: version display + gameplay ----
  const window = new JSDOM(htmlPage(), { url: "http://localhost:3000/", pretendToBeVisual: true, runScripts: "outside-only" }).window;
  stubs(window);
  await bootBundleAsync(window);
  const doc = window.document;
  const g = window.__islandGame;

  check("dev build boots and shows the version in the menu", () => {
    assert(g, "game did not boot :: " + (window.__errors || []).join(" | ") + " :: fatal=" + (doc.getElementById("fatal-detail") || {}).textContent);
    const el = doc.getElementById("menu-version");
    assert(el, "menu version element missing");
    assert(el.textContent.trim() === versionMatch[1], `menu shows "${el.textContent}"`);
    assert(doc.title.includes(versionMatch[1]), `title is "${doc.title}"`);
    return el.textContent.trim();
  });

  check("pause menu and settings show the same version", () => {
    doc.getElementById("btn-play").click();
    assert(g.mode === "playing", `mode=${g.mode}`);
    g.pauseGame();
    assert(doc.getElementById("pause-version").textContent.trim() === versionMatch[1], "pause version wrong");
    doc.getElementById("btn-pause-settings").click();
    assert(doc.getElementById("settings-version").textContent.trim() === versionMatch[1], "settings version wrong");
    doc.querySelector('#settings-modal [data-close="settings"]').click();
    g.resumeGame();
    return "pause + settings match";
  });

  check("starting a new game does not change the version", () => {
    const before = doc.getElementById("menu-version").textContent;
    g.startNewGame();
    assert(doc.getElementById("menu-version").textContent === before, "version changed on new game");
    assert(g.player && g.world, "new game did not create a world");
    return before;
  });

  check("saves record appVersion and reload with it intact", () => {
    g.inv.stone = 7;
    assert(g.saveGame(true), "save failed");
    const raw = window.localStorage.getItem("island-survivor.save.v1");
    const data = JSON.parse(raw);
    assert(data.appVersion === versionMatch[1], `appVersion=${data.appVersion}`);
    assert(data.version === 1, "save format version changed");
    g.enterMenu();
    window.__islandUI.renderMenu(g.meta, true);
    doc.getElementById("btn-continue").click();
    assert(g.mode === "playing", "continue failed");
    assert(g.inv.stone === 7, "inventory not restored");
    return `appVersion=${data.appVersion}`;
  });

  // ---- blocked storage (some Chromium file:// setups) ----
  const blockedWin = new JSDOM(htmlPage(), { url: "http://localhost:3000/", pretendToBeVisual: true, runScripts: "outside-only" }).window;
  stubs(blockedWin, { blockStorage: true });
  await bootBundleAsync(blockedWin);
  const bg = blockedWin.__islandGame;

  check("game still boots and plays when localStorage throws", () => {
    assert(bg, "game failed to boot without storage");
    blockedWin.document.getElementById("btn-play").click();
    assert(bg.mode === "playing", `mode=${bg.mode}`);
    assert(bg.player && bg.world, "world missing");
    const saved = bg.saveGame(true);
    assert(saved === true, "saveGame failed");
    const inMemory = bg.getSave();
    assert(inMemory && inMemory.player, "save not readable from memory fallback");
    assert(inMemory.appVersion === versionMatch[1], "fallback save missing appVersion");
    return "in-memory fallback works";
  });

  // ---- standalone build ----
  const standalonePath = path.join(ROOT, "island-survivor.html");
  const standalone = fs.readFileSync(standalonePath, "utf8");

  check("standalone HTML is self-contained", () => {
    assert(!/<script[^>]+src=/.test(standalone), "standalone still loads an external script");
    assert(!/<link[^>]+stylesheet/.test(standalone), "standalone still loads an external stylesheet");
    assert(!/https?:\/\//.test(standalone.replace(/xmlns%3D|xmlns=/g, "")) || !/(src|href)="https?:/.test(standalone), "standalone references a remote URL");
    assert(standalone.includes(versionMatch[1]), "standalone missing version");
    assert(standalone.includes("Island Survivor"), "standalone missing title");
    return `${(standalone.length / 1024).toFixed(0)} KB, 0 external refs`;
  });

  const standaloneDom = new JSDOM(standalone, {
    url: "file:///tmp/IslandSurvivor/island-survivor.html",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(w) { stubs(w); },
  });
  await wait(500);

  check("standalone builds a playable game from file://", () => {
    const sg = standaloneDom.window.__islandGame;
    assert(sg, "standalone did not boot");
    const sdoc = standaloneDom.window.document;
    assert(sdoc.getElementById("menu-version").textContent.trim() === versionMatch[1], "standalone version missing");
    assert(sdoc.getElementById("btn-continue").disabled, "continue should start disabled");
    sdoc.getElementById("btn-play").click();
    assert(sg.mode === "playing", `mode=${sg.mode}`);
    assert(sg.world.objects.length > 100 && sg.player, "world/player missing");
    assert(sdoc.getElementById("menu-screen").classList.contains("hidden"), "menu not hidden");
    assert(!sdoc.getElementById("hud").classList.contains("hidden"), "HUD not shown");
    sg.inv.wood = 3;
    sg.saveGame(true);
    const back = sg.getSave();
    assert(back && back.inv.wood === 3, "standalone save/load failed");
    return `mode=${sg.mode}, objects=${sg.world.objects.length}`;
  });

  const failed = results.filter((r) => !r.ok);
  fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
  fs.writeFileSync(
    path.join(ROOT, "test-results/release-report.json"),
    JSON.stringify({ ranAt: new Date().toISOString(), version: versionMatch[1], passed: results.length - failed.length, failed: failed.length, results }, null, 2),
  );
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  — " + r.detail : ""}`);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})();
