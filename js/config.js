/* ============================================================
   Static game data — tuning knobs, items, recipes, objectives
   ============================================================ */

/* ------------------------------------------------------------
   VERSION — the single source of truth for the whole game.

   Bump rules (never decrease, never reset on a new game, and
   never bump just for launching):
     bug fix                → +0.01   (0.01v → 0.02v)
     small improvement      → +0.01
     new items              → +0.1    (0.03v → 0.13v)
     new crafting recipe    → +0.1
     new building           → +0.1
     new animal / enemy     → +0.1
     new major game system  → +0.1

   Every bump must get an entry in CHANGELOG.md.
   ------------------------------------------------------------ */
export const VERSION = "0.01v";

export const TILE = 16;
export const MAP_TILES = 150;
export const WORLD_PX = TILE * MAP_TILES;
export const VIEW_W = 480;
export const VIEW_H = 270;
export const DAY_LENGTH = 300; // seconds for a full 24h cycle
export const SAVE_KEY = "island-survivor.save.v1";
export const META_KEY = "island-survivor.meta.v1";
export const SETTINGS_KEY = "island-survivor.settings.v1";

export const T = {
  DEEP: 0,
  SHALLOW: 1,
  SAND: 2,
  GRASS: 3,
  JUNGLE: 4,
  ROCK: 5,
  RIVER: 6,
  CLIFF: 7,
};

// solid = blocks movement, slow = movement multiplier, water = splash footstep
export const TILE_DATA = [
  { id: "deep", solid: true, slow: 0, water: true },
  { id: "shallow", solid: false, slow: 0.55, water: true },
  { id: "sand", solid: false, slow: 0.96, water: false },
  { id: "grass", solid: false, slow: 1, water: false },
  { id: "jungle", solid: false, slow: 0.86, water: false },
  { id: "rock", solid: false, slow: 0.9, water: false },
  { id: "river", solid: false, slow: 0.48, water: true },
  { id: "cliff", solid: true, slow: 0, water: false },
];

export const ITEMS = {
  wood: {
    name: "Driftwood",
    desc: "Sun-bleached timber. The backbone of every tool, wall and fire on this island.",
    icon: "wood",
    category: "resource",
  },
  stone: {
    name: "Stone",
    desc: "Sharp volcanic rock. Good for axe heads, fire rings and sturdy foundations.",
    icon: "stone",
    category: "resource",
  },
  fiber: {
    name: "Palm Fiber",
    desc: "Tough green strands stripped from beach grass. Binds wood to stone.",
    icon: "fiber",
    category: "resource",
  },
  berry: {
    name: "Wild Berries",
    desc: "Tart jungle berries. Restores 8 hunger and a little health.",
    icon: "berry",
    category: "food",
    use: { hunger: 8, health: 2, stamina: 4 },
  },
  coconut: {
    name: "Coconut",
    desc: "A heavy green coconut. Crack it open for a sweet, filling drink.",
    icon: "coconut",
    category: "food",
    use: { hunger: 16, health: 2, stamina: 8 },
  },
  meat_raw: {
    name: "Raw Meat",
    desc: "Fresh game. Eating it raw is a bad idea — cook it at a campfire.",
    icon: "meat_raw",
    category: "food",
    use: { hunger: 6, health: -6 },
  },
  meat_cooked: {
    name: "Cooked Meat",
    desc: "Smoky and rich. The best meal the island can offer.",
    icon: "meat_cooked",
    category: "food",
    use: { hunger: 38, health: 10, stamina: 12 },
  },
  hide: {
    name: "Hide",
    desc: "Tough animal hide. Warm, resistant, and useful for repairs.",
    icon: "hide",
    category: "resource",
  },
  axe: {
    name: "Stone Axe",
    desc: "A knapped stone head lashed to driftwood. Fells palms and broadleaf trees fast.",
    icon: "axe",
    category: "tool",
    tool: "axe",
    damage: 13,
  },
  pickaxe: {
    name: "Stone Pickaxe",
    desc: "Chisel-tipped pick. The only sensible way to break island boulders.",
    icon: "pickaxe",
    category: "tool",
    tool: "pickaxe",
    damage: 10,
  },
  spear: {
    name: "Hunting Spear",
    desc: "A long fire-hardened spear. Keeps crabs, boars and night things at bay.",
    icon: "spear",
    category: "tool",
    tool: "spear",
    damage: 22,
  },
  bandage: {
    name: "Palm Bandage",
    desc: "Woven fiber and healing sap. Restores 28 health instantly.",
    icon: "bandage",
    category: "healing",
    use: { health: 28 },
    consume: true,
  },
};

