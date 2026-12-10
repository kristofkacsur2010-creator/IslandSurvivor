/* ============================================================
   Boot: canvas init, settings, game + UI wiring
   Runs immediately when the DOM is ready; never relies on a
   single 'load' event that may already have fired.
   ============================================================ */

import { VIEW_W, VIEW_H, SETTINGS_KEY, DEFAULT_SETTINGS } from "./config.js";
import { AudioEngine } from "./audio.js";
import { Game } from "./game.js";
import { UI } from "./ui.js";
import { preloadIcons } from "./icons.js";
import { storage } from "./storage.js";

let booted = false;

function loadSettings() {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore unavailable storage */
  }
  return { ...DEFAULT_SETTINGS };
}

function fitCanvas(canvas) {
  // Pixel resolution stays fixed; CSS scales the canvas to fit any screen.
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.imageSmoothingEnabled = false;
}

export function showFatal(message, detail) {
  try {
    const box = document.getElementById("fatal");
    const msg = document.getElementById("fatal-msg");
    const det = document.getElementById("fatal-detail");
    if (!box) {
      console.error("[Island Survivor]", message, detail);
      return;
    }
    msg.textContent = message || "The island failed to load.";
    det.textContent = detail ? String(detail && detail.stack ? detail.stack : detail).slice(0, 600) : "";
    box.classList.remove("hidden");
  } catch {
    console.error("[Island Survivor]", message, detail);
  }
}

window.__islandFatal = showFatal;

export function boot() {
  if (booted) return;
  if (window.__islandBooted) return;
  booted = true;
  window.__islandBooted = true;

  try {
    // Some embedded webviews lack rAF; fall back to timers so the menu never freezes.
    if (typeof window.requestAnimationFrame !== "function") {
      window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16);
      window.cancelAnimationFrame = (id) => window.clearTimeout(id);
    }

    preloadIcons();

    const canvas = document.getElementById("game");
    if (!canvas) throw new Error("Canvas element #game is missing from the page.");
    fitCanvas(canvas);

    const settings = loadSettings();
    const audio = new AudioEngine(settings);
    const game = new Game(canvas, { audio, settings });
    const ui = new UI(game, audio, settings);
    game.ui = ui;

    // Expose before init so tests and the error overlay can inspect state.
    window.__islandGame = game;
    window.__islandUI = ui;

    game.init(ui);
    fitCanvas(canvas);

    window.addEventListener("resize", () => fitCanvas(canvas));

    // Browsers require a gesture before audio can play.
    const unlock = () => {
      audio.unlock();
      if (game.mode === "playing") audio.startMusic();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);

    // A corrupt save must never prevent the menu from working.
    try {
      game.hasSave = !!game.getSave();
      ui.renderMenu(game.meta, game.hasSave);
    } catch (err) {
      console.warn("[Island Survivor] save state unreadable, starting clean", err);
      game.hasSave = false;
    }
  } catch (err) {
    booted = false;
    window.__islandBooted = false;
    console.error("[Island Survivor] boot failed", err);
    showFatal("The game could not start.", err);
  }
}

window.__islandBoot = boot;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}

// Surface unexpected runtime failures instead of a silently frozen menu.
window.addEventListener("error", (e) => {
  if (!window.__islandGame) {
    showFatal("A script error stopped the game from starting.", e.error || e.message);
  }
});
window.addEventListener("unhandledrejection", (e) => {
  if (!window.__islandGame) {
    showFatal("A script error stopped the game from starting.", e.reason);
  }
});
