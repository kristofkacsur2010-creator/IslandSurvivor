/* ============================================================
   Hand-drawn 16x16 pixel icons, exported as data URLs for the UI
   ============================================================ */

const cache = new Map();

const COL = {
  ink: "#20170f",
  inkSoft: "#3a2a1c",
  wood: "#9a6335",
  woodDark: "#6d4223",
  woodLight: "#c98f52",
  woodCut: "#e2b477",
  stone: "#8d969d",
  stoneDark: "#5d666e",
  stoneLight: "#bcc4c8",
  fiber: "#7cc95b",
  fiberDark: "#4c8f3c",
  fiberLight: "#b8ea8a",
  berry: "#e8554f",
  berryDark: "#a83038",
  berryLight: "#ff9d8a",
  meat: "#e87d7d",
  meatDark: "#b5515c",
  fat: "#f5e3c8",
  cooked: "#a9603a",
  cookedDark: "#74401f",
  hide: "#d9a86c",
  hideDark: "#a4773f",
  flame: "#ffb23e",
  flameLight: "#ffe17a",
  flameRed: "#ef5a2a",
  cream: "#f6ead0",
  leaf: "#57b567",
};

function painter(ctx) {
  const p = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  p.poly = (pts, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  p.line = (x1, y1, x2, y2, c, w = 1) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  p.circle = (cx, cy, r, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  return p;
}

const DRAW = {
  wood(p) {
    // upper log
    p.poly([[3, 7], [12, 4], [14, 7], [5, 10]], COL.ink);
    p.poly([[4, 6], [12, 3.4], [13, 6], [5, 8.6]], COL.wood);
    p.poly([[4, 6], [12, 3.4], [12.4, 4.5], [4.4, 7.2]], COL.woodLight);
    p.circle(12.4, 4.8, 1.5, COL.woodCut);
    p.circle(12.4, 4.8, 0.6, COL.woodDark);
    // lower log
    p.poly([[2, 12], [11, 9], [13.4, 11.6], [4.6, 14.6]], COL.ink);
    p.poly([[3, 11.3], [11, 8.6], [12.5, 11], [4.6, 13.8]], COL.woodDark);
    p.line(4.5, 11.8, 11.5, 9.4, COL.wood, 1.4);
    p.circle(11.9, 10.1, 1.4, COL.woodCut);
    p.circle(11.9, 10.1, 0.5, COL.woodDark);
  },
  stone(p) {
    p.poly([[3, 13], [2.4, 8], [5, 4], [9, 2.6], [13, 5], [14, 10], [11, 13.4], [6, 14]], COL.ink);
    p.poly([[3.6, 11.6], [3.4, 8], [5.6, 4.8], [9, 3.4], [12, 5.4], [12.8, 9.6], [10.2, 12.4], [6.2, 12.9]], COL.stone);
    p.poly([[5, 5], [9, 3.4], [11.6, 5.2], [10, 7.4], [5.8, 7]], COL.stoneLight);
    p.poly([[4.6, 10], [6.4, 8.2], [8, 9], [7, 11.6], [5.2, 12.2]], COL.stoneDark);
    p.line(9.4, 8.6, 11.6, 10.4, COL.stoneDark, 0.8);
  },
  fiber(p) {
    const strands = [
      [8, 14, 5, 9, 3, 4],
      [8.4, 14, 9, 8, 7.5, 2.6],
      [8.2, 14, 11, 9.4, 12.5, 4.4],
      [7.8, 14, 6.6, 9.6, 4.4, 7.6],
      [8.6, 14, 10.4, 10, 10, 6.2],
    ];
    for (const [x1, y1, cx, cy, x2, y2] of strands) {
      p.line(x1, y1, cx, cy, COL.fiberDark, 1.4);
      p.line(cx, cy, x2, y2, COL.fiber, 1.2);
      p.poly([[x2 - 1, y2 + 1], [x2 + 0.5, y2 - 1.4], [x2 + 1.3, y2 + 1]], COL.fiberLight);
    }
    p.line(6.4, 13.4, 9.6, 13.4, COL.fiberDark, 1.2);
  },
  berry(p) {
    p.poly([[8, 7], [4, 7.6], [2.4, 5.4], [4.4, 3.8], [7.4, 4.8]], COL.leaf);
    p.poly([[8.2, 6.6], [12, 5.8], [13.8, 3.8], [12, 2.6], [9.4, 4.4]], COL.leaf);
    p.line(8, 8, 8, 4.4, COL.fiberDark, 0.9);
    p.circle(6.2, 9.6, 2.6, COL.inkSoft);
    p.circle(10.6, 9.2, 2.8, COL.inkSoft);
    p.circle(8.2, 12.2, 2.7, COL.inkSoft);
    p.circle(6.2, 9.4, 2.2, COL.berry);
    p.circle(10.4, 9, 2.3, COL.berry);
    p.circle(8.2, 11.9, 2.3, COL.berryDark);
    p.circle(5.6, 8.6, 0.7, COL.berryLight);
    p.circle(9.8, 8.2, 0.7, COL.berryLight);
    p.circle(7.6, 11, 0.6, COL.berryLight);
    p.circle(7.2, 10.4, 0.35, COL.inkSoft);
  },
  coconut(p) {
    p.circle(8, 8.6, 5.8, COL.ink);
    p.circle(8, 8.4, 5.1, "#6e8f3b");
    p.circle(7.2, 7.4, 3.2, "#8aa94c");
    p.circle(6.6, 6.6, 1.6, "#a9c368");
    p.circle(9.4, 10.4, 1.3, "#4b6529");
    // three eyes
    p.circle(6.4, 8.2, 0.55, "#3f3018");
    p.circle(8, 7.4, 0.55, "#3f3018");
    p.circle(7.8, 9.6, 0.55, "#3f3018");
    // straw tuft
    p.line(11.6, 3.4, 13.6, 1.8, COL.fiberDark, 1);
    p.line(11.4, 3.6, 12, 1.4, COL.leaf, 1);
  },
  meat_raw(p) {
    p.poly([[4, 6], [9, 3], [14, 5], [13.6, 11], [9, 14], [4.2, 12], [11, 9]], COL.inkSoft);
    p.poly([[4.6, 6.4], [9.2, 3.8], [13.2, 5.6], [12.8, 10.6], [9, 13.2], [5.2, 11.2], [11, 8.8]], COL.meat);
    p.poly([[5.4, 6.6], [9.2, 4.6], [12.2, 6], [10.6, 7.4], [7, 7]], COL.berryLight);
    p.line(6.2, 10.4, 11, 12, COL.fat, 1.1);
    p.poly([[9.4, 4.6], [10.6, 4], [11.2, 5.4], [10, 6.2]], COL.fat);
    p.poly([[3.2, 7], [5, 5.6], [5.6, 7.4], [4, 8.6]], COL.cream);
  },
  meat_cooked(p) {
    p.poly([[4, 6], [9, 3], [14, 5], [13.6, 11], [9, 14], [4.2, 12], [11, 9]], COL.inkSoft);
    p.poly([[4.6, 6.4], [9.2, 3.8], [13.2, 5.6], [12.8, 10.6], [9, 13.2], [5.2, 11.2], [11, 8.8]], COL.cooked);
    p.poly([[5.4, 6.6], [9.2, 4.6], [12.2, 6], [10.6, 7.4], [7, 7]], "#c47c4d");
    p.line(7, 6, 5.6, 9.6, COL.cookedDark, 1);
    p.line(9.6, 7.6, 7.6, 12, COL.cookedDark, 1);
    p.line(11.6, 7, 10, 10.6, COL.cookedDark, 1);
    p.line(6, 10.8, 10.6, 12.2, COL.cookedDark, 0.9);
    p.poly([[3.2, 7], [5, 5.6], [5.6, 7.4], [4, 8.6]], COL.cream);
    p.circle(11.2, 5.6, 0.5, COL.fat);
  },
  hide(p) {
    p.poly([[3, 5], [6, 3], [10, 3.6], [13, 5.4], [12.6, 8], [14, 12], [10.4, 13.4], [6, 13], [2.6, 11], [4.4, 8.4]], COL.hideDark);
    p.poly([[3.8, 5.4], [6.4, 3.8], [9.8, 4.4], [12.2, 5.8], [11.8, 8], [13, 11.4], [10, 12.6], [6.2, 12.2], [3.4, 10.4], [5, 8.2]], COL.hide);
    p.poly([[4.8, 6], [8, 5], [10.6, 6.4], [8.6, 8], [5.4, 7.6]], "#ecc48e");
    p.circle(6.4, 9.8, 0.6, COL.hideDark);
    p.circle(9.6, 8.6, 0.5, COL.hideDark);
    p.circle(8.4, 11, 0.45, COL.hideDark);
  },
  axe(p) {
    p.line(4, 13.4, 10.4, 5.4, COL.inkSoft, 2.6);
    p.line(4, 13, 10.2, 5, COL.wood, 1.6);
    p.line(4.6, 12.4, 9, 6.8, COL.woodLight, 0.6);
    p.poly([[5.6, 5], [10, 1.4], [13.2, 2.6], [12, 6.2], [8.4, 8.8], [6.4, 7.6]], COL.inkSoft);
    p.poly([[6, 4.6], [10, 1.8], [12.6, 3], [11.4, 5.8], [8.4, 8.2], [6.8, 7.2]], COL.stone);
    p.poly([[10, 1.8], [12.6, 3], [11.8, 4.4], [9.6, 3.2]], COL.stoneLight);
    p.line(7, 6.4, 10.6, 3.2, COL.fiber, 0.8);
    p.line(6.6, 7, 10.2, 3.8, COL.fiberDark, 0.6);
  },
  pickaxe(p) {
    p.line(4, 13.6, 10, 5.6, COL.inkSoft, 2.6);
    p.line(4, 13.2, 9.8, 5.2, COL.wood, 1.6);
    p.line(4.6, 12.6, 8.8, 6.6, COL.woodLight, 0.6);
    p.poly([[4, 3.4], [6.4, 1.6], [9.4, 2.2], [12.8, 4.4], [11.8, 6.2], [9.2, 4.8], [10.4, 7.4], [8.6, 8.2], [6.6, 5.6], [4.8, 6.2], [2.6, 4.6]], COL.inkSoft);
    p.poly([[4.4, 3.8], [6.6, 2.2], [9.2, 2.8], [11.8, 4.6], [11, 5.4], [9, 4.2], [9.8, 6.6], [8.8, 7], [6.8, 4.8], [5, 5.4], [3.6, 4.4]], COL.stone);
    p.line(5, 3.6, 7, 2.8, COL.stoneLight, 0.8);
    p.line(9, 3, 11, 4.4, COL.stoneLight, 0.8);
  },
  spear(p) {
    p.line(2.6, 14, 11.4, 4.4, COL.inkSoft, 2.4);
    p.line(2.8, 13.6, 11.2, 4.2, COL.wood, 1.4);
    p.line(3.4, 13.2, 10, 5.4, COL.woodLight, 0.5);
    p.poly([[11.6, 1], [14.2, 3], [12.8, 5.8], [10.6, 5], [10.4, 2.8]], COL.inkSoft);
    p.poly([[11.8, 1.4], [13.8, 3.1], [12.6, 5.2], [11, 4.6], [10.9, 2.9]], COL.stoneLight);
    p.line(11.2, 4.4, 12.8, 3.4, COL.stone, 0.7);
    p.line(9.6, 6.4, 11, 4.8, COL.fiber, 1.1);
    p.line(9.2, 7, 10.6, 5.4, COL.fiberDark, 0.8);
  },
  bandage(p) {
    p.circle(8, 8, 6.2, COL.inkSoft);
    p.circle(8, 8, 5.6, COL.cream);
    p.circle(8, 8, 2.1, "#d9c9a8");
    p.circle(8, 8, 1, "#b9a884");
    p.line(3.2, 6.4, 12.8, 6.4, "#d8c8a8", 0.9);
    p.line(2.8, 9.4, 13.2, 9.4, "#d8c8a8", 0.9);
    p.line(8, 3, 8, 13, "#e4d6b8", 0.6);
    // little leaf sprig
    p.poly([[12, 2], [14.4, 1.2], [14.8, 3.2], [12.6, 4]], COL.leaf);
  },
  campfire(p) {
    p.circle(8, 12.4, 5.2, "rgba(0,0,0,0.25)");
    p.poly([[2, 13.6], [4.6, 10.8], [6, 11.8], [3.6, 14.6]], COL.woodDark);
    p.poly([[13.8, 13.6], [11.2, 10.8], [9.8, 11.8], [12.4, 14.6]], COL.wood);
    p.line(3.4, 13.2, 12.4, 13.2, COL.woodLight, 1);
    p.circle(5, 13.4, 1.2, COL.stone);
    p.circle(11, 13.6, 1.2, COL.stone);
    p.circle(8, 14.2, 1.2, COL.stoneDark);
    p.poly([[8, 2], [11.4, 7], [10.2, 11], [7.8, 12], [5.2, 9.4], [6.8, 6.4], [7.2, 4.2]], COL.flameRed);
    p.poly([[8, 4], [10, 7.6], [9, 10.4], [7.4, 10.6], [6.2, 8.2], [7.6, 6.2]], COL.flame);
    p.poly([[8, 6.6], [9, 8.6], [8.2, 10], [7.2, 8.6]], COL.flameLight);
    p.circle(8, 6, 0.5, COL.flameLight);
  },
  wall(p) {
    const logs = [
      [3, 1, 3.2, 14, COL.woodDark],
      [6.2, 2, 3.2, 13, COL.wood],
      [9.4, 1, 3.2, 14, COL.woodDark],
      [12.2, 2.4, 2.6, 12.6, COL.wood],
    ];
    for (const [x, y, w, h, c] of logs) {
      p.poly([[x, y + 1.6], [x + w / 2, y], [x + w, y + 1.6], [x + w, y + h], [x + w / 2, y + h + 1.4], [x, y + h]], COL.inkSoft);
      p.poly([[x + 0.5, y + 2], [x + w / 2, y + 0.7], [x + w - 0.5, y + 2], [x + w - 0.5, y + h - 0.5], [x + w / 2, y + h + 0.7], [x + 0.5, y + h - 0.5]], c);
      p.line(x + 1.5, y + 3, x + 1.5, y + h - 1, COL.woodLight, 0.5);
    }
    p.line(2.4, 8, 13.6, 8, COL.fiberDark, 1.1);
    p.line(2.6, 7.4, 13.4, 7.4, COL.fiber, 0.7);
  },
  shelter(p) {
    p.poly([[1.4, 8], [8, 1.4], [14.6, 8], [8, 10.4]], COL.inkSoft);
    p.poly([[2, 7.6], [8, 1.8], [14, 7.6], [8, 9.8]], "#c58f4e");
    p.line(8, 1.8, 8, 9.8, "#a9743c", 1.2);
    p.line(3.4, 6.6, 12.6, 6.6, "#a9743c", 0.8);
    p.line(5, 4.8, 11, 4.8, "#d9a868", 0.7);
    p.poly([[3.4, 9], [12.6, 9], [12.6, 14], [3.4, 14]], COL.inkSoft);
    p.poly([[4, 9.4], [12, 9.4], [12, 13.4], [4, 13.4]], "#8c6238");
    p.line(5, 9.8, 5, 13, "#6e4a28", 0.8);
    p.line(8, 9.8, 8, 13, "#6e4a28", 0.8);
    p.line(11, 9.8, 11, 13, "#6e4a28", 0.8);
    p.poly([[6.4, 13.4], [6.4, 10.6], [9.6, 10.6], [9.6, 13.4]], "#4a3018");
    p.line(6.4, 12.2, 9.6, 12.2, COL.fiberDark, 0.7);
    p.poly([[4, 10], [5.6, 10], [5.6, 11.6], [4, 11.6]], COL.cream);
  },
  crab(p) {
    p.circle(8, 8.4, 4.6, COL.inkSoft);
    p.circle(8, 8.4, 4, "#e0653f");
    p.circle(7, 7.2, 2, "#ef8b5b");
    p.line(3.4, 6, 1.4, 4.6, COL.inkSoft, 1.2);
    p.line(12.6, 6, 14.6, 4.6, COL.inkSoft, 1.2);
    p.circle(6.4, 6.6, 0.7, COL.ink);
    p.circle(9.6, 6.6, 0.7, COL.ink);
    p.circle(6.2, 6.4, 0.3, "#fff");
    p.circle(9.4, 6.4, 0.3, "#fff");
  },
  boar(p) {
    p.circle(8, 8.4, 5.2, COL.inkSoft);
    p.circle(8, 8.4, 4.5, "#6b4a36");
    p.circle(7, 7.6, 2.6, "#8a6248");
    p.poly([[11.8, 7], [14.4, 7.4], [12.6, 9.4]], "#5b3a2a");
    p.circle(6.4, 6.6, 0.6, COL.ink);
    p.line(12, 8.4, 14, 9.4, COL.cream, 1);
    p.circle(6.8, 5.4, 0.7, "#3f2a1e");
  },
};

function buildIcon(id) {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const p = painter(ctx);
  const fn = DRAW[id] || DRAW.stone;
  fn(p);
  return canvas.toDataURL();
}

export function getIconURL(id) {
  if (!cache.has(id)) cache.set(id, buildIcon(id));
  return cache.get(id);
}

/* draw an icon directly into a canvas at any scale */
export function drawIcon(ctx, id, x, y, size) {
  if (!cache.has(id)) cache.set(id, buildIcon(id));
  const url = cache.get(id);
  if (!url._img) {
    const img = new Image();
    img.src = url;
    url._img = img;
  }
  const img = url._img;
  if (img.complete && img.naturalWidth) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, Math.round(x), Math.round(y), size, size);
  }
  return img;
}

export function preloadIcons() {
  // warm the cache for every icon used by the UI
  for (const id of Object.keys(DRAW)) getIconURL(id);
}