export const ITEM_ORDER = [
  "wood", "stone", "fiber", "berry", "coconut", "meat_raw", "meat_cooked",
  "hide", "axe", "pickaxe", "spear", "bandage",
];

// Tool stats when gathered
export const TOOL_POWER = {
  hand: { tree: 7, rock: 2, speed: 0.5, stamina: 3, name: "Bare Hands", damage: 6 },
  axe: { tree: 24, rock: 5, speed: 0.62, stamina: 4, name: "Stone Axe", damage: 13 },
  pickaxe: { tree: 8, rock: 28, speed: 0.58, stamina: 4, name: "Stone Pickaxe", damage: 10 },
  spear: { tree: 9, rock: 4, speed: 0.55, stamina: 5, name: "Hunting Spear", damage: 22 },
};

export const OBJECT_TYPES = {
  palm: {
    name: "Palm Tree", verb: "Chop palm", tool: "tree", hp: 42, solid: true, radius: 5.5,
    drop: { wood: 3, coconut: 1 }, regrow: 190, shake: 1.2,
  },
  tree: {
    name: "Broadleaf Tree", verb: "Chop tree", tool: "tree", hp: 62, solid: true, radius: 6.5,
    drop: { wood: 5, fiber: 1 }, regrow: 230, shake: 1.6,
  },
  rock: {
    name: "Boulder", verb: "Mine rock", tool: "rock", hp: 74, solid: true, radius: 7,
    drop: { stone: 4, fiber: 0 }, regrow: 320, shake: 2,
  },
  bush: {
    name: "Berry Bush", verb: "Pick berries", tool: "tree", hp: 1, solid: false, radius: 5,
    drop: { berry: 2, fiber: 1 }, regrow: 85, shake: 0.4,
  },
  fiber: {
    name: "Beach Grass", verb: "Gather fiber", tool: "tree", hp: 1, solid: false, radius: 4,
    drop: { fiber: 2 }, regrow: 70, shake: 0.3,
  },
  driftwood: {
    name: "Driftwood", verb: "Collect wood", tool: "tree", hp: 1, solid: false, radius: 5,
    drop: { wood: 2 }, regrow: 160, shake: 0.3,
  },
};

export const RECIPES = [
  {
    id: "axe", tab: "Tools", name: "Stone Axe", icon: "axe", unique: true,
    desc: "Chop trees far faster and hit harder.",
    cost: { wood: 3, stone: 2, fiber: 2 },
    result: { type: "tool", tool: "axe" },
  },
  {
    id: "pickaxe", tab: "Tools", name: "Stone Pickaxe", icon: "pickaxe", unique: true,
    desc: "Break boulders for stone — and defend yourself.",
    cost: { wood: 3, stone: 3, fiber: 2 },
    result: { type: "tool", tool: "pickaxe" },
  },
  {
    id: "spear", tab: "Tools", name: "Hunting Spear", icon: "spear", unique: true,
    desc: "Long reach, heavy damage. Night stalkers fear it.",
    cost: { wood: 4, stone: 2, fiber: 2 },
    result: { type: "tool", tool: "spear" },
  },
  {
    id: "bandage", tab: "Survival", name: "Palm Bandage", icon: "bandage",
    desc: "Restores 28 health. Keep two in your bag.",
    cost: { fiber: 2, berry: 1 },
    result: { type: "item", item: "bandage", qty: 1 },
  },
  {
    id: "cook", tab: "Survival", name: "Cook Meat", icon: "meat_cooked",
    desc: "Cooks one raw meat into a filling meal.",
    cost: { meat_raw: 1 },
    result: { type: "item", item: "meat_cooked", qty: 1 },
    requiresFire: true,
  },
  {
    id: "campfire", tab: "Buildings", name: "Campfire", icon: "campfire", unique: true,
    desc: "Light, warmth and cooking. Repels night creatures from its glow.",
    cost: { wood: 6, stone: 4 },
    result: { type: "building", building: "campfire" },
  },
  {
    id: "wall", tab: "Buildings", name: "Palisade Wall", icon: "wall",
    desc: "A sturdy log wall to fence in your camp.",
    cost: { wood: 3, fiber: 1 },
    result: { type: "building", building: "wall" },
  },
  {
    id: "shelter", tab: "Buildings", name: "Survival Shelter", icon: "shelter", unique: true,
    desc: "Sleep safely until dawn. Serves as your respawn point.",
    cost: { wood: 20, stone: 12, fiber: 8 },
    result: { type: "building", building: "shelter" },
  },
];

