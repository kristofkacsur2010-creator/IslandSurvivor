/* ============================================================
   Procedural pixel sprites for the world
   ============================================================ */

import { OBJECT_TYPES, BUILDINGS } from "./config.js";

const TAU = Math.PI * 2;
const SKIN = "#e8b07a";
const SKIN_DARK = "#c98b58";
const HAIR = "#4a2f24";
const HAT = "#e8c887";
const HAT_DARK = "#c2a05f";
const SHIRT = "#e9e1c4";
const SHIRT_DARK = "#c9bf9e";
const PANTS = "#3f6d72";
const SASH = "#e2703f";

export function shadow(ctx, x, y, rx, ry, alpha = 0.2) {
  ctx.fillStyle = `rgba(18, 42, 28, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, TAU);
  ctx.fill();
}

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* ------------------------------------------------------------
   Trees, rocks, plants
   ------------------------------------------------------------ */

function drawPalm(ctx, o, time, dead) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  const phase = (o.variant % 100) / 100;
  const sway = Math.sin(time * 1.2 + phase * 6) * 1.8;
  shadow(ctx, x, y, 10, 3.4, 0.24);

  if (dead) {
    rect(ctx, x - 2, y - 5, 5, 5, "#6d4a2c");
    rect(ctx, x - 3, y - 6, 7, 2, "#a6783f");
    rect(ctx, x - 2, y - 6, 4, 1, "#d8ac6a");
    return;
  }

  const topX = x + sway * 0.9 + 2;
  const topY = y - 27 + Math.sin(time * 1.1 + phase * 5) * 0.8;

  // trunk, segmented and slightly curved
  for (let i = 0; i < 5; i++) {
    const t = i / 5;
    const tx = x + t * (topX - x) * 0.9;
    const ty = y - 4 - t * 22;
    rect(ctx, tx - 2, ty, 4, 6, i % 2 ? "#8a5c33" : "#7a4f2c");
    rect(ctx, tx - 2, ty, 1, 6, "#a5743f");
    rect(ctx, tx - 3 + (i % 2), ty + 2, 2, 1, "#5f3d22");
  }
  // trunk rings
  rect(ctx, x - 2, y - 2, 4, 2, "#5f3d22");

  // fronds
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * TAU + Math.sin(time * 0.7 + phase * 4) * 0.04;
    const droop = 9 + (i % 3) * 2;
    const ex = topX + Math.cos(a) * (10 + (i % 2) * 3);
    const ey = topY + Math.sin(a) * 5 + droop * 0.55;
    const cx = topX + Math.cos(a) * 7;
    const cy = topY + Math.sin(a) * 2 - 4;

    ctx.strokeStyle = "#2f6b3c";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    ctx.strokeStyle = i % 2 ? "#57a95c" : "#67bb63";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    // leaflet ticks
    ctx.strokeStyle = "#8ad078";
    ctx.lineWidth = 1;
    for (let k = 0.4; k < 1; k += 0.22) {
      const lx = topX + (ex - topX) * k;
      const ly = topY + (ey - topY) * k;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + Math.cos(a + 1.2) * 2.5, ly + Math.sin(a + 1.2) * 2.5 + 1);
      ctx.stroke();
    }
  }

  // coconuts
  ctx.fillStyle = "#6b4a2b";
  ctx.beginPath();
  ctx.arc(topX - 2, topY + 4, 2.2, 0, TAU);
  ctx.arc(topX + 3, topY + 5, 1.9, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#8a6a3a";
  ctx.fillRect(topX - 3, topY + 3, 1, 1);
}

function drawTree(ctx, o, time, dead) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  const phase = (o.variant % 100) / 100;
  const sway = Math.sin(time * 0.9 + phase * 7) * 1.2;
  shadow(ctx, x, y, 13, 4, 0.24);

  if (dead) {
    rect(ctx, x - 3, y - 7, 6, 7, "#6d4a2c");
    rect(ctx, x - 3, y - 8, 6, 2, "#c09456");
    rect(ctx, x - 1, y - 8, 2, 1, "#e2bc7e");
    return;
  }

  // trunk + roots
  rect(ctx, x - 3, y - 18, 6, 18, "#6d4a2c");
  rect(ctx, x - 3, y - 18, 2, 18, "#8b6137");
  rect(ctx, x - 6, y - 2, 4, 2, "#5c3d23");
  rect(ctx, x + 3, y - 2, 4, 2, "#5c3d23");

  const cx = x + sway;
  const cy = y - 24;
  // layered canopy
  const blobs = [
    [0, 0, 12, "#2f6b3c"],
    [-8, 2, 8, "#387a43"],
    [8, 1, 9, "#387a43"],
    [-3, -7, 9, "#3f8a4a"],
    [5, -6, 8, "#3f8a4a"],
    [-10, -3, 6, "#4a9a52"],
    [10, -4, 6, "#4a9a52"],
    [0, -10, 7, "#54a85b"],
    [-4, 2, 6, "#4a9a52"],
  ];
  for (const [ox, oy, r, color] of blobs) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, TAU);
    ctx.fill();
  }
  // dappled highlight pixels
  ctx.fillStyle = "#7dcc74";
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + phase * 4;
    ctx.fillRect(Math.round(cx + Math.cos(a) * (5 + (i % 3) * 2)), Math.round(cy + Math.sin(a) * (4 + (i % 2) * 2)), 1, 1);
  }
  // hanging vines
  ctx.strokeStyle = "#3f7a42";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy + 6);
  ctx.lineTo(cx - 9, cy + 12);
  ctx.moveTo(cx + 7, cy + 5);
  ctx.lineTo(cx + 8, cy + 11);
  ctx.stroke();
}

function drawRock(ctx, o, time, dead) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  shadow(ctx, x, y, 10, 3.5, 0.24);
  if (dead) {
    rect(ctx, x - 6, y - 3, 5, 3, "#7f878c");
    rect(ctx, x + 1, y - 2, 4, 2, "#6f777c");
    rect(ctx, x - 2, y - 1, 3, 1, "#a3aaad");
    return;
  }
  const h = 11 + (o.variant % 4);
  ctx.fillStyle = "#5b636a";
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.lineTo(x - 8, y - h * 0.55);
  ctx.lineTo(x - 3, y - h);
  ctx.lineTo(x + 5, y - h + 1);
  ctx.lineTo(x + 10, y - h * 0.4);
  ctx.lineTo(x + 9, y - 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#8b9499";
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 1);
  ctx.lineTo(x - 6.5, y - h * 0.52);
  ctx.lineTo(x - 2, y - h + 2);
  ctx.lineTo(x + 4, y - h + 3);
  ctx.lineTo(x + 8, y - h * 0.35);
  ctx.lineTo(x + 7, y - 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#aeb6b9";
  ctx.beginPath();
  ctx.moveTo(x - 5, y - h * 0.6);
  ctx.lineTo(x - 1, y - h + 3);
  ctx.lineTo(x + 3, y - h + 4);
  ctx.lineTo(x + 1, y - h * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#66706f";
  ctx.fillRect(x + 2, y - h * 0.5, 3, 1);
  ctx.fillRect(x + 4, y - h * 0.35, 2, 1);
  // moss
  ctx.fillStyle = "#5f9a52";
  ctx.fillRect(x - 7, y - 3, 2, 1);
  ctx.fillRect(x - 5, y - 2, 1, 1);
}

function drawBush(ctx, o, time, dead) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  const phase = (o.variant % 100) / 100;
  shadow(ctx, x, y, 9, 2.6, 0.2);
  if (dead) {
    rect(ctx, x - 4, y - 3, 8, 2, "#4c7f3e");
    ctx.fillStyle = "#3d6c32";
    ctx.fillRect(x - 3, y - 4, 1, 1);
    ctx.fillRect(x + 2, y - 4, 1, 1);
    return;
  }
  const sway = Math.sin(time * 1.6 + phase * 8) * 0.5;
  const blobs = [
    [-5, -4, 5, "#3f7d3c"], [0, -6, 6, "#478c42"], [5, -4, 5, "#3f7d3c"],
    [-2, -8, 4, "#5aa54e"], [4, -7, 3, "#5aa54e"],
  ];
  for (const [ox, oy, r, c] of blobs) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + ox + sway, y + oy, r, 0, TAU);
    ctx.fill();
  }
  // berries
  ctx.fillStyle = "#d8434b";
  ctx.fillRect(x - 4, y - 5, 1, 1);
  ctx.fillRect(x + 2, y - 7, 2, 2);
  ctx.fillRect(x + 5, y - 3, 1, 1);
  ctx.fillRect(x - 1, y - 8, 1, 1);
  ctx.fillStyle = "#ff9a8e";
  ctx.fillRect(x + 3, y - 6, 1, 1);
}

function drawFiber(ctx, o, time, dead) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  shadow(ctx, x, y, 6, 1.8, 0.15);
  if (dead) {
    ctx.strokeStyle = "#4e7a3e";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 1);
    ctx.lineTo(x - 4, y - 4);
    ctx.moveTo(x + 1, y - 1);
    ctx.lineTo(x + 2, y - 3);
    ctx.stroke();
    return;
  }
  const sway = Math.sin(time * 2 + (o.variant % 10)) * 1;
  ctx.lineCap = "round";
  const blades = [
    [-5, 3, -7, "#5e9c43"], [-3, 5, -4, "#6fb74d"], [0, 7, 1, "#82ca58"],
    [3, 6, 5, "#5e9c43"], [5, 3, 7, "#6fb74d"],
  ];
  for (const [ox, h, tip, c] of blades) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + ox, y);
    ctx.quadraticCurveTo(x + ox * 1.2, y - h * 0.6, x + tip + sway, y - h - 1);
    ctx.stroke();
  }
  rect(ctx, x - 6, y - 1, 12, 1, "#4e7a3e");
}

function drawDriftwood(ctx, o, time, dead) {
  const x = Math.round(o.x);
  const y = Math.round(o.y);
  shadow(ctx, x, y, 11, 2.4, 0.18);
  if (dead) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.28 + (o.variant % 5) * 0.03);
  rect(ctx, -10, -4, 20, 5, "#7a5735");
  rect(ctx, -10, -4, 20, 2, "#a98250");
  rect(ctx, -10, -1, 16, 1, "#5e4028");
  ctx.fillStyle = "#e3c28a";
  ctx.beginPath();
  ctx.arc(9, -1.5, 2.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#a98250";
  ctx.beginPath();
  ctx.arc(9, -1.5, 1.1, 0, TAU);
  ctx.fill();
  rect(ctx, -6, -5, 3, 1, "#5e4028");
  rect(ctx, 2, -3, 1, 2, "#5e4028");
  ctx.restore();
}

export function drawObject(ctx, o, time) {
  const dead = !o.alive;
  const shakeX = o.shake ? Math.sin(time * 55 + o.id) * o.shake * 2 : 0;
  ctx.save();
  ctx.translate(shakeX, 0);
  switch (o.type) {
    case "palm":
      drawPalm(ctx, o, time, dead);
      break;
    case "tree":
      drawTree(ctx, o, time, dead);
      break;
    case "rock":
      drawRock(ctx, o, time, dead);
      break;
    case "bush":
      drawBush(ctx, o, time, dead);
      break;
    case "fiber":
      drawFiber(ctx, o, time, dead);
      break;
    case "driftwood":
      drawDriftwood(ctx, o, time, dead);
      break;
    default:
      break;
  }
  ctx.restore();
}

/* ------------------------------------------------------------
   Buildings
   ------------------------------------------------------------ */

function drawCampfire(ctx, x, y, time, lit = true) {
  // stone ring
  const stones = 7;
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * TAU;
    const sx = x + Math.cos(a) * 8;
    const sy = y + Math.sin(a) * 4 + 2;
    ctx.fillStyle = i % 2 ? "#8b9499" : "#71797e";
    ctx.beginPath();
    ctx.ellipse(sx, sy, 2.6, 1.9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#aeb6b9";
    ctx.fillRect(Math.round(sx - 1), Math.round(sy - 1), 1, 1);
  }
  // logs
  ctx.save();
  ctx.translate(x, y - 1);
  ctx.rotate(0.4);
  rect(ctx, -8, -2, 16, 4, "#6d4a2c");
  rect(ctx, -8, -2, 16, 1, "#916a3f");
  ctx.restore();
  ctx.save();
  ctx.translate(x, y - 1);
  ctx.rotate(-0.5);
  rect(ctx, -8, -2, 16, 4, "#7a5432");
  rect(ctx, -8, -2, 16, 1, "#a47a45");
  ctx.restore();

  if (!lit) {
    ctx.fillStyle = "#3a3a38";
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 4, 2, 0, 0, TAU);
    ctx.fill();
    return;
  }

  const flick = Math.sin(time * 9) * 1 + Math.sin(time * 13.7) * 0.6;
  const h = 14 + flick;
  // outer flame
  const g = ctx.createLinearGradient(x, y - h, x, y);
  g.addColorStop(0, "#ffdf6e");
  g.addColorStop(0.5, "#ff9d35");
  g.addColorStop(1, "#e5492a");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.quadraticCurveTo(x - 7, y - h * 0.55, x - 1, y - h * 0.5);
  ctx.quadraticCurveTo(x + 1, y - h, x + 3, y - h * 0.7);
  ctx.quadraticCurveTo(x + 8, y - h * 0.4, x + 5, y);
  ctx.closePath();
  ctx.fill();
  // inner
  ctx.fillStyle = "#ffe98f";
  ctx.beginPath();
  ctx.moveTo(x - 2, y);
  ctx.quadraticCurveTo(x - 3, y - h * 0.4, x, y - h * 0.32);
  ctx.quadraticCurveTo(x + 3, y - h * 0.6, x + 3, y - h * 0.2);
  ctx.quadraticCurveTo(x + 2, y - 1, x - 2, y);
  ctx.fill();
  // embers
  ctx.fillStyle = "#ffcf6a";
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.9 + i * 0.33) % 1;
    ctx.globalAlpha = 1 - t;
    ctx.fillRect(Math.round(x + Math.sin(time * 3 + i * 2) * 4), Math.round(y - 8 - t * 16), 1, 1);
  }
  ctx.globalAlpha = 1;
  // glow puddle
  const glow = ctx.createRadialGradient(x, y - 2, 2, x, y - 2, 26);
  glow.addColorStop(0, "rgba(255, 180, 80, 0.16)");
  glow.addColorStop(1, "rgba(255, 160, 60, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - 28, y - 30, 56, 56);
}

function drawWall(ctx, x, y) {
  shadow(ctx, x, y + 1, 10, 3, 0.22);
  const logs = [
    [-7, -19, 3, 20],
    [-3.5, -22, 3, 23],
    [0, -19, 3, 20],
    [3.5, -21, 3, 22],
  ];
  for (let i = 0; i < logs.length; i++) {
    const [ox, oy, w, h] = logs[i];
    const c = i % 2 ? "#8a5c33" : "#9a693a";
    rect(ctx, x + ox, y + oy, w, h, "#4b311c");
    rect(ctx, x + ox + 0.5, y + oy + 1, w - 0.5, h - 1, c);
    rect(ctx, x + ox + 0.5, y + oy + 1, 1, h - 2, "#b98550");
    // pointed top
    ctx.fillStyle = "#b98550";
    ctx.beginPath();
    ctx.moveTo(x + ox, y + oy + 1);
    ctx.lineTo(x + ox + 1.5, y + oy - 2.5);
    ctx.lineTo(x + ox + w, y + oy + 1);
    ctx.fill();
  }
  rect(ctx, x - 8, y - 10, 16, 2, "#4c8f3c");
  rect(ctx, x - 8, y - 8, 16, 1, "#7cc95b");
  rect(ctx, x - 9, y - 2, 2, 3, "#6d4a2c");
  rect(ctx, x + 7, y - 2, 2, 3, "#6d4a2c");
}

function drawShelter(ctx, x, y, time) {
  const bx = x;
  const by = y;
  shadow(ctx, bx, by + 11, 22, 6, 0.28);

  // floor platform
  rect(ctx, bx - 17, by - 4, 34, 17, "#5b3f24");
  rect(ctx, bx - 16, by - 3, 32, 14, "#a07942");
  for (let i = -2; i <= 2; i++) {
    rect(ctx, bx + i * 7 - 2, by - 3, 6, 14, i % 2 ? "#ac854c" : "#97703c");
    rect(ctx, bx + i * 7 - 2, by - 3, 1, 14, "#d0aa6c");
  }
  // support posts
  rect(ctx, bx - 16, by - 18, 3, 16, "#6d4a2c");
  rect(ctx, bx + 13, by - 18, 3, 16, "#6d4a2c");

  // walls
  rect(ctx, bx - 14, by - 17, 28, 13, "#7f5a33");
  for (let i = -3; i <= 3; i++) {
    rect(ctx, bx + i * 4, by - 17, 3, 13, i % 2 ? "#916940" : "#7d5834");
    rect(ctx, bx + i * 4, by - 17, 1, 13, "#b28654");
  }
  // door
  rect(ctx, bx - 4, by - 10, 8, 9, "#3d2916");
  rect(ctx, bx - 3.5, by - 9, 7, 8, "#5a3d22");
  rect(ctx, bx + 1, by - 6, 1, 2, "#e8c887");
  // side window
  rect(ctx, bx - 11, by - 11, 4, 4, "#2a2016");
  rect(ctx, bx - 10.5, by - 10.5, 3, 3, "#ffd88c");
  rect(ctx, bx + 7, by - 11, 4, 4, "#2a2016");
  rect(ctx, bx + 7.5, by - 10.5, 3, 3, "#ffd88c");

  // big thatched roof
  const roofDrop = 1.5 + Math.sin(time * 1.4) * 0.3;
  ctx.fillStyle = "#4b311c";
  ctx.beginPath();
  ctx.moveTo(bx - 24, by - 16);
  ctx.lineTo(bx - 8, by - 32);
  ctx.lineTo(bx + 8, by - 32);
  ctx.lineTo(bx + 24, by - 16);
  ctx.lineTo(bx + 2, by - 9);
  ctx.lineTo(bx - 2, by - 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#c08b47";
  ctx.beginPath();
  ctx.moveTo(bx - 21, by - 16.5);
  ctx.lineTo(bx - 7, by - 30);
  ctx.lineTo(bx + 7, by - 30);
  ctx.lineTo(bx + 21, by - 16.5);
  ctx.lineTo(bx + 1, by - 10.5);
  ctx.lineTo(bx - 1, by - 10.5);
  ctx.closePath();
  ctx.fill();
  // thatch strips
  ctx.strokeStyle = "#9a6a33";
  ctx.lineWidth = 1;
  for (let i = -18; i <= 18; i += 5) {
    ctx.beginPath();
    ctx.moveTo(bx + i * 0.5, by - 29);
    ctx.lineTo(bx + i, by - 12);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = i % 2 ? "#d9a85f" : "#a97838";
    ctx.beginPath();
    ctx.moveTo(bx - 19, by - 18 - i * 4);
    ctx.lineTo(bx + 19, by - 18 - i * 4);
    ctx.stroke();
  }
  // ridge
  ctx.fillStyle = "#e0b46a";
  ctx.fillRect(bx - 9, by - 31, 18, 2);
  // hanging shell charm
  rect(ctx, bx + 14, by - 14, 1, 5, "#d9b98a");
  rect(ctx, bx + 12.5, by - 10, 4, 3, "#fff1d2");
  rect(ctx, bx + 13.5, by - 9, 2, 1, "#c9a06a");
  // doorway light
  const wg = ctx.createRadialGradient(bx, by - 5, 1, bx, by - 5, 18);
  wg.addColorStop(0, `rgba(255, 200, 110, ${0.16 + Math.sin(time * 2) * 0.02})`);
  wg.addColorStop(1, "rgba(255, 180, 80, 0)");
  ctx.fillStyle = wg;
  ctx.fillRect(bx - 20, by - 24, 40, 40);
}

export function drawBuilding(ctx, b, time, ghost = false, valid = true) {
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.55;
  if (b.type === "campfire") {
    if (ghost) shadow(ctx, b.x, b.y + 2, 12, 4, 0.18);
    else {
      shadow(ctx, b.x, b.y + 2, 12, 4, 0.22);
      drawCampfire(ctx, b.x, b.y, time, b.lit !== false);
    }
  } else if (b.type === "wall") {
    drawWall(ctx, b.x, b.y, time);
  } else if (b.type === "shelter") {
    // ghost drawn as flat footprint
    if (ghost) {
      shadow(ctx, b.x, b.y + 10, 22, 6, 0.15);
      rect(ctx, b.x - 16, b.y - 16, 32, 32, valid ? "rgba(120, 230, 150, 0.35)" : "rgba(255, 110, 90, 0.35)");
    } else {
      drawShelter(ctx, b.x, b.y, time);
    }
  }
  if (ghost) {
    ctx.strokeStyle = valid ? "#8af0a4" : "#ff8a72";
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(b.x - b.w / 2 - 2) + 0.5, Math.round(b.y - b.h / 2 - 2) + 0.5, b.w + 4, b.h + 4);
  }
  ctx.restore();
}

/* ------------------------------------------------------------
   Castaway
   ------------------------------------------------------------ */

export function drawPlayer(ctx, p, time) {
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  const dir = p.dir;
  const moving = p.moving;
  const stride = moving ? Math.sin(p.walkAnim * 10) : 0;
  const bob = moving ? Math.abs(Math.sin(p.walkAnim * 10)) * 1 : 0;
  const hurt = p.hurtT > 0 && Math.floor(time * 20) % 2 === 0;

  shadow(ctx, x, y + 1, 7, 3, 0.26);

  if (p.inWater) {
    ctx.strokeStyle = "rgba(220, 250, 250, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 4, 0, 0, TAU);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(x, y - bob);
  if (hurt) ctx.globalAlpha = 0.75;

  // legs
  const legA = stride * 1.6;
  const legB = -stride * 1.6;
  rect(ctx, -3.5 + (dir === "left" ? -1 : 0), -6 + legB * 0.5, 3, 6, "#8a5c33");
  rect(ctx, 0.5 + (dir === "left" ? -1 : 0), -6 + legA * 0.5, 3, 6, "#8a5c33");
  rect(ctx, -4, -2 + legB * 0.5, 4, 2, "#5c3d23");
  rect(ctx, 0, -2 + legA * 0.5, 4, 2, "#5c3d23");

  // shorts
  rect(ctx, -4.5, -10, 9, 5, PANTS);
  rect(ctx, -4.5, -10, 9, 1, "#5a8f93");
  rect(ctx, -0.5, -7, 1, 2, "#2c5257");

  // torso
  rect(ctx, -5, -16, 10, 7, SHIRT);
  rect(ctx, -5, -16, 10, 2, SHIRT_DARK);
  rect(ctx, -5, -12, 10, 1, "#cfc39e");
  // sash
  ctx.save();
  ctx.translate(0, -11);
  ctx.rotate(-0.35);
  rect(ctx, -6, 0, 12, 2, SASH);
  rect(ctx, -6, 0, 12, 1, "#f08a54");
  ctx.restore();
  // necklace
  rect(ctx, -2, -15, 1, 1, "#e8c887");
  rect(ctx, 1, -15, 1, 1, "#e8c887");

  // arms
  const armSwing = moving ? stride * 1.4 : 0;
  const backArm = dir === "left" ? 2 : -2;
  rect(ctx, -7, -15 + armSwing * 0.4, 2.4, 6, SKIN_DARK);
  rect(ctx, 5, -15 - armSwing * 0.4, 2.4, 6, SKIN);
  rect(ctx, -7.2, -10 + armSwing * 0.4, 2.6, 2, SKIN_DARK);
  rect(ctx, 4.8, -10 - armSwing * 0.4, 2.6, 2, SKIN);

  // head
  const headY = -22;
  rect(ctx, -4, headY, 8, 7, "#c98b58");
  rect(ctx, -3.5, headY - 0.5, 7, 6, SKIN);
  // hair
  rect(ctx, -4, headY - 1, 8, 3, HAIR);
  rect(ctx, -4, headY + 1, 1, 2, HAIR);
  rect(ctx, 3, headY + 1, 1, 1, HAIR);
  // face
  if (dir === "down") {
    rect(ctx, -2, headY + 3, 1, 1, "#3a2a20");
    rect(ctx, 1.5, headY + 3, 1, 1, "#3a2a20");
    rect(ctx, -1, headY + 4.5, 2, 1, "#b06f4d");
  } else if (dir === "up") {
    // back of head
  } else {
    const eyeX = dir === "left" ? -3 : 1;
    rect(ctx, eyeX, headY + 3, 1, 1, "#3a2a20");
    rect(ctx, eyeX + (dir === "left" ? 1 : -1), headY + 3.5, 1, 1, "#f1c79a");
  }

  // straw hat
  rect(ctx, -6.5, headY - 2, 13, 2, HAT_DARK);
  rect(ctx, -5.5, headY - 3, 11, 2, HAT);
  rect(ctx, -3, headY - 6, 6, 3, HAT);
  rect(ctx, -3, headY - 6, 6, 1, "#f4dba4");
  rect(ctx, -3, headY - 4, 6, 1, HAT_DARK);
  rect(ctx, -1, headY - 5, 2, 1, "#a5733f");

  // held tool
  drawHeldTool(ctx, p, dir);

  // attack swoosh is drawn by the renderer on top
  ctx.restore();
}

function drawHeldTool(ctx, p, dir) {
  const equip = p.equipped;
  if (equip === "hand" || equip === "bandage") return;
  const flip = dir === "left" ? -1 : 1;
  const handX = 7.5 * flip;
  const handY = -10;
  ctx.save();
  ctx.translate(handX, handY);
  ctx.scale(flip, 1);
  if (equip === "axe") {
    ctx.rotate(-0.5);
    rect(ctx, -1, -8, 2, 12, "#9a693a");
    rect(ctx, -1, -8, 1, 12, "#c98f52");
    rect(ctx, 0.5, -10, 4, 4, "#8d969d");
    rect(ctx, 1, -10, 3, 1, "#c6ced2");
  } else if (equip === "pickaxe") {
    ctx.rotate(-0.55);
    rect(ctx, -1, -8, 2, 12, "#9a693a");
    rect(ctx, -1, -8, 1, 12, "#c98f52");
    ctx.strokeStyle = "#8d969d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.quadraticCurveTo(0, -12, 5, -8);
    ctx.stroke();
    ctx.strokeStyle = "#c6ced2";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-3, -9.5);
    ctx.quadraticCurveTo(0, -11.5, 4, -8.5);
    ctx.stroke();
  } else if (equip === "spear") {
    ctx.rotate(-0.85);
    rect(ctx, -1, -14, 2, 22, "#9a693a");
    rect(ctx, -1, -14, 1, 22, "#c98f52");
    ctx.fillStyle = "#bcc4c8";
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(3, -14);
    ctx.lineTo(0, -12);
    ctx.lineTo(-3, -14);
    ctx.fill();
    rect(ctx, 0, -19, 1, 4, "#e5ebee");
    rect(ctx, -2, -13, 4, 1, "#4c8f3c");
  }
  ctx.restore();
}

export function drawAttackSwoosh(ctx, p, time) {
  if (!p.attackT || p.attackT <= 0) return;
  const progress = 1 - p.attackT / p.attackDuration;
  const alpha = Math.sin(Math.min(1, progress) * Math.PI) * 0.8;
  if (alpha <= 0) return;
  const reach = p.equipped === "spear" ? 30 : 22;
  const start = p.aimAngle - 1.1;
  const sweep = 2.2 * Math.min(1, progress * 1.6);
  ctx.save();
  ctx.translate(Math.round(p.x), Math.round(p.y - 10));
  ctx.strokeStyle = `rgba(255, 245, 200, ${alpha * 0.85})`;
  ctx.lineWidth = p.equipped === "spear" ? 2 : 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 0, reach * 0.72, start, start + sweep);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 190, 90, ${alpha * 0.4})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, reach * 0.82, start + 0.1, start + sweep + 0.1);
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------
   Creatures
   ------------------------------------------------------------ */

function drawCrab(ctx, e, time) {
  const x = Math.round(e.x);
  const y = Math.round(e.y);
  const dir = e.facing || 1;
  const t = time * 12;
  const bob = Math.abs(Math.sin(t)) * 0.8;
  shadow(ctx, x, y + 1, 7, 2.6, 0.2);

  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(dir, 1);
  // legs
  ctx.strokeStyle = "#a8402c";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    const off = Math.sin(t + i * 1.1) * 1.2;
    ctx.beginPath();
    ctx.moveTo(-2 + i, -1);
    ctx.lineTo(-6 - i, 2 + off);
    ctx.moveTo(1 + i, -1);
    ctx.lineTo(5 + i, 2 - off);
    ctx.stroke();
  }
  // shell
  ctx.fillStyle = "#b8452f";
  ctx.beginPath();
  ctx.ellipse(0, -3, 6.4, 4.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#e0653f";
  ctx.beginPath();
  ctx.ellipse(0, -3.6, 5.4, 3.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f08a5b";
  ctx.beginPath();
  ctx.ellipse(-1.5, -4.8, 2.6, 1.4, 0, 0, TAU);
  ctx.fill();
  // claws
  ctx.strokeStyle = "#b8452f";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, -4);
  ctx.lineTo(-8, -7 + Math.sin(t * 0.8) * 0.6);
  ctx.moveTo(4, -4);
  ctx.lineTo(8, -7 - Math.sin(t * 0.8) * 0.6);
  ctx.stroke();
  ctx.fillStyle = "#e0653f";
  ctx.beginPath();
  ctx.arc(-8.5, -7.5 + Math.sin(t * 0.8) * 0.6, 1.8, 0, TAU);
  ctx.arc(8.5, -7.5 - Math.sin(t * 0.8) * 0.6, 1.8, 0, TAU);
  ctx.fill();
  // eyes
  rect(ctx, -3, -7, 1, 2, "#4a2019");
  rect(ctx, 2, -7, 1, 2, "#4a2019");
  rect(ctx, -3, -8, 1, 1, "#fff6e0");
  rect(ctx, 2, -8, 1, 1, "#fff6e0");
  ctx.fillStyle = "#20100c";
  ctx.fillRect(-2.5, -7, 0.8, 0.8);
  ctx.fillRect(2.5, -7, 0.8, 0.8);
  ctx.restore();
}

function drawBoar(ctx, e, time) {
  const x = Math.round(e.x);
  const y = Math.round(e.y);
  const dir = e.facing || 1;
  const walk = Math.sin(time * (e.charging ? 18 : 10) + e.id) * (e.moving ? 1 : 0.2);
  shadow(ctx, x, y + 1, 11, 3.6, 0.24);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  // legs
  rect(ctx, -7, -4 + walk * 0.8, 2.5, 4, "#4b3224");
  rect(ctx, -3, -4 - walk * 0.8, 2.5, 4, "#523627");
  rect(ctx, 3, -4 + walk * 0.8, 2.5, 4, "#4b3224");
  rect(ctx, 6, -4 - walk * 0.8, 2.5, 4, "#523627");
  // body
  ctx.fillStyle = "#503a2b";
  ctx.beginPath();
  ctx.ellipse(0, -8, 10, 6.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#6d503b";
  ctx.beginPath();
  ctx.ellipse(-1, -8.6, 8.6, 5, 0, 0, TAU);
  ctx.fill();
  // mane
  ctx.fillStyle = "#3a281d";
  for (let i = -3; i <= 3; i++) {
    const spike = 2 + (i % 2);
    ctx.beginPath();
    ctx.moveTo(i * 2.2, -13);
    ctx.lineTo(i * 2.2 + 1, -13 - spike);
    ctx.lineTo(i * 2.2 + 2, -13);
    ctx.fill();
  }
  // head
  ctx.fillStyle = "#664a36";
  ctx.beginPath();
  ctx.ellipse(8, -8.5, 4.6, 4.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#7a5a42";
  ctx.beginPath();
  ctx.ellipse(9.4, -7.4, 3, 2.6, 0, 0, TAU);
  ctx.fill();
  // snout
  rect(ctx, 11, -7, 2.4, 2, "#8a6a50");
  rect(ctx, 12, -6.6, 0.8, 0.8, "#3a281d");
  rect(ctx, 12, -5.4, 0.8, 0.8, "#3a281d");
  // tusks
  ctx.fillStyle = "#f1e4c6";
  ctx.beginPath();
  ctx.moveTo(11, -5);
  ctx.lineTo(13, -3.6);
  ctx.lineTo(11, -4.2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(9.6, -5);
  ctx.lineTo(11.4, -3.2);
  ctx.lineTo(9.6, -4);
  ctx.fill();
  // eye
  rect(ctx, 8.4, -10, 1.2, 1.2, "#1c120c");
  rect(ctx, 8.4, -10, 0.5, 0.5, "#fff");
  // ear
  rect(ctx, 5.4, -12, 2, 2, "#4b3224");
  ctx.restore();
}

function drawStalker(ctx, e, time) {
  const x = Math.round(e.x);
  const y = Math.round(e.y);
  const bob = Math.sin(time * 3 + e.id) * 2;
  const dir = e.facing || 1;
  ctx.save();
  ctx.globalAlpha = e.fade !== undefined ? e.fade : 1;
  shadow(ctx, x, y + 1, 8, 3, 0.3);

  // wispy lower body
  ctx.fillStyle = "#1c1830";
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 12 + bob);
  ctx.lineTo(x + 6, y - 12 + bob);
  ctx.quadraticCurveTo(x + 7, y - 2 + bob, x + 2, y + 1);
  ctx.quadraticCurveTo(x, y - 2, x - 3, y + 1);
  ctx.quadraticCurveTo(x - 8, y - 2, x - 6, y - 12 + bob);
  ctx.fill();

  // tattered cloak
  ctx.fillStyle = "#2a2340";
  ctx.beginPath();
  ctx.ellipse(x, y - 15 + bob, 7, 8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#3a3158";
  ctx.beginPath();
  ctx.ellipse(x - 1, y - 16 + bob, 5, 6, 0, 0, TAU);
  ctx.fill();
  // hood
  ctx.fillStyle = "#211c33";
  ctx.beginPath();
  ctx.arc(x, y - 21 + bob, 5.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#151222";
  ctx.beginPath();
  ctx.arc(x + dir * 0.8, y - 21 + bob, 3.8, 0, TAU);
  ctx.fill();

  // glowing eyes
  const glow = 0.65 + Math.sin(time * 5 + e.id) * 0.25;
  ctx.fillStyle = `rgba(190, 120, 255, ${glow})`;
  ctx.fillRect(x + dir * 0.4 - 2.4, y - 22 + bob, 1.8, 1.4);
  ctx.fillRect(x + dir * 0.4 + 1, y - 22 + bob, 1.8, 1.4);
  ctx.fillStyle = "rgba(225, 190, 255, 0.9)";
  ctx.fillRect(x + dir * 0.4 - 2, y - 21.6 + bob, 1, 1);
  ctx.fillRect(x + dir * 0.4 + 1.4, y - 21.6 + bob, 1, 1);

  // claw arms
  ctx.strokeStyle = "#2a2340";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 15 + bob);
  ctx.lineTo(x - 9, y - 9 + bob + Math.sin(time * 4) * 1);
  ctx.moveTo(x + 5, y - 15 + bob);
  ctx.lineTo(x + 9, y - 9 + bob - Math.sin(time * 4) * 1);
  ctx.stroke();
  ctx.strokeStyle = "#cdb0ea";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 9 + bob);
  ctx.lineTo(x - 10.4, y - 7 + bob);
  ctx.moveTo(x + 9, y - 9 + bob);
  ctx.lineTo(x + 10.4, y - 7 + bob);
  ctx.stroke();

  // purple aura
  const ag = ctx.createRadialGradient(x, y - 14 + bob, 2, x, y - 14 + bob, 18);
  ag.addColorStop(0, "rgba(140, 80, 210, 0.12)");
  ag.addColorStop(1, "rgba(120, 60, 190, 0)");
  ctx.fillStyle = ag;
  ctx.fillRect(x - 20, y - 36 + bob, 40, 40);
  ctx.restore();
}

export function drawEnemy(ctx, e, time) {
  switch (e.kind) {
    case "crab":
      drawCrab(ctx, e, time);
      break;
    case "boar":
      drawBoar(ctx, e, time);
      break;
    case "stalker":
      drawStalker(ctx, e, time);
      break;
    default:
      break;
  }
}

export function drawHealthBar(ctx, x, y, w, ratio, color = "#e8574a") {
  ctx.fillStyle = "rgba(5, 20, 25, 0.8)";
  ctx.fillRect(Math.round(x - w / 2) - 1, Math.round(y) - 1, w + 2, 4);
  ctx.fillStyle = "#241a18";
  ctx.fillRect(Math.round(x - w / 2), Math.round(y), w, 2);
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x - w / 2), Math.round(y), Math.max(0, Math.round(w * ratio)), 2);
}

/* ------------------------------------------------------------
   Dropped items use icon art, so only the base marker is drawn
   ------------------------------------------------------------ */
export function drawDropBase(ctx, d, time) {
  const bob = Math.sin(time * 4 + d.x * 0.1) * 1.4;
  ctx.fillStyle = "rgba(20, 40, 28, 0.18)";
  ctx.beginPath();
  ctx.ellipse(Math.round(d.x), Math.round(d.y) + 1, 4, 1.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 240, 180, 0.18)";
  ctx.beginPath();
  ctx.arc(Math.round(d.x), Math.round(d.y - 6 + bob), 5.5 + Math.sin(time * 3) * 0.5, 0, TAU);
  ctx.fill();
}
