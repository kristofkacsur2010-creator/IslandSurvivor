/* Verifies the file:// scenario: ES modules are blocked by browsers, so the
   inline fallback must boot the classic bundle and the menu must still work. */
const path = require("path");
const fs = require("fs");
const { JSDOM } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const results = [];
  const dom = await JSDOM.fromFile(path.join(ROOT, "index.html"), {
    url: `file://${path.join(ROOT, "index.html")}`,
    runScripts: "dangerously",
    resources: "usable",
    pretendToBeVisual: true,
    beforeParse(window) {
      const noop = () => {};
      const gradient = { addColorStop: noop };
      window.HTMLCanvasElement.prototype.getContext = function () {
        const target = {
          canvas: this,
          measureText: () => ({ width: 10 }),
          createLinearGradient: () => gradient,
          createRadialGradient: () => gradient,
        };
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
      const errors = [];
      window.__consoleErrors = errors;
      window.console.error = (...a) => errors.push(a.map(String).join(" "));
    },
  });

  const { window } = dom;
  const doc = window.document;

  // module scripts never execute in jsdom (same as a real file:// load),
  // so wait for the inline fallback timer to fire and inject the bundle.
  await wait(2600);

  results.push({
    name: "fallback bundle boots the game on file://",
    ok: !!window.__islandGame,
    detail: window.__islandGame ? `mode=${window.__islandGame.mode}` : "no game instance",
  });

  let clickErr = null;
  try { doc.getElementById("btn-play").click(); } catch (e) { clickErr = e.message; }
  await wait(300);
  const g = window.__islandGame;
  results.push({
    name: "New Game from file:// enters PLAYING",
    ok: !clickErr && g && g.mode === "playing" && !!g.world && !!g.player,
    detail: clickErr || `mode=${g && g.mode} objects=${g && g.world ? g.world.objects.length : 0}`,
  });
  results.push({
    name: "menu hidden and HUD shown",
    ok: doc.getElementById("menu-screen").classList.contains("hidden") && !doc.getElementById("hud").classList.contains("hidden"),
    detail: "",
  });
  results.push({
    name: "single animation frame chain",
    ok: g && g.loopStarted === true,
    detail: g ? `loopStarted=${g.loopStarted}` : "",
  });

  const failed = results.filter((r) => !r.ok);
  fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
  fs.writeFileSync(
    path.join(ROOT, "test-results/file-protocol-report.json"),
    JSON.stringify({ ranAt: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2),
  );
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  — " + r.detail : ""}`);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})();