export const BUILDINGS = {
  campfire: {
    name: "Campfire", w: 1, h: 1, solid: false, radius: 7, light: 100, verb: "Cook at fire",
  },
  wall: {
    name: "Palisade Wall", w: 1, h: 1, solid: true, radius: 8, light: 0, verb: null,
  },
  shelter: {
    name: "Survival Shelter", w: 2, h: 2, solid: true, radius: 18, light: 46, verb: "Sleep until dawn",
  },
};

export const OBJECTIVES = [
  {
    id: "wood", text: "Gather 5 driftwood from palms and the beach",
    check: (g) => g.inv.wood >= 5,
    progress: (g) => `${Math.min(g.inv.wood, 5)} / 5`,
  },
  {
    id: "axe", text: "Craft a Stone Axe",
    check: (g) => !!g.crafted.axe,
    progress: (g) => (g.crafted.axe ? "✓" : "—"),
  },
  {
    id: "spear", text: "Craft a Hunting Spear",
    check: (g) => !!g.crafted.spear,
    progress: (g) => (g.crafted.spear ? "✓" : "—"),
  },
  {
    id: "campfire", text: "Build a campfire to hold back the dark",
    check: (g) => g.buildings.some((b) => b.type === "campfire"),
    progress: (g) => (g.buildings.some((b) => b.type === "campfire") ? "✓" : "—"),
  },
  {
    id: "cook", text: "Cook a meal at your campfire and eat it",
    check: (g) => g.stats.cookedEaten >= 1,
    progress: (g) => `${Math.min(g.stats.cookedEaten, 1)} / 1`,
  },
  {
    id: "shelter", text: "Raise a Survival Shelter",
    check: (g) => g.buildings.some((b) => b.type === "shelter"),
    progress: (g) => (g.buildings.some((b) => b.type === "shelter") ? "✓" : "—"),
  },
  {
    id: "night", text: "Survive a night on the island",
    check: (g) => g.stats.nightsSurvived >= 1,
    progress: (g) => `${Math.min(g.stats.nightsSurvived, 1)} / 1`,
  },
  {
    id: "stalker", text: "Slay a night stalker",
    check: (g) => g.stats.stalkersKilled >= 1,
    progress: (g) => `${Math.min(g.stats.stalkersKilled, 1)} / 1`,
  },
];

export const DAY_PHASES = [
  { id: "dawn", label: "Dawn", from: 5, to: 7.5, icon: "🌅" },
  { id: "day", label: "Day", from: 7.5, to: 17.5, icon: "☀️" },
  { id: "dusk", label: "Dusk", from: 17.5, to: 20, icon: "🌇" },
  { id: "night", label: "Night", from: 20, to: 29, icon: "🌙" },
];

export const DEFAULT_SETTINGS = { music: 55, sfx: 80, shake: true, muted: false };

export const START_INV = { wood: 0, stone: 0, fiber: 0, berry: 0, coconut: 0, meat_raw: 0, meat_cooked: 0, hide: 0, bandage: 0 };
