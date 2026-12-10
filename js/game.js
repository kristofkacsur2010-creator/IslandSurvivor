/* ============================================================
   ISLAND SURVIVOR — game controller and state
   ============================================================ */

import {
  VIEW_W, VIEW_H, WORLD_PX, TILE, T, TILE_DATA, DAY_LENGTH, SAVE_KEY, META_KEY,
  START_INV, OBJECTIVES, ITEMS, ITEM_ORDER, BUILDINGS, OBJECT_TYPES, RECIPES, TOOL_POWER,
  VERSION, SETTINGS_KEY,
} from "./config.js";
import { storage } from "./storage.js";
import { clamp, dist, phaseFor, formatTime, mulberry32, randomSeed, lerp, isNight } from "./utils.js";
import { World } from "./world.js";
import { Renderer } from "./render.js";
import { Player, createEnemy, updateEnemy } from "./entities.js";

const ISLAND_NAMES = ["Kalani", "Mokupuni", "Bora Bora", "Tikitapu", "Lani Kai", "Rongotai", "Havana", "Motu Nui", "Palmara", "Ahi Lani"];

export class Game {
  constructor(canvas, { audio, settings }) {
    this.canvas = canvas;
    this.audio = audio;
    this.settings = settings;
    this.renderer = new Renderer(canvas);
    this.ui = null;

    this.mode = "menu";
    this.world = null;
    this.player = null;
    this.buildings = [];
    this.enemies = [];
    this.drops = [];
    this.particles = [];
    this.floaters = [];
    this.ambient = [];
    this.inv = { ...START_INV };
    this.crafted = {};
    this.equipped = "hand";
    this.stats = this.freshStats();
    this.completedObjectives = [];
    this.objectivesIndex = 0;
    this.seed = 0;
    this.islandName = "Kalani";
    this.clock = 0.14;
    this.day = 1;
    this.elapsed = 0;
    this.phase = "day";
    this.lastPhase = "day";
    this.sleeping = false;
    this.sleepTimer = null;
    this.target = null;
    this.targetKey = "";
    this.buildMode = null;
    this.ghost = null;
    this.buildRecipe = null;
    this.mouse = { x: VIEW_W / 2, y: VIEW_H / 2, worldX: 0, worldY: 0, down: false, active: false };
    this.keys = new Set();
    this.touch = { x: 0, y: 0 };
    this.camera = { x: 0, y: 0, shake: 0 };
    this.autosaveT = 0;
    this.uiT = 0;
    this.objectiveT = 0;
    this.spawnT = 0;
    this.stalkerT = 0;
    this.hurtToastT = 0;
    this.lastTime = 0;
    this.raf = null;
    this.enemySeq = 1;
    this.dropSeq = 1;
    this.buildingSeq = 1;
    this.introT = 0;
    this.hints = new Set();
    this.meta = this.loadMeta();
    this.hasSave = !!this.getSave();
    this.fps = 60;
    this._fpsAccum = 0;
  }

  freshStats() {
    return {
      woodGathered: 0, stoneMined: 0, kills: 0, stalkersKilled: 0, nightsSurvived: 0,
      built: 0, cookedEaten: 0, bandagesUsed: 0, distance: 0, playTime: 0, crafts: 0,
    };
  }

  /* ---------------- setup ---------------- */

  setMode(mode) {
    this.mode = mode;
    this.lastMode = mode;
    document.body.classList.toggle("in-menu", mode === "menu");
    document.body.classList.toggle("in-game", mode === "playing" || mode === "paused" || mode === "dead");
  }

