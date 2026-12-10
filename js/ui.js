/* ============================================================
   DOM interface: HUD, menus, satchel, crafting, settings
   ============================================================ */

import { ITEMS, ITEM_ORDER, RECIPES, BUILDINGS, TOOL_POWER, SETTINGS_KEY, SAVE_KEY, META_KEY, VERSION } from "./config.js";
import { storage } from "./storage.js";
import { getIconURL } from "./icons.js";
import { formatTime } from "./utils.js";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const PHASE_ICON = { dawn: "🌅", day: "☀️", dusk: "🌇", night: "🌙" };

export class UI {
  constructor(game, audio, settings) {
    this.game = game;
    this.audio = audio;
    this.settings = settings;
    this.selectedItem = null;
    this.craftTab = "Tools";
    this.confirmCallback = null;
    this.bannerTimer = null;
    this.toastTimers = new Set();
    this.touchActive = false;
    this.settingsReturnToPause = false;
    this.lastPrompt = undefined;
    this.hotbarEls = [];
    this.slotDefs = [];
    this.cache = {};
    this.bind();
  }

  /* ---------------- element lookup & boot ---------------- */

  el(id) {
    if (!this.cache[id]) this.cache[id] = document.getElementById(id);
    return this.cache[id];
  }

  // Every menu action runs through this wrapper so one bad handler can never
  // leave the menu silently dead.
  on(target, type, fn) {
    const el = typeof target === "string" ? document.getElementById(target) : target;
    if (!el) {
      console.warn("[Island Survivor] missing element for", type, target);
      return null;
    }
    el.addEventListener(type, (event) => {
      try {
        fn(event);
      } catch (err) {
        this.fail(err);
      }
    });
    return el;
  }

  fail(err) {
    console.error("[Island Survivor] interface action failed", err);
    if (window.__islandFatal) window.__islandFatal("An interface action failed.", err);
  }