  init(ui) {
    this.ui = ui;
    if (this.inputBound) return;
    this.inputBound = true;
    this.bindInput();
    this.setMode("menu");
    this.enterMenu();
    if (this.loopStarted) return;
    this.loopStarted = true;
    this.lastTime = performance.now();
    let frame = 0;
    const loop = (now) => {
      // Exactly one requestAnimationFrame chain exists for the app lifetime.
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000)) || 0;
      this.lastTime = now;
      frame += 1;
      try {
        this.fps = this.fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
        this.renderer.render(this, dt);
        if (this.mode === "playing" && !this.sleeping && !(this.ui && this.ui.anyModalOpen())) {
          this.update(dt);
          this.autosaveT += dt;
          if (this.autosaveT > 15) {
            this.autosaveT = 0;
            this.saveGame(false);
          }
        }
        if ((this.mode === "playing" || this.mode === "paused" || this.mode === "dead") && this.ui) {
          this.uiT -= dt;
          if (this.uiT <= 0) {
            this.uiT = 0.12;
            this.ui.updateHUD(this);
          }
        }
      } catch (err) {
        this.loopErrors = (this.loopErrors || 0) + 1;
        console.error("[Island Survivor] frame error", err);
        if (this.loopErrors === 1 && window.__islandFatal && frame < 60) {
          window.__islandFatal("The game hit an error while starting.", err);
        }
        if (this.loopErrors > 120) {
          cancelAnimationFrame(this.raf);
          this.loopStarted = false;
        }
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  bindInput() {
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.mouse.down = false;
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.mode === "playing") {
        this.pauseGame();
        this.saveGame(false);
      }
    });
    this.canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    this.canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("pointerup", () => {
      this.mouse.down = false;
    });
  }

  isInputAllowed() {
    return this.mode === "playing" && !this.sleeping && !(this.ui && this.ui.anyModalOpen());
  }

  onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"].includes(k)) e.preventDefault();

    if (k === "escape") {
      if (this.buildMode) {
        this.cancelBuild();
        return;
      }
      if (this.ui && this.ui.anyModalOpen()) {
        this.ui.closeAllModals();
        return;
      }
      if (this.mode === "playing") this.pauseGame();
      else if (this.mode === "paused") this.resumeGame();
      return;
    }

    if (this.mode === "menu") return;

    if (k === "i") {
      if (this.mode !== "playing" || this.sleeping) return;
      if (this.ui.anyModalOpen()) {
        if (this.ui.isOpen("inventory")) this.ui.closeInventory();
        else this.ui.closeAllModals();
      } else if (!this.buildMode) {
        this.ui.openInventory();
      }
      return;
    }
    if (k === "c") {
      if (this.mode !== "playing" || this.sleeping) return;
      if (this.ui.anyModalOpen()) {
        if (this.ui.isOpen("crafting")) this.ui.closeCrafting();
        else this.ui.closeAllModals();
      } else if (!this.buildMode) {
        this.ui.openCrafting();
      }
      return;
    }

    if (this.mode !== "playing") return;
    if (this.sleeping || (this.ui && this.ui.anyModalOpen())) return;

    if (k === "e") {
      this.keys.add("e");
      if (!e.repeat) this.interact();
      return;
    }
    if (/^[1-5]$/.test(k)) {
      this.hotbarAction(Number(k));
      return;
    }
    if (k === "m") {
      this.toggleMute();
      return;
    }
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) {
      this.keys.add(k);
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.key.toLowerCase());
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H) || 1;
    const ox = (rect.width - VIEW_W * scale) / 2;
    const oy = (rect.height - VIEW_H * scale) / 2;
    return {
      x: clamp((clientX - rect.left - ox) / scale, 0, VIEW_W),
      y: clamp((clientY - rect.top - oy) / scale, 0, VIEW_H),
    };
  }

  onPointerMove(e) {
    const p = this.screenToWorld(e.clientX, e.clientY);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.active = true;
    this.updateMouseWorld();
  }

  onPointerDown(e) {
    if (e.button === 2) {
      if (this.buildMode) this.cancelBuild();
      return;
    }
    if (e.button !== 0) return;
    this.onPointerMove(e);
    this.mouse.down = true;
    this.audio.unlock();
    if (this.mode !== "playing" || this.sleeping) return;
    if (this.ui && this.ui.anyModalOpen()) return;
    if (this.ui && this.ui.touchActive && e.pointerType === "touch") return;
    if (this.buildMode) this.tryPlaceBuilding();
    else this.attack();
  }

  updateMouseWorld() {
    if (!this.camera) return;
    this.mouse.worldX = this.camera.x + this.mouse.x;
    this.mouse.worldY = this.camera.y + this.mouse.y;
  }

  setTouchVector(x, y) {
    this.touch.x = clamp(x, -1, 1);
    this.touch.y = clamp(y, -1, 1);
  }

  touchAttack() {
    if (this.mode !== "playing" || !this.player) return;
    this.player.aimAngle = this.facingAngle();
    this.attack();
  }

  touchInteract() {
    if (this.mode !== "playing" || !this.player) return;
    this.interact();
  }

  facingAngle() {
    const p = this.player;
    if (p.dir === "left") return Math.PI;
    if (p.dir === "right") return 0;
    if (p.dir === "up") return -Math.PI / 2;
    return Math.PI / 2;
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.audio.setVolumes(this.settings);
    if (this.ui) this.ui.syncSettingsUI();
    storage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    if (this.ui) this.ui.toast(this.settings.muted ? "Sound muted" : "Sound on", "gold");
  }

  /* ---------------- menu / new game ---------------- */

  enterMenu() {
    this.setMode("menu");
    this.keys.clear();
    this.mouse.down = false;
    if (this.ui) {
      this.ui.hideHUD();
      this.ui.closeAllModals();
      this.ui.hideDeath();
      this.ui.setPrompt(null);
      this.ui.setBuildBanner(null);
      this.ui.showMenu(this.meta, !!this.getSave());
    }
  }

  startNewGame(seed = randomSeed()) {
    try {
      const ok = this.beginNewGame(seed);
      if (!ok) return false;
      return true;
    } catch (err) {
      console.error("[Island Survivor] New game failed", err);
      this.setMode("menu");
      if (this.ui) {
        this.ui.hideHUD();
        this.ui.showMenu(this.meta, !!this.getSave());
        this.ui.toast("The island failed to generate.", "warn", "Try New Game again, or clear your save in Settings.");
      }
      if (window.__islandFatal) window.__islandFatal("A fresh island failed to generate.", err);
      return false;
    }
  }

  beginNewGame(seed = randomSeed()) {
    this.seed = seed >>> 0;
    this.world = new World(this.seed);
    this.player = new Player(this.world.spawn.x, this.world.spawn.y);
    this.islandName = ISLAND_NAMES[this.seed % ISLAND_NAMES.length];
    this.inv = { ...START_INV };
    this.crafted = {};
    this.equipped = "hand";
    this.buildings = [];
    this.enemies = [];
    this.drops = [];
    this.particles = [];
    this.floaters = [];
    this.ambient = [];
    this.stats = this.freshStats();
    this.completedObjectives = [];
    this.objectivesIndex = 0;
    this.clock = 0.14;
    this.day = 1;
    this.elapsed = 0;
    this.phase = phaseFor(this.clock);
    this.lastPhase = this.phase;
    this.sleeping = false;
    this.buildMode = null;
    this.ghost = null;
    this.buildRecipe = null;
    this.target = null;
    this.targetKey = "";
    this.enemySeq = 1;
    this.dropSeq = 1;
    this.buildingSeq = 1;
    this.autosaveT = 0;
    this.introT = 0;
    this.hints.clear();
    this.hurtToastT = 0;
    this.spawnT = 5;
    this.stalkerT = 4;
    this.setMode("playing");
    this.mouse.x = VIEW_W / 2;
    this.mouse.y = VIEW_H / 2;
    this.mouse.active = false;
    this.camera.x = clamp(this.player.x - VIEW_W / 2, 0, WORLD_PX - VIEW_W);
    this.camera.y = clamp(this.player.y - VIEW_H / 2, 0, WORLD_PX - VIEW_H);
    this.camera.shake = 0;
    this.updateMouseWorld();

    this.spawnInitialEnemies();
    this.fillAmbient();

    this.ui.hideMenu();
    this.ui.showHUD();
    this.ui.hideDeath();
    this.ui.closeAllModals();
    this.ui.setPrompt(null);
    this.ui.setBuildBanner(null);
    this.ui.updateHUD(this);
    this.ui.updateInventory();
    this.ui.updateCrafting();
    this.audio.startMusic();
    this.saveGame(false);
    this.hasSave = true;

    if (!storage.persistent && this.ui && !this.storageNoticeShown) {
      this.storageNoticeShown = true;
      this.ui.toast("Progress won't survive a reload here.", "warn", "This browser blocks storage for local files. Open the game through a local server for permanent saves.");
    }

    window.setTimeout(() => {
      if (this.mode === "playing") {
        this.ui.toast(`You wash ashore on ${this.islandName}.`, "gold", "Gather driftwood with E. Craft tools with C.");
      }
    }, 500);
    window.setTimeout(() => {
      if (this.mode === "playing" && this.player) {
        this.ui.toast("Palm trees and beach grass are your first friends.", "", "Press E near a palm to chop it.");
      }
    }, 7000);
    return true;
  }

  loadGame(save) {
    const data = save || this.getSave();
    if (!data || !data.seed || !data.player) return false;
    try {
      return this.resumeFromSave(data);
    } catch (err) {
      console.error("[Island Survivor] Load failed", err);
      // The save is unusable; drop it so Continue cannot trap the player.
      this.clearSave();
      this.hasSave = false;
      this.setMode("menu");
      if (this.ui) {
        this.ui.hideHUD();
        this.ui.showDeath && this.ui.hideDeath();
        this.ui.hidePause();
        this.ui.closeAllModals();
        this.ui.showMenu(this.meta, false);
        this.ui.toast("That save could not be read.", "warn", "A fresh journey is ready when you are.");
      }
      return false;
    }
  }

  clearSave() {
    try {
      storage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
    this.hasSave = false;
  }

  resumeFromSave(data) {
    try {
      this.seed = data.seed >>> 0;
      this.world = new World(this.seed);
      this.world.applySave(data.objects);
      this.player = new Player(data.player.x, data.player.y);
      this.player.hp = clamp(data.player.hp ?? 100, 1, data.player.maxHp ?? 100);
      this.player.maxHp = data.player.maxHp ?? 100;
      this.player.hunger = clamp(data.player.hunger ?? 100, 0, 100);
      this.player.stamina = clamp(data.player.stamina ?? 100, 0, 100);
      this.inv = { ...START_INV, ...(data.inv || {}) };
      this.crafted = { ...(data.crafted || {}) };
      this.equipped = this.crafted[data.equipped] ? data.equipped : "hand";
      if (!Object.keys(TOOL_POWER).includes(this.equipped)) this.equipped = "hand";
      this.player.equipped = this.equipped;
      this.buildings = (data.buildings || [])
        .filter((b) => BUILDINGS[b.type])
        .map((b) => {
          const def = BUILDINGS[b.type];
          return {
            id: b.id || this.buildingSeq++,
            type: b.type,
            x: b.x,
            y: b.y,
            w: def.w * 16,
            h: def.h * 16,
            lit: b.lit !== false,
          };
        });
      this.buildingSeq = Math.max(this.buildingSeq, ...this.buildings.map((b) => b.id + 1), 1);
      this.stats = { ...this.freshStats(), ...(data.stats || {}) };
      this.completedObjectives = data.completed || [];
      this.objectivesIndex = clamp(data.objectivesIndex || 0, 0, OBJECTIVES.length);
      this.clock = clamp(data.clock ?? 0.14, 0, 0.999);
      this.day = Math.max(1, data.day || 1);
      this.elapsed = Math.max(0, data.elapsed || 0);
      this.phase = phaseFor(this.clock);
      this.lastPhase = this.phase;
      this.islandName = data.islandName || ISLAND_NAMES[this.seed % ISLAND_NAMES.length];
      this.enemies = [];
      this.drops = [];
      this.particles = [];
      this.floaters = [];
      this.ambient = [];
      this.target = null;
      this.targetKey = "";
      this.sleeping = false;
      this.buildMode = null;
      this.ghost = null;
      this.buildRecipe = null;
      this.autosaveT = 0;
      this.introT = 0;
      this.hints.clear();
      this.spawnT = 6;
      this.stalkerT = 4;
      this.camera.x = clamp(this.player.x - VIEW_W / 2, 0, WORLD_PX - VIEW_W);
      this.camera.y = clamp(this.player.y - VIEW_H / 2, 0, WORLD_PX - VIEW_H);
      this.camera.shake = 0;
      this.setMode("playing");
      this.enemySeq = 1000;
      this.dropSeq = 10000;
      if (this.buildingSeq < 1) this.buildingSeq = 1;

      this.spawnInitialEnemies();
      this.fillAmbient();

      this.ui.hideMenu();
      this.ui.showHUD();
      this.ui.hideDeath();
      this.ui.closeAllModals();
      this.ui.setBuildBanner(null);
      this.ui.setPrompt(null);
      this.ui.updateHUD(this);
      this.ui.updateInventory();
      this.ui.updateCrafting();
      this.audio.startMusic();
      this.checkObjectives();
      this.ui.toast(`Welcome back to ${this.islandName}.`, "gold", `Day ${this.day} · ${formatTime(this.clock)}`);
      return true;
    } catch (err) {
      console.error("Failed to load save", err);
      this.enterMenu();
      return false;
    }
  }

  /* ---------------- persistence ---------------- */

  getSave() {
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.seed || !data.player) return null;
      return data;
    } catch {
      return null;
    }
  }

  saveGame(manual = false) {
    if (!this.world || !this.player) return false;
    if (this.mode === "menu" || this.mode === "dead") return false;
    try {
      const data = {
        // `version` is the save *format*; it is unrelated to the game version.
        version: 1,
        appVersion: VERSION,
        seed: this.seed,
        islandName: this.islandName,
        savedAt: Date.now(),
        clock: this.clock,
        day: this.day,
        elapsed: this.elapsed,
        player: {
          x: this.player.x, y: this.player.y,
          hp: this.player.hp, maxHp: this.player.maxHp,
          hunger: this.player.hunger, stamina: this.player.stamina,
        },
        inv: this.inv,
        crafted: this.crafted,
        equipped: this.equipped,
        buildings: this.buildings.map((b) => ({ id: b.id, type: b.type, x: b.x, y: b.y, lit: b.lit !== false })),
        objects: this.world.serialize(),
        stats: this.stats,
        completed: this.completedObjectives,
        objectivesIndex: this.objectivesIndex,
      };
      const persisted = storage.setItem(SAVE_KEY, JSON.stringify(data));
      this.hasSave = true;
      this.storageWarningShown = this.storageWarningShown || !persisted;
      this.meta.bestDay = Math.max(this.meta.bestDay || 0, this.day);
      this.meta.bestKills = Math.max(this.meta.bestKills || 0, this.stats.kills);
      this.meta.lastPlayed = Date.now();
      this.meta.runs = (this.meta.runs || 0);
      this.saveMeta(this.meta);
      if (manual && this.ui) {
        if (persisted) this.ui.toast("Journey saved.", "gold", "Continue from the main menu anytime.");
        else this.ui.toast("Saved for this session only.", "warn", "This browser blocks storage for local files. Run the folder through a local server for permanent saves.");
      }
      return true;
    } catch (err) {
      console.warn("Save failed", err);
      if (manual && this.ui) this.ui.toast("Could not save in this browser.", "warn");
      return false;
    }
  }

  loadMeta() {
    try {
      const raw = storage.getItem(META_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* ignore */
    }
    return { bestDay: 0, bestKills: 0, runs: 0 };
  }

  saveMeta(meta) {
    try {
      storage.setItem(META_KEY, JSON.stringify(meta));
    } catch {
      /* ignore */
    }
  }

  /* ---------------- flow ---------------- */

  pauseGame() {
    if (this.mode !== "playing") return;
    this.setMode("paused");
    this.mouse.down = false;
    this.keys.clear();
    this.ui.setPrompt(null);
    this.ui.showPause();
    this.saveGame(false);
  }

  resumeGame() {
    if (this.mode !== "paused") return;
    this.setMode("playing");
    this.ui.hidePause();
    this.ui.closeAllModals();
    this.lastTime = performance.now();
  }

  quitToMenu() {
    if (this.mode === "playing" || this.mode === "paused") this.saveGame(false);
    this.ui.hidePause();
    this.ui.hideDeath();
    this.ui.closeAllModals();
    this.sleeping = false;
    this.buildMode = null;
    this.ghost = null;
    this.enterMenu();
  }

  die(cause = "The island is unforgiving.") {
    if (this.mode !== "playing") return;
    this.setMode("dead");
    this.player.hp = 0;
    this.sleeping = false;
    this.keys.clear();
    this.mouse.down = false;
    this.audio.play("death");
    this.ui.setPrompt(null);
    this.meta.bestDay = Math.max(this.meta.bestDay || 0, this.day);
    this.meta.bestKills = Math.max(this.meta.bestKills || 0, this.stats.kills);
    this.saveMeta(this.meta);
    this.ui.showDeath({
      cause,
      day: this.day,
      wood: this.stats.woodGathered,
      kills: this.stats.kills,
      built: this.buildings.length,
    });
  }

  respawn() {
    if (this.mode !== "dead") return;
    const shelter = this.buildings.find((b) => b.type === "shelter");
    let point = this.world.spawn;
    if (shelter) {
      point = this.findWalkableNear(shelter.x, shelter.y + 40) || { x: shelter.x, y: shelter.y + 40 };
    }
    this.player.x = point.x;
    this.player.y = point.y;
    this.player.hp = 60;
    this.player.hunger = Math.max(35, this.player.hunger);
    this.player.stamina = 100;
    this.player.invuln = 2.5;
    this.player.equipped = this.equipped;
    for (const key of Object.keys(this.inv)) {
      if (this.inv[key] > 0) this.inv[key] = Math.max(0, this.inv[key] - Math.ceil(this.inv[key] * 0.25));
    }
    this.enemies = this.enemies.filter((e) => dist(e.x, e.y, point.x, point.y) > 320);
    this.enemies = this.enemies.filter((e) => e.kind !== "stalker");
    this.clock = 0.07;
    this.lastPhase = phaseFor(this.clock);
    this.day += 1;
    this.phase = phaseFor(this.clock);
    this.setMode("playing");
    this.sleeping = false;
    this.camera.x = clamp(this.player.x - VIEW_W / 2, 0, WORLD_PX - VIEW_W);
    this.camera.y = clamp(this.player.y - VIEW_H / 2, 0, WORLD_PX - VIEW_H);
    this.camera.shake = 0;
    this.ui.hideDeath();
    this.ui.showHUD();
    this.ui.updateHUD(this);
    this.ui.updateInventory();
    this.ui.updateCrafting();
    this.ui.toast("You wash ashore again, lighter than before.", "warn", "A quarter of your supplies were lost to the tide.");
    this.saveGame(false);
  }

  findWalkableNear(x, y) {
    for (let r = 0; r < 8; r++) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const px = x + Math.cos(ang) * r * 8;
        const py = y + Math.sin(ang) * r * 8;
        if (this.canPlayerStand(px, py)) return { x: px, y: py };
      }
    }
    return null;
  }

  /* ---------------- update ---------------- */

  update(dt) {
    const p = this.player;
    if (!p) return;
    this.elapsed += dt;
    this.stats.playTime += dt;
    this.updateMouseWorld();
    this.updateTime(dt);

    p.attackT = Math.max(0, p.attackT - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.interactCd = Math.max(0, p.interactCd - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.sinceHurt += dt;
    p.staminaDelay = Math.max(0, p.staminaDelay - dt);

    // movement
    let dx = 0;
    let dy = 0;
    if (this.isInputAllowed()) {
      dx = (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) - (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0);
      dy = (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0) - (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0);
      dx += this.touch.x;
      dy += this.touch.y;
    }
    const len = Math.hypot(dx, dy);
    p.moving = len > 0.05;
    if (p.moving) {
      dx /= len;
      dy /= len;
      const wantSprint = (this.keys.has("shift") || Math.hypot(this.touch.x, this.touch.y) > 0.92) && p.stamina > 2;
      p.sprinting = wantSprint && this.isInputAllowed();
      const terType = this.world.tileTypeAt(p.x, p.y);
      const terrainSlow = TILE_DATA[terType].slow || 1;
      const speed = p.speed * (0.55 + terrainSlow * 0.45);
      const stepX = dx * speed * dt;
      const stepY = dy * speed * dt;
      if (this.canPlayerStand(p.x + stepX, p.y)) p.x += stepX;
      if (this.canPlayerStand(p.x, p.y + stepY)) p.y += stepY;
      p.walkAnim += dt * (p.sprinting ? 1.5 : 1) * (p.moving ? 1 : 0);
      if (Math.abs(dx) > Math.abs(dy)) {
        p.dir = dx > 0 ? "right" : "left";
        p.facing = dx > 0 ? 1 : -1;
      } else {
        p.dir = dy > 0 ? "down" : "up";
      }
      p.footT -= dt;
      if (p.footT <= 0) {
        p.footT = p.sprinting ? 0.17 : 0.28;
        const water = TILE_DATA[terType].water;
        if (water) {
          this.spawnParticle(p.x + (Math.random() - 0.5) * 6, p.y + 1, {
            color: "rgba(220, 250, 250, 0.8)", size: 1, life: 0.4, vx: (Math.random() - 0.5) * 12, vy: -4, type: "dot",
          });
          if (Math.random() < 0.5) this.playSfx("splash");
        } else if (terType === T.SAND) {
          this.spawnDust(p.x, p.y + 2, "sand");
        }
      }
      if (p.sprinting) {
        p.stamina = Math.max(0, p.stamina - 15 * dt);
        p.staminaDelay = 0.6;
      }
      this.stats.distance += speed * dt;
    } else {
      p.sprinting = false;
    }

    if (p.staminaDelay <= 0 && !p.sprinting) {
      p.stamina = Math.min(p.maxStamina, p.stamina + 10 * dt);
    }

    // hunger and health
    p.hunger = clamp(p.hunger - (0.34 + (p.sprinting ? 0.12 : 0)) * dt, 0, 100);
    if (p.hunger <= 0) {
      p.hp -= 2.4 * dt;
      p.sinceHurt = 0;
      if (p.hp <= 0) {
        this.die("Starvation claimed you. Eat, even the bitter things.");
        return;
      }
    } else if (p.hunger > 55 && p.sinceHurt > 9 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 0.9 * dt);
    }

    this.phase = phaseFor(this.clock);
    p.inWater = TILE_DATA[this.world.tileTypeAt(p.x, p.y)].water;

    // held interact
    if (this.keys.has("e") && p.interactCd <= 0 && this.isInputAllowed()) {
      this.interact();
    }

    this.updateCamera(dt);
    this.updateEnemies(dt);
    this.updateDrops(dt);
    this.updateParticles(dt);
    this.updateAmbient(dt);
    this.updateRegrow();
    this.updateTarget();
    this.updateBuildGhost();
    this.updateSpawning(dt);

    this.objectiveT -= dt;
    if (this.objectiveT <= 0) {
      this.objectiveT = 0.5;
      this.checkObjectives();
    }
    this.introT += dt;
    this.updateHints();

    if (p.hp <= 0 && this.mode === "playing") {
      this.die("The island is unforgiving.");
    }
  }

  updateTime(dt) {
    this.clock += dt / DAY_LENGTH;
    if (this.clock >= 1) {
      this.clock -= 1;
      this.day += 1;
      this.ui.showBanner(`Day ${this.day}`);
      this.checkObjectives();
    }
    const ph = phaseFor(this.clock);
    if (ph !== this.lastPhase) {
      if (ph === "dusk") {
        this.ui.toast("Dusk settles over the island.", "warn", "Build a fire and stay close to it.");
      } else if (ph === "night") {
        this.ui.showBanner("Night falls");
        this.audio.play("alert");
        this.ui.toast("Something moves between the palms…", "warn", "Campfire light keeps night stalkers away.");
      } else if (ph === "dawn") {
        this.stats.nightsSurvived += 1;
        this.ui.showBanner("Dawn breaks");
        this.ui.toast("You survived the night.", "gold", `Day ${this.day} begins.`);
        this.checkObjectives();
        this.saveGame(false);
      } else if (ph === "day") {
        this.ui.showBanner("A new day");
      }
      this.lastPhase = ph;
    }
    this.phase = ph;
    this.hurtToastT = Math.max(0, this.hurtToastT - dt);
  }

  updateCamera(dt) {
    const p = this.player;
    const lookX = clamp((this.mouse.worldX - p.x) * 0.12, -22, 22);
    const lookY = clamp((this.mouse.worldY - p.y) * 0.1, -16, 16);
    const tx = p.x - VIEW_W / 2 + lookX;
    const ty = p.y - VIEW_H / 2 + lookY;
    const k = 1 - Math.pow(0.0001, dt);
    this.camera.x = lerp(this.camera.x, tx, k);
    this.camera.y = lerp(this.camera.y, ty, k);
    this.camera.x = clamp(this.camera.x, 0, WORLD_PX - VIEW_W);
    this.camera.y = clamp(this.camera.y, 0, WORLD_PX - VIEW_H);
    this.camera.shake = Math.max(0, this.camera.shake - dt * 24);
    this.updateMouseWorld();
  }

  updateHints() {
    if (this.mode !== "playing") return;
    const t = this.introT;
    if (t > 14 && !this.hints.has("craft")) {
      this.hints.add("craft");
      this.ui.toast("Crafting makes the difference between surviving and thriving.", "gold", "Press C to open crafting. A stone axe needs 3 wood, 2 stone, 2 fiber.");
    }
    if (this.clock > 0.55 && !this.hints.has("night")) {
      this.hints.add("night");
      this.ui.toast("The light is fading.", "warn", "Press C → Buildings to craft a campfire. Shadows fear its glow.");
    }
    if (this.player.hunger < 35 && !this.hints.has("hunger")) {
      this.hints.add("hunger");
      this.ui.toast("Your stomach aches.", "warn", "Eat berries (5) or cook meat at a campfire.");
    }
    if (this.player.hp < 40 && !this.hints.has("heal")) {
      this.hints.add("heal");
      this.ui.toast("You're badly hurt.", "warn", "Craft a bandage (2 fiber, 1 berry) or rest at a shelter.");
    }
  }

  /* ---------------- movement helpers ---------------- */

  canPlayerStand(x, y) {
    const r = this.player ? this.player.radius : 6;
    if (x < r + 4 || y < r + 4 || x > WORLD_PX - r - 4 || y > WORLD_PX - r - 4) return false;
    if (this.world.circleHitsTile(x, y, r)) return false;
    if (this.world.solidNear(x, y, 3)) return false;
    return !this.circleHitsBuilding(x, y, r);
  }

  enemyCanStand(x, y, r, allowWater = false) {
    if (x < r + 4 || y < r + 4 || x > WORLD_PX - r - 4 || y > WORLD_PX - r - 4) return false;
    if (this.world.circleHitsTile(x, y, r)) return false;
    if (!allowWater && this.world.isWaterAt(x, y)) return false;
    if (this.world.solidNear(x, y, 1)) return false;
    return !this.circleHitsBuilding(x, y, r);
  }

  circleHitsBuilding(x, y, r) {
    for (const b of this.buildings) {
      const def = BUILDINGS[b.type];
      if (!def || !def.solid) continue;
      const hw = b.w / 2;
      const hh = b.h / 2;
      const nx = clamp(x, b.x - hw, b.x + hw);
      const ny = clamp(y, b.y - hh, b.y + hh);
      if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
    }
    return false;
  }

  viewBounds() {
    return { x: this.camera.x - 24, y: this.camera.y - 24, w: VIEW_W + 48, h: VIEW_H + 48 };
  }

  /* ==========================================================
     INVENTORY & ITEM USE
     ========================================================== */

  addItem(item, qty = 1) {
    if (!ITEMS[item] || qty <= 0) return;
    this.inv[item] = (this.inv[item] || 0) + qty;
    if (item === "wood") this.stats.woodGathered += qty;
    if (item === "stone") this.stats.stoneMined += qty;
    if (this.ui && this.ui.onInventoryChanged) this.ui.onInventoryChanged();
  }

  removeItem(item, qty = 1) {
    if (!this.inv[item]) return false;
    this.inv[item] = Math.max(0, this.inv[item] - qty);
    if (this.ui && this.ui.onInventoryChanged) this.ui.onInventoryChanged();
    return true;
  }

  getItemCount(item) {
    if (Object.prototype.hasOwnProperty.call(this.crafted, item) && this.crafted[item]) return 1;
    return this.inv[item] || 0;
  }

  canAfford(cost) {
    return Object.entries(cost).every(([item, qty]) => (this.inv[item] || 0) >= qty);
  }

  payCost(cost) {
    for (const [item, qty] of Object.entries(cost)) {
      this.inv[item] = Math.max(0, (this.inv[item] || 0) - qty);
    }
    if (this.ui && this.ui.onInventoryChanged) this.ui.onInventoryChanged();
  }

  missingCost(cost) {
    return Object.entries(cost)
      .filter(([item, qty]) => (this.inv[item] || 0) < qty)
      .map(([item, qty]) => `${qty - (this.inv[item] || 0)} ${ITEMS[item]?.name || item}`);
  }

  getInventoryList() {
    const list = [];
    for (const id of ITEM_ORDER) {
      const item = ITEMS[id];
      if (!item) continue;
      if (item.category === "tool") {
        if (this.crafted[id]) list.push({ id, qty: 1, equipped: this.equipped === id });
      } else if ((this.inv[id] || 0) > 0) {
        list.push({ id, qty: this.inv[id], equipped: this.equipped === id });
      }
    }
    return list;
  }

  equip(id) {
    if (id !== "hand" && !this.crafted[id]) return;
    this.equipped = id;
    if (this.player) this.player.equipped = id;
    this.ui.updateHUD(this);
    if (this.ui.onInventoryChanged) this.ui.onInventoryChanged();
    this.audio.play("click");
  }

  useItem(id) {
    if (this.mode !== "playing" || this.sleeping) return;
    const item = ITEMS[id];
    if (!item) return;
    if (item.category === "tool") {
      this.equip(id);
      return;
    }
    if (item.category === "resource") {
      this.ui.toast(`${item.name} is a crafting material.`, "", "Open crafting with C.");
      return;
    }
    if ((this.inv[id] || 0) <= 0) return;

    if (id === "bandage" && this.player.hp >= this.player.maxHp) {
      this.ui.toast("You're not wounded.", "", "Save the bandage for later.");
      this.audio.play("error");
      return;
    }
    if (item.use?.hunger && this.player.hunger >= 99) {
      this.ui.toast("You're not hungry yet.", "", "Save it for when the island bites back.");
      this.audio.play("error");
      return;
    }
    if (item.use?.health > 0 && this.player.hp >= this.player.maxHp && !item.use?.hunger) {
      this.ui.toast("You're already in good health.", "", "");
      this.audio.play("error");
      return;
    }

    const use = item.use || {};
    let gained = [];
    if (use.health) {
      this.player.hp = clamp(this.player.hp + use.health, 0, this.player.maxHp);
      gained.push(`${use.health > 0 ? "+" : ""}${use.health} HP`);
    }
    if (use.hunger) {
      this.player.hunger = clamp(this.player.hunger + use.hunger, 0, 100);
      gained.push(`+${use.hunger} food`);
    }
    if (use.stamina) {
      this.player.stamina = clamp(this.player.stamina + use.stamina, 0, 100);
    }
    this.inv[id] -= 1;
    if (this.inv[id] <= 0) delete this.inv[id];

    if (id === "bandage") {
      this.stats.bandagesUsed += 1;
      this.audio.play("craft");
    } else if (id === "coconut") {
      this.audio.play("drink");
    } else {
      this.audio.play("eat");
    }
    if (id === "meat_cooked") {
      this.stats.cookedEaten += 1;
      this.ui.toast("That hit the spot.", "gold", "Cooked meals restore a lot of health.");
    }
    if (id === "meat_raw") {
      this.ui.toast("Raw meat… your stomach turns.", "warn", "Cook meat at a campfire for better results.");
    }
    this.spawnFloater(gained.join("  ") || "Used", this.player.x, this.player.y - 28, "#a8ef9a");
    this.spawnParticle(this.player.x, this.player.y - 10, { color: "#b9f5a3", size: 1, life: 0.6, vy: -18, type: "dot" });
    this.ui.onInventoryChanged();
    this.ui.updateHUD(this);
    this.checkObjectives();
  }

  hotbarAction(n) {
    if (this.mode !== "playing" || this.sleeping) return;
    if (n === 1) {
      if (this.crafted.axe) this.equip("axe");
      else this.ui.toast("You haven't crafted an axe yet.", "", "C → Tools → Stone Axe.");
    } else if (n === 2) {
      if (this.crafted.pickaxe) this.equip("pickaxe");
      else this.ui.toast("You haven't crafted a pickaxe yet.", "", "C → Tools → Stone Pickaxe.");
    } else if (n === 3) {
      if (this.crafted.spear) this.equip("spear");
      else this.ui.toast("You haven't crafted a spear yet.", "", "C → Tools → Hunting Spear.");
    } else if (n === 4) {
      if ((this.inv.bandage || 0) > 0) this.useItem("bandage");
      else this.ui.toast("No bandages.", "", "Craft them from fiber and berries.");
    } else if (n === 5) {
      const food = this.pickFood();
      if (food) this.useItem(food);
      else this.ui.toast("You have nothing to eat.", "warn", "Berries grow in bushes. Meat comes from animals.");
    }
    this.ui.updateHUD(this);
  }

  pickFood() {
    if ((this.inv.meat_cooked || 0) > 0) return "meat_cooked";
    if ((this.inv.coconut || 0) > 0) return "coconut";
    if ((this.inv.berry || 0) > 0) return "berry";
    if ((this.inv.meat_raw || 0) > 0) return "meat_raw";
    return null;
  }

  /* ==========================================================
     CRAFTING & BUILDING
     ========================================================== */

  recipeBlockedReason(recipe) {
    if (!recipe) return "Unknown recipe";
    if (recipe.result.type === "tool" && this.crafted[recipe.result.tool]) return "Already crafted";
    if (recipe.requiresFire && !this.isNearFire()) return "Stand by a lit campfire";
    if (!this.canAfford(recipe.cost)) {
      const missing = this.missingCost(recipe.cost);
      return missing.length ? `Missing ${missing.join(", ")}` : "Not enough materials";
    }
    return null;
  }

  isNearFire() {
    for (const b of this.buildings) {
      if (b.type !== "campfire" || b.lit === false) continue;
      if (dist(b.x, b.y, this.player.x, this.player.y) < 72) return true;
    }
    return false;
  }

  craft(recipeId) {
    if (this.mode !== "playing" || this.sleeping) return;
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    if (recipe.result.type === "tool" && this.crafted[recipe.result.tool]) {
      this.ui.toast("You already own that tool.", "", "");
      return;
    }
    if (recipe.requiresFire && !this.isNearFire()) {
      this.ui.toast("You need a lit campfire to cook.", "warn", "Craft one under Buildings, then stand beside it.");
      this.audio.play("error");
      return;
    }
    if (!this.canAfford(recipe.cost)) {
      this.ui.toast("Not enough materials.", "warn", `Missing ${this.missingCost(recipe.cost).join(", ")}.`);
      this.audio.play("error");
      return;
    }

    if (recipe.result.type === "building") {
      this.startBuild(recipe);
      return;
    }

    this.payCost(recipe.cost);
    if (recipe.result.type === "tool") {
      this.crafted[recipe.result.tool] = true;
      this.equip(recipe.result.tool);
      this.ui.toast(`${recipe.name} crafted!`, "gold", "Equipped and ready.");
    } else if (recipe.result.type === "item") {
      this.addItem(recipe.result.item, recipe.result.qty || 1);
      this.ui.toast(`${recipe.name} crafted.`, "gold", "");
      if (recipe.result.item === "meat_cooked" || recipe.id === "cook") {
        this.audio.play("sizzle");
      }
    }
    this.stats.crafts += 1;
    this.audio.play("craft");
    this.ui.updateInventory();
    this.ui.updateCrafting();
    this.ui.updateHUD(this);
    this.checkObjectives();
  }

  startBuild(recipe) {
    const buildingType = recipe.result.building;
    const def = BUILDINGS[buildingType];
    if (!def) return;
    this.buildMode = buildingType;
    this.buildRecipe = recipe;
    this.ghost = {
      x: this.player.x, y: this.player.y + 20,
      w: def.w * 16, h: def.h * 16, valid: false,
    };
    this.ui.closeCrafting();
    this.ui.closeInventory();
    this.ui.setBuildBanner(def.name);
    this.ui.toast(`Placing ${def.name}`, "gold", "Move the mouse near you, then left-click. Right-click cancels.");
    this.audio.play("click");
    this.updateBuildGhost();
  }

  cancelBuild() {
    if (!this.buildMode) return;
    this.buildMode = null;
    this.buildRecipe = null;
    this.ghost = null;
    this.ui.setBuildBanner(null);
    this.ui.toast("Build cancelled.", "", "Your materials were untouched.");
    this.audio.play("click");
  }

  updateBuildGhost() {
    if (!this.buildMode) return;
    const def = BUILDINGS[this.buildMode];
    const p = this.player;
    let mx = this.mouse.active ? this.mouse.worldX : p.x + (p.facing > 0 ? 30 : -30);
    let my = this.mouse.active ? this.mouse.worldY : p.y + 12;
    if (p.dir === "up" && !this.mouse.active) {
      mx = p.x;
      my = p.y - 34;
    }
    const dx = mx - p.x;
    const dy = my - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 88) {
      mx = p.x + (dx / d) * 88;
      my = p.y + (dy / d) * 88;
    }
    const wpx = def.w * TILE;
    const hpx = def.h * TILE;
    const left = Math.round((mx - wpx / 2) / TILE) * TILE;
    const top = Math.round((my - hpx / 2) / TILE) * TILE;
    const valid = this.canPlaceBuilding(this.buildMode, left, top);
    this.ghost = { x: left + wpx / 2, y: top + hpx / 2, w: wpx, h: hpx, valid, left, top };
  }

  canPlaceBuilding(type, left, top) {
    const def = BUILDINGS[type];
    if (!def) return false;
    const wpx = def.w * TILE;
    const hpx = def.h * TILE;
    if (left < TILE || top < TILE || left + wpx > WORLD_PX - TILE || top + hpx > WORLD_PX - TILE) return false;
    const p = this.player;
    const cx = left + wpx / 2;
    const cy = top + hpx / 2;
    if (dist(cx, cy, p.x, p.y) > 105) return false;
    for (let ty = top; ty < top + hpx; ty += TILE) {
      for (let tx = left; tx < left + wpx; tx += TILE) {
        const tt = this.world.tileTypeAt(tx + TILE / 2, ty + TILE / 2);
        if (tt !== T.SAND && tt !== T.GRASS && tt !== T.JUNGLE && tt !== T.ROCK) return false;
        if (this.world.circleHitsTile(tx + TILE / 2, ty + TILE / 2, 5)) return false;
      }
    }
    // don't build on top of the player
    if (p.x > left - p.radius && p.x < left + wpx + p.radius && p.y > top - p.radius && p.y < top + hpx + p.radius) {
      // campfire footprints can sit close, but never over the body
      if (type !== "campfire") return false;
      if (p.x > left + 2 && p.x < left + wpx - 2 && p.y > top + 2 && p.y < top + hpx - 2) return false;
    }
    // solid resources in the footprint
    for (const o of this.world.objects) {
      if (!o.alive) continue;
      const od = OBJECT_TYPES[o.type];
      if (!od.solid) continue;
      if (o.x > left - 9 && o.x < left + wpx + 9 && o.y > top - 9 && o.y < top + hpx + 9) return false;
    }
    // existing buildings
    for (const b of this.buildings) {
      if (Math.abs(b.x - cx) < wpx / 2 + b.w / 2 + 1 && Math.abs(b.y - cy) < hpx / 2 + b.h / 2 + 1) return false;
    }
    return true;
  }

  tryPlaceBuilding() {
    if (!this.buildMode || !this.ghost) return;
    const def = BUILDINGS[this.buildMode];
    if (!this.ghost.valid) {
      this.ui.toast("Can't build there.", "warn", "Choose dry, open ground close to you.");
      this.audio.play("error");
      return;
    }
    if (!this.buildRecipe || !this.canAfford(this.buildRecipe.cost)) {
      this.ui.toast("You lack the materials.", "warn", "");
      this.cancelBuild();
      return;
    }
    this.payCost(this.buildRecipe.cost);
    const building = {
      id: this.buildingSeq++,
      type: this.buildMode,
      x: this.ghost.x,
      y: this.ghost.y,
      w: def.w * TILE,
      h: def.h * TILE,
      lit: true,
    };
    this.buildings.push(building);
    this.stats.built += 1;
    this.audio.play("place");
    for (let i = 0; i < 14; i++) {
      this.spawnParticle(building.x + (Math.random() - 0.5) * 30, building.y + (Math.random() - 0.5) * 16, {
        color: i % 2 ? "#e2c184" : "#b9a06a", size: 1, life: 0.5 + Math.random() * 0.4,
        vx: (Math.random() - 0.5) * 40, vy: -Math.random() * 25, gravity: 30, type: "dot",
      });
    }
    this.camera.shake = 2.5;
    this.ui.toast(`${def.name} built.`, "gold", def.type === "shelter" ? "Sleep here at night to reach dawn." : "");
    this.buildMode = null;
    this.buildRecipe = null;
    this.ghost = null;
    this.ui.setBuildBanner(null);
    this.ui.updateHUD(this);
    this.ui.updateCrafting();
    this.checkObjectives();
    this.saveGame(false);
  }

  /* ==========================================================
     INTERACTION, GATHERING, COOKING, SLEEP
     ========================================================== */

  updateTarget() {
    if (!this.isInputAllowed()) {
      if (this.target) {
        this.target = null;
        this.targetKey = "";
        this.ui.setPrompt(null);
      }
      return;
    }
    const p = this.player;
    let best = null;
    let bestD = 44;

    for (const o of this.world.objects) {
      if (!o.alive) continue;
      const d = dist(o.x, o.y, p.x, p.y);
      if (d > 42 || d >= bestD) continue;
      const def = OBJECT_TYPES[o.type];
      let label = def.verb;
      if (o.type === "rock" && !this.crafted.pickaxe) label = "Break boulder";
      best = { kind: "object", obj: o, x: o.x, y: o.y, label };
      bestD = d;
    }

    for (const b of this.buildings) {
      const d = dist(b.x, b.y, p.x, p.y);
      if (d > (b.type === "shelter" ? 56 : 44) || d >= bestD) continue;
      if (b.type === "campfire") {
        const label = (this.inv.meat_raw || 0) > 0 ? "Cook raw meat" : "Warm yourself by the fire";
        best = { kind: "building", building: b, x: b.x, y: b.y, label };
        bestD = d;
      } else if (b.type === "shelter") {
        const night = this.phase === "night" || this.phase === "dusk";
        best = { kind: "building", building: b, x: b.x, y: b.y, label: night ? "Sleep until dawn" : "Rest at shelter" };
        bestD = d;
      }
    }

    this.target = best;
    const key = best ? `${best.kind}-${best.obj?.id ?? best.building?.id}-${best.label}` : "";
    if (key !== this.targetKey) {
      this.targetKey = key;
      this.ui.setPrompt(best ? best.label : null);
    }
  }

  interact() {
    if (!this.isInputAllowed() || this.player.interactCd > 0) return;
    if (!this.target) {
      this.player.interactCd = 0.3;
      this.audio.play("error");
      return;
    }
    this.player.interactCd = 0.36;
    const t = this.target;
    if (t.kind === "object") {
      this.gatherObject(t.obj);
    } else if (t.kind === "building") {
      if (t.building.type === "campfire") {
        if ((this.inv.meat_raw || 0) > 0) this.cookMeat(t.building);
        else this.restAtFire(t.building);
      } else if (t.building.type === "shelter") {
        if (this.phase === "night" || this.phase === "dusk") this.sleepAtShelter(t.building);
        else this.restAtShelter(t.building);
      }
    }
  }

  gatherObject(o) {
    if (!o.alive) return;
    const def = OBJECT_TYPES[o.type];
    const p = this.player;
    if (p.stamina < 2) {
      this.ui.toast("You're exhausted.", "warn", "Stop sprinting and catch your breath.");
      this.audio.play("error");
      return;
    }
    const toolKey = def.tool === "rock" ? "rock" : "tree";
    const power = TOOL_POWER[this.equipped] || TOOL_POWER.hand;
    if (toolKey === "rock" && !this.crafted.pickaxe && !this.hints.has("rockHint")) {
      this.hints.add("rockHint");
      this.ui.toast("Bare hands barely scratch boulders.", "", "Craft a Stone Pickaxe (3 wood, 3 stone, 2 fiber).");
    }
    p.stamina = Math.max(0, p.stamina - power.stamina);
    p.staminaDelay = 0.7;
    p.aimAngle = Math.atan2(o.y - p.y, o.x - p.x);
    p.attackT = 0.22;
    p.attackDuration = 0.22;
    this.setFacingFromAngle(p.aimAngle);
    this.applyObjectDamage(o, power[toolKey]);
  }

  applyObjectDamage(o, amount) {
    if (!o.alive) return;
    const def = OBJECT_TYPES[o.type];
    o.hp -= amount;
    o.shake = 0.22;
    const rock = def.tool === "rock";
    this.audio.play(rock ? "mine" : "chop");
    this.camera.shake = Math.max(this.camera.shake, rock ? 1.6 : 1);
    const color = rock ? "#b9c1c6" : o.type === "bush" ? "#d94b4b" : "#69b355";
    for (let i = 0; i < 6; i++) {
      this.spawnParticle(o.x + (Math.random() - 0.5) * 8, o.y - 6 - Math.random() * 12, {
        color: i % 2 ? color : "#e6d7a8", size: 1, life: 0.35 + Math.random() * 0.4,
        vx: (Math.random() - 0.5) * 46, vy: -Math.random() * 38, gravity: 90, type: "dot",
      });
    }
    if (o.hp <= 0) this.destroyObject(o);
  }

  destroyObject(o) {
    const def = OBJECT_TYPES[o.type];
    o.alive = false;
    o.regrowAt = this.elapsed + def.regrow;
    for (const [item, qty] of Object.entries(def.drop)) {
      if (qty > 0) this.spawnDrop(item, qty, o.x, o.y - 4);
    }
    const colors = {
      palm: ["#57a95c", "#8ad078"], tree: ["#3f8a4a", "#7dcc74"],
      rock: ["#9aa1a5", "#b6bcbe"], bush: ["#4a9a52", "#d8434b"],
      fiber: ["#7cc95b", "#b8ea8a"], driftwood: ["#9a693a", "#c98f52"],
    }[o.type] || ["#9aa1a5"];
    for (let i = 0; i < 12; i++) {
      this.spawnParticle(o.x + (Math.random() - 0.5) * 14, o.y - 6 - Math.random() * 14, {
        color: colors[i % colors.length], size: 1 + (i % 2), life: 0.5 + Math.random() * 0.5,
        vx: (Math.random() - 0.5) * 62, vy: -Math.random() * 50, gravity: 95, type: "dot",
      });
    }
    this.camera.shake = Math.max(this.camera.shake, def.shake);
    this.checkObjectives();
  }

  cookMeat() {
    if ((this.inv.meat_raw || 0) <= 0) {
      this.ui.toast("You have no raw meat.", "", "Hunt crabs or boars with a spear.");
      return;
    }
    if (!this.isNearFire()) {
      this.ui.toast("You need to be near a lit campfire.", "warn", "");
      return;
    }
    this.removeItem("meat_raw", 1);
    this.addItem("meat_cooked", 1);
    this.audio.play("sizzle");
    this.spawnFloater("+1 Cooked Meat", this.player.x, this.player.y - 28, "#ffd27a");
    this.player.interactCd = 0.5;
    this.ui.toast("Meat sizzles over the fire.", "gold", "Cooked meat restores 38 hunger and 10 health.");
    this.ui.updateInventory();
    this.ui.updateCrafting();
  }

  restAtFire() {
    const p = this.player;
    p.stamina = Math.min(100, p.stamina + 22);
    p.hp = Math.min(p.maxHp, p.hp + 2);
    p.interactCd = 1.2;
    this.audio.play("drink");
    if (p.stamina >= 100 && p.hp >= p.maxHp) {
      this.ui.toast("The fire crackles. You feel safe.", "", "Build a shelter to sleep through the night.");
    } else {
      this.spawnFloater("+22 stamina", p.x, p.y - 26, "#9df0cc");
    }
    this.ui.updateHUD(this);
  }

  restAtShelter() {
    if (this.phase === "night") {
      this.ui.toast("Sleep to greet the dawn.", "", "Press E again to sleep until morning.");
      return;
    }
    const p = this.player;
    p.hp = Math.min(p.maxHp, p.hp + 6);
    p.stamina = Math.min(100, p.stamina + 25);
    this.player.interactCd = 2;
    this.clock = Math.min(0.999, this.clock + 0.015);
    this.audio.play("drink");
    this.ui.toast("You rest in the shade.", "", "Sleep here at dusk or night to skip to dawn.");
    this.ui.updateHUD(this);
  }

  sleepAtShelter() {
    if (this.sleeping) return;
    if (!(this.phase === "night" || this.phase === "dusk")) {
      this.ui.toast("You can only sleep once dusk falls.", "", "Keep gathering until the light fades.");
      this.audio.play("error");
      return;
    }
    const hostile = this.enemies.find((e) => !e.dead && dist(e.x, e.y, this.player.x, this.player.y) < 90);
    if (hostile) {
      this.ui.toast("Something is too close to sleep.", "warn", "Drive it off or lead it away.");
      this.audio.play("error");
      return;
    }
    this.sleeping = true;
    this.player.interactCd = 3;
    this.ui.setPrompt(null);
    this.ui.fadeSleep(true);
    this.audio.play("sleep");
    this.keys.clear();
    window.setTimeout(() => {
      if (this.mode !== "playing" && this.mode !== "paused") {
        this.sleeping = false;
        this.ui.fadeSleep(false);
        return;
      }
      this.stats.nightsSurvived += 1;
      this.day += 1;
      this.clock = 0.085;
      this.phase = phaseFor(this.clock);
      this.lastPhase = this.phase;
      const p = this.player;
      p.hp = clamp(p.hp + 32, 0, p.maxHp);
      p.hunger = clamp(p.hunger - 14, 0, 100);
      p.stamina = 100;
      p.hurtT = 0;
      p.invuln = 1.5;
      this.enemies = this.enemies.filter((e) => e.kind !== "stalker");
      this.sleeping = false;
      this.ui.fadeSleep(false);
      this.ui.showBanner(`Day ${this.day}`);
      this.ui.toast("You wake to birdsong and a bright horizon.", "gold", "Health and stamina restored.");
      this.checkObjectives();
      this.ui.updateHUD(this);
      this.saveGame(false);
    }, 1500);
  }

  setFacingFromAngle(angle) {
    const p = this.player;
    const deg = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (deg > -Math.PI / 4 && deg <= Math.PI / 4) {
      p.dir = "right";
      p.facing = 1;
    } else if (deg > Math.PI / 4 && deg <= (3 * Math.PI) / 4) {
      p.dir = "down";
    } else if (deg <= -Math.PI / 4 && deg > (-3 * Math.PI) / 4) {
      p.dir = "up";
    } else {
      p.dir = "left";
      p.facing = -1;
    }
  }

  /* ==========================================================
     COMBAT
     ========================================================== */

  attack(useTouchAim = false) {
    if (!this.isInputAllowed() || this.buildMode) return;
    const p = this.player;
    if (p.attackCd > 0) return;
    if (p.stamina < 5) {
      this.ui.toast("Too exhausted to swing.", "warn", "Stop sprinting and let your stamina recover.");
      this.audio.play("error");
      return;
    }
    if (!useTouchAim) {
      if (this.mouse.active) {
        p.aimAngle = Math.atan2(this.mouse.worldY - p.y, this.mouse.worldX - p.x);
      } else {
        p.aimAngle = this.facingAngle();
      }
    }
    this.setFacingFromAngle(p.aimAngle);
    p.attackT = 0.26;
    p.attackDuration = 0.26;
    p.attackCd = 0.44;
    p.stamina = Math.max(0, p.stamina - 5);
    p.staminaDelay = 0.8;
    this.audio.play("attack");

    const tool = TOOL_POWER[this.equipped] || TOOL_POWER.hand;
    const reach = this.equipped === "spear" ? 38 : 27;
    const hits = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = dist(e.x, e.y, p.x, p.y);
      if (d > reach + e.def.radius) continue;
      const angleTo = Math.atan2(e.y - p.y, e.x - p.x);
      let diff = Math.abs(angleTo - p.aimAngle);
      while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
      if (diff > 1.05) continue;
      hits.push({ e, angle: angleTo });
    }

    for (const { e, angle } of hits) {
      e.hp -= tool.damage;
      e.hitFlash = 0.3;
      e.provoked = 9;
      e.alertT = 0.8;
      e.facing = p.x < e.x ? -1 : 1;
      const kx = Math.cos(angle) * 9;
      const ky = Math.sin(angle) * 9;
      if (this.enemyCanStand(e.x + kx, e.y + ky, e.def.radius, e.kind === "stalker")) {
        e.x += kx;
        e.y += ky;
      }
      this.audio.play("hit");
      this.camera.shake = Math.max(this.camera.shake, 2.2);
      this.spawnFloater(`-${tool.damage}`, e.x, e.y - e.def.barY - 6, "#ffe3a0");
      for (let i = 0; i < 5; i++) {
        this.spawnParticle(e.x, e.y - 8, {
          color: e.kind === "stalker" ? "#b07aff" : "#c94b42", size: 1,
          life: 0.3 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 60,
          vy: -Math.random() * 40, gravity: 80, type: "dot",
        });
      }
      if (e.hp <= 0) this.killEnemy(e);
    }

    // tool work: attacking a tree or rock while close
    if (!hits.length) {
      let nearestObj = null;
      let nd = reach;
      for (const o of this.world.objects) {
        if (!o.alive) continue;
        const d = dist(o.x, o.y, p.x, p.y);
        if (d > nd) continue;
        const angleTo = Math.atan2(o.y - p.y, o.x - p.x);
        let diff = Math.abs(angleTo - p.aimAngle);
        while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
        if (diff > 0.85) continue;
        nearestObj = o;
        nd = d;
      }
      if (nearestObj) {
        const def = OBJECT_TYPES[nearestObj.type];
        const key = def.tool === "rock" ? "rock" : "tree";
        this.applyObjectDamage(nearestObj, Math.max(1, Math.round(tool[key] * 0.65)));
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.ui.updateHUD(this);
  }

  killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    this.stats.kills += 1;
    if (e.kind === "stalker") this.stats.stalkersKilled += 1;
    if (e.def.meat > 0) this.spawnDrop("meat_raw", e.def.meat, e.x, e.y - 4);
    if (e.def.hide > 0) this.spawnDrop("hide", e.def.hide, e.x, e.y - 4);
    for (let i = 0; i < 16; i++) {
      this.spawnParticle(e.x, e.y - 8, {
        color: e.kind === "stalker" ? (i % 2 ? "#b07aff" : "#5b3a8c") : i % 2 ? "#8a4b3a" : "#d9a86c",
        size: 1 + (i % 2), life: 0.5 + Math.random() * 0.6,
        vx: (Math.random() - 0.5) * 80, vy: -Math.random() * 60, gravity: 90, type: "dot",
      });
    }
    this.spawnFloater(e.def.name + " slain", e.x, e.y - 30, "#ffd98a");
    this.camera.shake = Math.max(this.camera.shake, 3);
    if (e.kind === "stalker") {
      this.ui.toast("Night stalker destroyed.", "gold", "Its purple mist dissolves into the dark.");
    }
    this.checkObjectives();
  }

  damagePlayer(amount, source) {
    if (this.mode !== "playing" || this.sleeping) return;
    const p = this.player;
    if (p.invuln > 0) return;
    p.hp = Math.max(0, p.hp - amount);
    p.invuln = 0.85;
    p.hurtT = 0.45;
    p.sinceHurt = 0;
    p.stamina = Math.max(0, p.stamina - 4);
    const name = source?.def?.name || source?.name || "the island";
    const a = source && source.x !== undefined ? Math.atan2(p.y - source.y, p.x - source.x) : Math.random() * Math.PI * 2;
    const kx = Math.cos(a) * 12;
    const ky = Math.sin(a) * 12;
    if (this.canPlayerStand(p.x + kx, p.y + ky)) {
      p.x += kx;
      p.y += ky;
    }
    this.camera.shake = 6;
    this.audio.play("hurt");
    this.ui.flashDamage();
    for (let i = 0; i < 7; i++) {
      this.spawnParticle(p.x, p.y - 10, {
        color: i % 2 ? "#d9433a" : "#ffb0a0", size: 1, life: 0.4 + Math.random() * 0.3,
        vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 45, gravity: 100, type: "dot",
      });
    }
    p.hurtT = 0.45;
    if (p.hp <= 0) {
      this.die(`${name} ended your stay on ${this.islandName}.`);
      return;
    }
    if (p.hp < 30 && this.hurtToastT <= 0) {
      this.hurtToastT = 9;
      this.ui.toast("You're badly wounded.", "warn", "Retreat, eat, or use a bandage.");
    }
    this.ui.updateHUD(this);
  }

  /* ==========================================================
     DROPS, PARTICLES, FLOATERS
     ========================================================== */

  spawnDrop(item, qty, x, y) {
    this.drops.push({
      id: this.dropSeq++,
      item,
      qty,
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 34,
      vy: (Math.random() - 0.5) * 20 - 8,
      t: 0,
      delay: 0.3 + Math.random() * 0.2,
    });
  }

  updateDrops(dt) {
    const p = this.player;
    for (const d of this.drops) {
      d.t += dt;
      if (d.t > d.delay) {
        const dx = p.x - d.x;
        const dy = p.y - 4 - d.y;
        const dd = Math.hypot(dx, dy);
        if (dd < 52) {
          const speed = 60 + (52 - dd) * 5;
          d.x += (dx / (dd || 1)) * speed * dt;
          d.y += (dy / (dd || 1)) * speed * dt;
        } else {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
        }
      } else {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.88;
        d.vy *= 0.88;
      }
      if (d.t > d.delay && dist(d.x, d.y, p.x, p.y - 4) < 11) {
        this.addItem(d.item, d.qty);
        this.spawnFloater(`+${d.qty} ${ITEMS[d.item]?.name || d.item}`, p.x, p.y - 26, "#ffe9b0");
        this.playSfx("pickup");
        d.collected = true;
        if (ITEMS[d.item]?.category === "tool") this.equip(d.item);
      }
    }
    this.drops = this.drops.filter((d) => !d.collected);
    if (this.drops.length > 140) this.drops.splice(0, this.drops.length - 140);
  }

  spawnFloater(text, x, y, color = "#fff0c9") {
    this.floaters.push({ text, x, y, color, life: 1.2, maxLife: 1.2, size: 7 });
    if (this.floaters.length > 36) this.floaters.shift();
  }

  spawnParticle(x, y, opts = {}) {
    if (this.particles.length > 300) this.particles.shift();
    this.particles.push({
      x, y,
      vx: opts.vx ?? 0,
      vy: opts.vy ?? 0,
      gravity: opts.gravity ?? 0,
      drag: opts.drag ?? 0.98,
      life: opts.life ?? 0.5,
      maxLife: opts.life ?? 0.5,
      color: opts.color ?? "#ffffff",
      size: opts.size ?? 1,
      type: opts.type ?? "dot",
      front: opts.front ?? false,
    });
  }

  spawnDust(x, y, kind = "sand") {
    for (let i = 0; i < 3; i++) {
      this.spawnParticle(x + (Math.random() - 0.5) * 8, y, {
        color: kind === "sand" ? (i % 2 ? "#ecd7a3" : "#d9c088") : "#8fbf6b",
        size: 1, life: 0.35 + Math.random() * 0.3,
        vx: (Math.random() - 0.5) * 26, vy: -Math.random() * 14, gravity: 25, type: "dot",
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= p.drag;
      p.vy *= p.drag;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= 16 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  playSfx(name) {
    if (!this.audio || this.settings.muted || this.settings.sfx <= 0) return;
    const now = performance.now();
    if (!this._sfxTimes) this._sfxTimes = {};
    const last = this._sfxTimes[name] || 0;
    const gap = name === "splash" ? 180 : name === "pickup" ? 90 : 60;
    if (now - last < gap) return;
    this._sfxTimes[name] = now;
    this.audio.play(name);
  }

  /* ==========================================================
     SPAWNING & AI
     ========================================================== */

  spawnEnemy(kind, x, y) {
    const e = createEnemy(kind, x, y, this.enemySeq++);
    this.enemies.push(e);
    return e;
  }

  spawnInitialEnemies() {
    const rng = mulberry32((this.seed ^ 0x9e3779b9) >>> 0);
    this.spawnRng = rng;
    this.enemies = [];
    this.enemySeq = 1;
    const keepAway = (pt) => dist(pt.x, pt.y, this.player.x, this.player.y) > 90;
    let crabs = 0;
    for (let i = 0; i < 26 && crabs < 14; i++) {
      const pt = this.world.randomWalkablePoint(rng, this.player.x, this.player.y, 150, 700);
      if (keepAway(pt)) {
        this.spawnEnemy("crab", pt.x, pt.y);
        crabs++;
      }
    }
    let boars = 0;
    for (let i = 0; i < 18 && boars < 7; i++) {
      const pt = this.world.randomWalkablePoint(rng, this.player.x, this.player.y, 260, 850);
      if (keepAway(pt)) {
        this.spawnEnemy("boar", pt.x, pt.y);
        boars++;
      }
    }
  }

  updateSpawning(dt) {
    if (!this.spawnRng) this.spawnRng = mulberry32((this.seed ^ 0x51ed270b) >>> 0);
    const crabs = this.enemies.filter((e) => e.kind === "crab" && !e.dead).length;
    const boars = this.enemies.filter((e) => e.kind === "boar" && !e.dead).length;
    const stalkers = this.enemies.filter((e) => e.kind === "stalker" && !e.dead).length;

    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 10 + this.spawnRng() * 8;
      const night = this.phase === "night";
      if (!night) {
        if (crabs < 14) {
          const pt = this.world.randomWalkablePoint(this.spawnRng, this.player.x, this.player.y, 280, 700);
          if (this.isSpawnSpotClear(pt.x, pt.y)) this.spawnEnemy("crab", pt.x, pt.y);
        } else if (boars < 7) {
          const pt = this.world.randomWalkablePoint(this.spawnRng, this.player.x, this.player.y, 340, 800);
          if (this.isSpawnSpotClear(pt.x, pt.y)) this.spawnEnemy("boar", pt.x, pt.y);
        }
      }
    }

    if (this.phase === "night") {
      this.stalkerT -= dt;
      if (this.stalkerT <= 0) {
        this.stalkerT = 7 + this.spawnRng() * 7;
        const cap = 2 + Math.min(3, this.day);
        if (stalkers < cap) {
          const pt = this.world.randomWalkablePoint(this.spawnRng, this.player.x, this.player.y, 190, 330);
          if (dist(pt.x, pt.y, this.player.x, this.player.y) > 150 && this.isSpawnSpotClear(pt.x, pt.y)) {
            const e = this.spawnEnemy("stalker", pt.x, pt.y);
            e.fade = 0;
            this.audio.play("alert");
          }
        }
      }
    }
  }

  isSpawnSpotClear(x, y) {
    if (!this.world.isLandAt(x, y)) return false;
    if (this.circleHitsBuilding(x, y, 16)) return false;
    for (const b of this.buildings) {
      if (b.type === "campfire" && b.lit !== false && dist(x, y, b.x, b.y) < 90) return false;
    }
    return true;
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      updateEnemy(e, this, dt);
      if (dist(e.x, e.y, p.x, p.y) > 1600) e.remove = true;
    }
    this.enemies = this.enemies.filter((e) => !e.dead && !e.remove);
  }

  /* ==========================================================
     AMBIENCE & WORLD REGROWTH
     ========================================================== */

  fillAmbient() {
    this.ambient = [];
    for (let i = 0; i < 26; i++) {
      this.ambient.push(this.makeAmbient(true));
    }
  }

  makeAmbient(anywhere = false) {
    const p = this.player || { x: WORLD_PX / 2, y: WORLD_PX / 2 };
    const a = Math.random() * Math.PI * 2;
    const r = anywhere ? 20 + Math.random() * 240 : 220 + Math.random() * 80;
    return {
      x: p.x + Math.cos(a) * r,
      y: p.y + Math.sin(a) * r,
      kind: Math.random() < 0.62 ? "butterfly" : "firefly",
      phase: Math.random() * Math.PI * 2,
      angle: Math.random() * Math.PI * 2,
      speed: 4 + Math.random() * 10,
      color: Math.random() < 0.5 ? "#ffe37a" : Math.random() < 0.5 ? "#ffb3d1" : "#d8f5ff",
      turn: Math.random() * 2,
    };
  }

  updateAmbient(dt) {
    const p = this.player;
    if (!p) return;
    if (this.ambient.length < 26) this.ambient.push(this.makeAmbient());
    for (let i = 0; i < this.ambient.length; i++) {
      const a = this.ambient[i];
      a.turn -= dt;
      if (a.turn <= 0) {
        a.turn = 0.6 + Math.random() * 1.8;
        a.angle += (Math.random() - 0.5) * 2.4;
      }
      a.x += Math.cos(a.angle) * a.speed * dt;
      a.y += Math.sin(a.angle) * a.speed * dt * 0.7;
      if (dist(a.x, a.y, p.x, p.y) > 320) {
        this.ambient[i] = this.makeAmbient();
      }
    }
    // drifting leaves and pollen
    if (Math.random() < dt * 2.4) {
      this.spawnParticle(p.x + (Math.random() - 0.5) * 360, p.y + (Math.random() - 0.5) * 220, {
        color: Math.random() < 0.5 ? "#9fd47a" : "#e7d8a5",
        size: 1, life: 3 + Math.random() * 2,
        vx: 8 + Math.random() * 10, vy: 4 + Math.random() * 5, type: "leaf",
      });
    }
  }

  updateRegrow() {
    const now = this.elapsed;
    for (const o of this.world.objects) {
      if (!o.alive && o.regrowAt > 0 && now >= o.regrowAt) {
        o.alive = true;
        o.hp = o.maxHp;
        o.regrowAt = 0;
        for (let i = 0; i < 4; i++) {
          this.spawnParticle(o.x, o.y - 4, {
            color: "#b8ea8a", size: 1, life: 0.6, vx: (Math.random() - 0.5) * 20,
            vy: -Math.random() * 20, type: "dot",
          });
        }
      }
    }
  }

  /* ==========================================================
     OBJECTIVES
     ========================================================== */

  checkObjectives() {
    if (!this.world) return;
    let changed = false;
    while (this.objectivesIndex < OBJECTIVES.length) {
      const obj = OBJECTIVES[this.objectivesIndex];
      if (!obj.check(this)) break;
      this.completedObjectives.push(obj.id);
      this.objectivesIndex += 1;
      changed = true;
      this.audio.play("objective");
      const next = OBJECTIVES[this.objectivesIndex];
      this.ui.toast("Journal updated", "gold", next ? `Next: ${next.text}` : "Every entry complete. The island is yours.");
      this.ui.showBanner("Journal updated");
    }
    if (changed) {
      this.ui.updateHUD(this);
      this.saveGame(false);
      if (this.objectivesIndex >= OBJECTIVES.length) {
        this.ui.toast("Island mastery achieved.", "gold", "You have survived everything this place has thrown at you.");
      }
    }
  }

  /* ==========================================================
     FORMATTING HELPERS FOR UI
     ========================================================== */

  getQuestState() {
    const obj = OBJECTIVES[this.objectivesIndex];
    if (!obj) {
      return { text: "All journal entries complete — live as long as you can.", progress: "★", done: true };
    }
    let progress = "—";
    try {
      progress = obj.progress(this);
    } catch {
      progress = "";
    }
    return { text: obj.text, progress, done: false };
  }

  getStatusLabel() {
    return `Day ${this.day} · ${this.phase.charAt(0).toUpperCase() + this.phase.slice(1)}`;
  }

  getEquippedName() {
    return (TOOL_POWER[this.equipped] || TOOL_POWER.hand).name;
  }

  // __ACTIONS_END__
}