  bind() {
    const clickSound = () => {
      this.audio.unlock();
      this.audio.play("click");
    };

    this.on("btn-play", "click", () => {
      clickSound();
      this.audio.init();
      this.audio.startMusic();
      const save = this.game.getSave();
      if (save) {
        this.confirm(
          "Start a new journey?",
          "Your current island save will be overwritten. There is no way back across the sea.",
          () => {
            if (this.game.startNewGame()) this.afterGameStart();
          },
          "Start fresh",
        );
      } else if (this.game.startNewGame()) {
        this.afterGameStart();
      }
    });

    this.on("btn-continue", "click", () => {
      clickSound();
      this.audio.init();
      this.audio.startMusic();
      if (!this.game.getSave()) {
        this.game.hasSave = false;
        this.renderMenu(this.game.meta, false);
        this.toast("No saved journey found.", "warn", "Start a New Game to strand yourself on the island.");
        return;
      }
      const ok = this.game.loadGame();
      if (ok) {
        this.afterGameStart();
      } else {
        this.game.hasSave = false;
        this.renderMenu(this.game.meta, false);
      }
    });

    this.on("btn-settings", "click", () => {
      clickSound();
      this.openSettings(false);
    });

    this.on("btn-sound", "click", () => {
      clickSound();
      this.game.toggleMute();
    });

    this.on("btn-bag", "click", () => {
      clickSound();
      if (this.isOpen("inventory")) this.closeInventory();
      else this.openInventory();
    });
    this.on("btn-craft", "click", () => {
      clickSound();
      if (this.isOpen("crafting")) this.closeCrafting();
      else this.openCrafting();
    });
    this.on("btn-menu", "click", () => {
      clickSound();
      if (this.game.mode === "playing") this.game.pauseGame();
    });

    this.on("btn-resume", "click", () => {
      clickSound();
      this.game.resumeGame();
    });
    this.on("btn-save", "click", () => {
      clickSound();
      this.game.saveGame(true);
      this.updatePauseInfo();
    });
    this.on("btn-pause-settings", "click", () => {
      clickSound();
      this.hidePause();
      this.openSettings(true);
    });
    this.on("btn-quit", "click", () => {
      clickSound();
      this.game.quitToMenu();
    });

    this.on("btn-respawn", "click", () => {
      clickSound();
      this.game.respawn();
    });

    this.on("btn-wipe", "click", () => {
      clickSound();
      this.confirm(
        "Erase your journey?",
        "This deletes your saved island, survival record and all progress in this browser.",
        () => {
          try {
            storage.removeItem(SAVE_KEY);
            storage.removeItem(META_KEY);
          } catch {
            /* ignore */
          }
          this.game.hasSave = false;
          this.game.meta = { bestDay: 0, bestKills: 0, runs: 0 };
          this.renderMenu(this.game.meta, false);
          this.toast("Save erased.", "warn", "A fresh island awaits.");
        },
        "Erase it",
      );
    });

    $$("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        clickSound();
        const which = btn.getAttribute("data-close");
        if (which === "inventory") this.closeInventory();
        else if (which === "crafting") this.closeCrafting();
        else if (which === "settings") this.closeSettings();
      });
    });

    // close when clicking the dark backdrop
    $$(".modal-layer").forEach((layer) => {
      layer.addEventListener("pointerdown", (e) => {
        if (e.target !== layer) return;
        if (layer.id === "confirm-modal") return;
        if (layer.id === "inventory-modal") this.closeInventory();
        else if (layer.id === "crafting-modal") this.closeCrafting();
        else if (layer.id === "settings-modal") this.closeSettings();
      });
    });

    this.on("confirm-cancel", "click", () => {
      clickSound();
      this.closeConfirm();
    });
    this.on("confirm-ok", "click", () => {
      clickSound();
      const cb = this.confirmCallback;
      this.confirmCallback = null;
      this.el("confirm-modal").classList.add("hidden");
      if (cb) cb();
    });

    // settings inputs
    const music = $("#set-music");
    const sfx = $("#set-sfx");
    const shake = $("#set-shake");
    music.addEventListener("input", () => this.applySettingsFromUI());
    sfx.addEventListener("input", () => this.applySettingsFromUI());
    shake.addEventListener("change", () => this.applySettingsFromUI());

    this.buildHotbar();
    this.syncSettingsUI();
    this.applyVersion();
    this.setupTouch();
  }

  /* Version lives in config.js (VERSION). This only paints it into the UI,
     so launching the game can never change it. */
  applyVersion() {
    const label = VERSION;
    for (const id of ["menu-version", "pause-version", "settings-version"]) {
      const el = document.getElementById(id);
      if (el) el.textContent = label;
    }
    const menuBadge = document.getElementById("menu-version");
    if (menuBadge) menuBadge.setAttribute("title", `Island Survivor ${label}`);
    document.title = `Island Survivor ${label}`;
    document.body.dataset.version = label;
  }

  saveSettings() {
    try {
      storage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
  }

  applySettingsFromUI() {
    this.audio.unlock();
    this.settings.music = Number($("#set-music").value);
    this.settings.sfx = Number($("#set-sfx").value);
    this.settings.shake = $("#set-shake").checked;
    $("#val-music").textContent = `${this.settings.music}%`;
    $("#val-sfx").textContent = `${this.settings.sfx}%`;
    this.audio.setVolumes(this.settings);
    if (!this.settings.muted && this.settings.music > 0) this.audio.startMusic();
    this.saveSettings();
    this.syncSoundButton();
  }

  syncSettingsUI() {
    const music = this.el("set-music");
    const sfx = this.el("set-sfx");
    const shake = this.el("set-shake");
    if (!music) return;
    music.value = this.settings.music;
    sfx.value = this.settings.sfx;
    shake.checked = !!this.settings.shake;
    this.el("val-music").textContent = `${this.settings.music}%`;
    this.el("val-sfx").textContent = `${this.settings.sfx}%`;
    this.syncSoundButton();
  }

  syncSoundButton() {
    const btn = this.el("btn-sound");
    if (!btn) return;
    btn.textContent = this.settings.muted ? "🔇" : "🔊";
    btn.classList.toggle("muted", !!this.settings.muted);
    btn.title = this.settings.muted ? "Sound muted" : "Sound on";
  }

  afterGameStart() {
    this.hideMenu();
    this.showHUD();
    this.closeAllModals();
    this.hideDeath();
    this.hidePause();
    this.setPrompt(null);
    this.setBuildBanner(null);
    this.updateHUD(this.game);
    this.updateTouchVisibility();
  }

  /* ---------------- menu ---------------- */

  showMenu(meta, hasSave) {
    this.hideHUD();
    this.renderMenu(meta, hasSave);
    this.el("menu-screen").classList.remove("hidden");
  }

  hideMenu() {
    this.el("menu-screen").classList.add("hidden");
  }

  renderMenu(meta, hasSave) {
    const save = this.game.getSave();
    const record = this.el("menu-record");
    const bestDay = meta?.bestDay || 0;
    const bestKills = meta?.bestKills || 0;
    if (record) {
      record.textContent = bestDay > 0
        ? `🌴 Longest stay: Day ${bestDay}  ·  Best hunt: ${bestKills} creatures`
        : "🌴 No journey yet — the island is waiting.";
    }
    const cont = this.el("btn-continue");
    const sub = this.el("continue-sub");
    if (hasSave && save) {
      cont.disabled = false;
      sub.textContent = `Day ${save.day || 1} · ${save.islandName || "Unknown island"}`;
    } else {
      cont.disabled = true;
      sub.textContent = "No journey saved yet";
    }
  }

  /* ---------------- HUD ---------------- */

  showHUD() {
    this.el("hud").classList.remove("hidden");
    this.updateTouchVisibility();
  }

  hideHUD() {
    this.el("hud").classList.add("hidden");
    this.el("touch-controls").classList.add("hidden");
  }

  updateHUD(game) {
    if (!game || !game.player || !game.world) return;
    const p = game.player;
    const hp = Math.max(0, Math.round(p.hp));
    const hunger = Math.max(0, Math.round(p.hunger));
    const stam = Math.max(0, Math.round(p.stamina));
    this.setBar("health", hp, p.maxHp, `${hp} / ${Math.round(p.maxHp)}`);
    this.setBar("hunger", hunger, 100, `${hunger}`);
    this.setBar("stamina", stam, 100, `${stam}`);

    const phase = game.phase;
    this.el("status-sub").textContent = `Day ${game.day} · ${phase.charAt(0).toUpperCase() + phase.slice(1)}`;
    this.el("day-label").textContent = `DAY ${game.day}`;
    this.el("day-time").textContent = formatTime(game.clock);
    this.el("day-orb").textContent = PHASE_ICON[phase] || "☀️";
    const pct = `${Math.round(game.clock * 100)}%`;
    this.el("clock-fill").style.width = pct;
    this.el("clock-sun").style.left = pct;

    const quest = game.getQuestState();
    this.el("quest-text").textContent = quest.text;
    this.el("quest-progress").textContent = quest.progress;
    this.el("quest-panel").classList.toggle("quest-complete", quest.done);

    const eq = game.getEquippedName();
    if (this.el("equipped-name").textContent !== eq) this.el("equipped-name").textContent = eq;
    this.el("equipped-hint").textContent = game.equipped === "hand" ? "1·2·3 equip tools" : "4 heal · 5 eat";

    this.updateHotbar(game);
    this.updatePauseInfo();
  }

  setBar(name, value, max, text) {
    const fill = this.el(`bar-${name}`);
    const label = this.el(`text-${name}`);
    if (!fill) return;
    fill.style.width = `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
    fill.classList.toggle("low", value / max < 0.25);
    label.textContent = text;
  }

  buildHotbar() {
    const defs = [
      { key: "1", tool: "axe", item: "axe", label: "Axe" },
      { key: "2", tool: "pickaxe", item: "pickaxe", label: "Pick" },
      { key: "3", tool: "spear", item: "spear", label: "Spear" },
      { key: "4", item: "bandage", label: "Heal" },
      { key: "5", item: "berry", label: "Food" },
    ];
    this.slotDefs = defs;
    const wrap = this.el("hotbar");
    wrap.innerHTML = "";
    this.hotbarEls = defs.map((d, i) => {
      const slot = document.createElement("button");
      slot.className = "slot";
      slot.type = "button";
      slot.innerHTML = `<span class="slot-key">${d.key}</span>
        <span class="slot-icon"></span>
        <span class="slot-count"></span>
        <span class="slot-name">${d.label}</span>`;
      slot.addEventListener("click", () => {
        this.audio.unlock();
        this.game.hotbarAction(i + 1);
      });
      wrap.appendChild(slot);
      return slot;
    });
  }

  updateHotbar(game) {
    const food = game.pickFood();
    this.slotDefs.forEach((def, i) => {
      const el = this.hotbarEls[i];
      if (!el) return;
      const icon = el.querySelector(".slot-icon");
      const count = el.querySelector(".slot-count");
      let itemId = def.item;
      let qty = null;
      let available = false;
      if (def.tool) {
        available = !!game.crafted[def.tool];
        itemId = def.tool;
        qty = "";
      } else if (def.key === "4") {
        qty = game.inv.bandage || 0;
        available = qty > 0;
      } else {
        itemId = food || "berry";
        qty = food ? game.inv[food] || 0 : 0;
        available = !!food;
      }
      icon.style.backgroundImage = `url("${getIconURL(itemId)}")`;
      count.textContent = qty === null ? "" : available ? String(qty) : "";
      el.classList.toggle("empty", !available);
      el.classList.toggle("equipped", def.tool ? game.equipped === def.tool : false);
      el.title = available ? `${ITEMS[itemId]?.name || def.label} — press ${def.key}` : `${def.label} — not available yet`;
    });
  }

  setPrompt(label) {
    const prompt = this.el("prompt");
    if (!prompt) return;
    if (label === this.lastPrompt) return;
    this.lastPrompt = label;
    if (!label) {
      prompt.classList.add("hidden");
      return;
    }
    this.el("prompt-text").textContent = label;
    prompt.classList.remove("hidden");
  }

  setBuildBanner(name) {
    const banner = this.el("build-banner");
    if (!banner) return;
    if (!name) {
      banner.classList.add("hidden");
      return;
    }
    this.el("build-name").textContent = name;
    banner.classList.remove("hidden");
  }

  showBanner(text) {
    const banner = this.el("event-banner");
    if (!banner) return;
    this.el("event-banner-text").textContent = text;
    banner.classList.remove("hidden");
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => banner.classList.add("hidden"), 2600);
  }

  toast(text, kind = "", sub = "") {
    const stack = this.el("toast-stack");
    if (!stack) return;
    while (stack.children.length >= 4) stack.removeChild(stack.firstChild);
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    const title = document.createElement("div");
    title.textContent = text;
    el.appendChild(title);
    if (sub) {
      const small = document.createElement("small");
      small.textContent = sub;
      el.appendChild(small);
    }
    stack.appendChild(el);
    const timer = setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(10px)";
      el.style.transition = "opacity 0.25s, transform 0.25s";
      setTimeout(() => el.remove(), 260);
      this.toastTimers.delete(timer);
    }, 4200);
    this.toastTimers.add(timer);
  }

  flashDamage() {
    const flash = this.el("damage-flash");
    if (!flash) return;
    flash.classList.add("on");
    setTimeout(() => flash.classList.remove("on"), 130);
  }

  fadeSleep(on) {
    const fade = this.el("fade");
    if (!fade) return;
    fade.classList.toggle("show", !!on);
  }

  /* ---------------- modal helpers ---------------- */

  isOpen(name) {
    const map = {
      inventory: "inventory-modal",
      crafting: "crafting-modal",
      settings: "settings-modal",
      pause: "pause-modal",
      confirm: "confirm-modal",
    };
    const el = this.el(map[name]);
    return !!el && !el.classList.contains("hidden");
  }

  anyModalOpen() {
    return this.isOpen("inventory") || this.isOpen("crafting") || this.isOpen("settings") || this.isOpen("pause") || this.isOpen("confirm");
  }

  closeAllModals() {
    this.el("inventory-modal").classList.add("hidden");
    this.el("crafting-modal").classList.add("hidden");
    this.el("settings-modal").classList.add("hidden");
    this.el("confirm-modal").classList.add("hidden");
    this.setPrompt(null);
    this.settingsReturnToPause = false;
  }

  openInventory() {
    if (this.game.mode !== "playing") return;
    this.audio.unlock();
    this.audio.play("click");
    this.el("crafting-modal").classList.add("hidden");
    this.el("inventory-modal").classList.remove("hidden");
    this.setPrompt(null);
    this.updateInventory();
  }

  closeInventory() {
    this.el("inventory-modal").classList.add("hidden");
    this.audio.play("click");
  }

  openCrafting() {
    if (this.game.mode !== "playing") return;
    this.audio.unlock();
    this.audio.play("click");
    this.el("inventory-modal").classList.add("hidden");
    this.el("crafting-modal").classList.remove("hidden");
    this.setPrompt(null);
    this.updateCrafting();
  }

  closeCrafting() {
    this.el("crafting-modal").classList.add("hidden");
    this.audio.play("click");
  }

  openSettings(fromPause) {
    this.settingsReturnToPause = !!fromPause;
    if (fromPause) this.hidePause();
    this.syncSettingsUI();
    this.el("settings-modal").classList.remove("hidden");
    this.setPrompt(null);
  }

  closeSettings() {
    this.el("settings-modal").classList.add("hidden");
    this.audio.play("click");
    if (this.settingsReturnToPause && this.game.mode === "paused") {
      this.settingsReturnToPause = false;
      this.showPause();
    }
  }

  confirm(title, message, callback, okLabel = "Confirm") {
    this.confirmCallback = callback;
    this.el("confirm-title").textContent = title;
    this.el("confirm-message").textContent = message;
    this.el("confirm-ok").textContent = okLabel;
    this.el("confirm-modal").classList.remove("hidden");
  }

  closeConfirm() {
    this.confirmCallback = null;
    this.el("confirm-modal").classList.add("hidden");
  }

  showPause() {
    this.el("pause-modal").classList.remove("hidden");
    this.setPrompt(null);
    this.updatePauseInfo();
  }

  hidePause() {
    this.el("pause-modal").classList.add("hidden");
  }

  updatePauseInfo() {
    const el = this.el("pause-day");
    if (!el || !this.game.player) return;
    el.textContent = `Day ${this.game.day} · ${formatTime(this.game.clock)}`;
  }

  showDeath(data) {
    this.el("death-screen").classList.remove("hidden");
    this.el("death-cause").textContent = data.cause || "The island is unforgiving.";
    this.el("death-days").textContent = data.day;
    this.el("death-wood").textContent = data.wood;
    this.el("death-kills").textContent = data.kills;
    this.el("death-built").textContent = data.built;
    this.el("death-days").textContent = data.day;
    this.setPrompt(null);
  }

  hideDeath() {
    this.el("death-screen").classList.add("hidden");
  }

  /* ---------------- inventory ---------------- */

  onInventoryChanged() {
    this.updateInventory();
    this.updateCrafting();
    this.updateHUD(this.game);
  }

  updateInventory(force = false) {
    if (!force && !this.isOpen("inventory")) return;
    const grid = this.el("inv-grid");
    const empty = this.el("inv-empty");
    if (!grid) return;
    const list = this.game.getInventoryList();
    const selectedStillExists = this.selectedItem && list.some((it) => it.id === this.selectedItem);
    if (!selectedStillExists) this.selectedItem = list[0]?.id || null;

    grid.innerHTML = "";
    if (!list.length) {
      empty.classList.remove("hidden");
      grid.classList.add("hidden");
    } else {
      empty.classList.add("hidden");
      grid.classList.remove("hidden");
      for (const entry of list) {
        const item = ITEMS[entry.id];
        if (!item) continue;
        const card = document.createElement("button");
        card.type = "button";
        card.className = "inv-item" + (this.selectedItem === entry.id ? " selected" : "");
        const badge = item.category === "tool" ? '<span class="item-badge">TOOL</span>' : "";
        card.innerHTML = `${badge}<span class="item-qty">${entry.qty}</span>
          <span class="item-art" style="background-image:url('${getIconURL(entry.id)}')"></span>
          <span class="item-name">${item.name}</span>`;
        card.addEventListener("click", () => {
          this.selectedItem = entry.id;
          this.audio.play("click");
          this.updateInventory(true);
        });
        card.addEventListener("dblclick", () => this.game.useItem(entry.id));
        grid.appendChild(card);
      }
    }

    this.el("inv-capacity").textContent = `${list.length} / 12 item kinds`;
    this.renderItemDetail();
  }

  renderItemDetail() {
    const icon = this.el("detail-icon");
    const name = this.el("detail-name");
    const desc = this.el("detail-desc");
    const actions = this.el("detail-actions");
    if (!icon || !name) return;
    const id = this.selectedItem;
    if (!id) {
      icon.style.backgroundImage = "";
      icon.textContent = "🎒";
      name.textContent = "Satchel";
      desc.textContent = "Select an item to inspect it.";
      actions.innerHTML = "";
      return;
    }
    const item = ITEMS[id];
    if (!item) return;
    const owned = this.game.getItemCount(id);
    icon.textContent = "";
    icon.style.backgroundImage = `url("${getIconURL(id)}")`;
    icon.style.backgroundSize = "38px 38px";
    icon.style.backgroundPosition = "center";
    icon.style.backgroundRepeat = "no-repeat";
    icon.style.imageRendering = "pixelated";
    name.textContent = `${item.name}${item.category === "tool" ? "" : ` ×${owned}`}`;
    desc.textContent = item.desc;
    actions.innerHTML = "";

    if (item.category === "tool") {
      if (this.game.crafted[id]) {
        const equipped = this.game.equipped === id;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-secondary btn-small";
        btn.textContent = equipped ? "Equipped" : "Equip tool";
        btn.disabled = equipped;
        btn.addEventListener("click", () => {
          this.game.equip(id);
          this.updateInventory(true);
        });
        actions.appendChild(btn);
      } else {
        const p = document.createElement("p");
        p.className = "detail-empty";
        p.textContent = "Not crafted yet. Open crafting to make it.";
        actions.appendChild(p);
      }
    } else if (item.category === "food" || item.category === "healing") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-primary btn-small";
      btn.textContent = id === "bandage" ? "Apply bandage" : "Eat";
      btn.addEventListener("click", () => {
        this.game.useItem(id);
        this.updateInventory(true);
        this.updateHUD(this.game);
      });
      actions.appendChild(btn);
      if (id === "meat_raw") {
        const hint = document.createElement("p");
        hint.className = "detail-empty";
        hint.textContent = "Better cooked at a campfire.";
        actions.appendChild(hint);
      }
    } else {
      const p = document.createElement("p");
      p.className = "detail-empty";
      p.textContent = "Crafting material. Press C to see what it can become.";
      actions.appendChild(p);
    }
  }

  /* ---------------- crafting ---------------- */

  updateCrafting(force = false) {
    if (!force && !this.isOpen("crafting")) return;
    const tabs = ["Tools", "Survival", "Buildings"];
    const tabEl = this.el("craft-tabs");
    tabEl.innerHTML = "";
    for (const tab of tabs) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `craft-tab${this.craftTab === tab ? " active" : ""}`;
      b.textContent = tab;
      b.addEventListener("click", () => {
        this.craftTab = tab;
        this.audio.play("click");
        this.updateCrafting(true);
      });
      tabEl.appendChild(b);
    }

    const grid = this.el("craft-grid");
    grid.innerHTML = "";
    const recipes = RECIPES.filter((r) => r.tab === this.craftTab);
    for (const r of recipes) {
      const blocked = this.game.recipeBlockedReason(r);
      const crafted = r.result.type === "tool" && this.game.crafted[r.result.tool];
      const card = document.createElement("div");
      card.className = `recipe${blocked ? " locked" : ""}`;
      const costs = Object.entries(r.cost)
        .map(([item, qty]) => {
          const have = this.game.inv[item] || 0;
          const cls = have >= qty ? "owned" : "missing";
          return `<span class="cost ${cls}" title="${ITEMS[item]?.name}: need ${qty}, have ${have}">
            <img src="${getIconURL(item)}" alt="">${have}/${qty}</span>`;
        })
        .join("");
      const kindLabel = r.result.type === "tool" ? "Tool" : r.result.type === "building" ? "Build" : "Item";
      const placeLabel = r.result.type === "building" ? "Place" : crafted ? "Crafted ✓" : "Craft";
      card.innerHTML = `
        <div class="recipe-art" style="background-image:url('${getIconURL(r.icon)}')"></div>
        <div class="recipe-body">
          <div class="recipe-top"><span class="recipe-name">${r.name}</span><span class="recipe-kind">${kindLabel}</span></div>
          <div class="recipe-desc">${r.desc}</div>
          <div class="recipe-costs">${costs}</div>
          ${blocked ? `<div class="recipe-lock">${blocked}</div>` : ""}
          <button type="button" class="craft-btn" ${blocked ? "disabled" : ""}>${blocked === "Already crafted" ? "Crafted ✓" : placeLabel}</button>
        </div>`;
      const btn = card.querySelector(".craft-btn");
      btn.addEventListener("click", () => {
        if (blocked) {
          this.audio.play("error");
          return;
        }
        this.game.craft(r.id);
        this.updateCrafting(true);
        this.updateInventory(true);
      });
      grid.appendChild(card);
    }
    this.el("craft-footnote").textContent = this.craftTab === "Buildings"
      ? "Placed buildings appear in the world. Left-click to place, right-click to cancel."
      : "Cooked meals restore far more health than raw food.";
  }

  /* ---------------- touch ---------------- */

  setupTouch() {
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    this.touchActive = coarse || "ontouchstart" in window;
    if (!this.touchActive) return;
    this.el("touch-controls").classList.remove("hidden");

    const stick = this.el("touch-stick");
    const knob = this.el("stick-knob");
    let active = false;
    let pointerId = null;

    const moveStick = (e) => {
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const max = rect.width * 0.38;
      const d = Math.hypot(dx, dy);
      if (d > max) {
        dx = (dx / d) * max;
        dy = (dy / d) * max;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.game.setTouchVector(dx / max, dy / max);
    };

    stick.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      active = true;
      pointerId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      moveStick(e);
    });
    stick.addEventListener("pointermove", (e) => {
      if (!active || e.pointerId !== pointerId) return;
      e.preventDefault();
      moveStick(e);
    });
    const endStick = () => {
      active = false;
      knob.style.transform = "translate(-50%, -50%)";
      this.game.setTouchVector(0, 0);
    };
    stick.addEventListener("pointerup", endStick);
    stick.addEventListener("pointercancel", endStick);

    const bindButton = (id, fn) => {
      const b = this.el(id);
      if (!b) return;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        fn();
      });
    };
    bindButton("touch-attack", () => this.game.touchAttack());
    bindButton("touch-interact", () => this.game.touchInteract());
    bindButton("touch-bag", () => this.openInventory());
    bindButton("touch-craft", () => this.openCrafting());
  }

  updateTouchVisibility() {
    const tc = this.el("touch-controls");
    if (!tc) return;
    const inGame = this.game.mode === "playing" || this.game.mode === "paused" || this.game.mode === "dead";
    const hudVisible = !this.el("hud").classList.contains("hidden");
    tc.classList.toggle("hidden", !(this.touchActive && hudVisible && inGame));
  }
}
