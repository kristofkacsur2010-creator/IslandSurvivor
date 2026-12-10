/* ============================================================
   Rendering pipeline: terrain, sorted world, lighting, menu scene
   ============================================================ */

import { VIEW_W, VIEW_H, WORLD_PX, TILE, T, TILE_DATA, BUILDINGS } from "./config.js";
import { TAU, hash2, clamp, phaseFor } from "./utils.js";
import {
  drawObject, drawBuilding, drawPlayer, drawEnemy, drawHealthBar,
  drawAttackSwoosh, drawDropBase, shadow,
} from "./sprites.js";
import { getIconURL } from "./icons.js";

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.lightCanvas = document.createElement("canvas");
    this.lightCanvas.width = VIEW_W;
    this.lightCanvas.height = VIEW_H;
    this.lightCtx = this.lightCanvas.getContext("2d");
    this.icons = new Map();
    this.time = 0;
  }

  iconImage(id) {
    if (!this.icons.has(id)) {
      const img = new Image();
      img.src = getIconURL(id);
      this.icons.set(id, img);
    }
    return this.icons.get(id);
  }

  render(game, dt) {
    this.time += dt;
    if (game.mode === "menu") {
      this.drawMenu(this.time);
      return;
    }
    this.drawWorld(game, dt);
  }

  /* ==========================================================
     Menu scene — a sun-washed lagoon island diorama
     ========================================================== */
  drawMenu(t) {
    const ctx = this.ctx;
    const w = VIEW_W;
    const h = VIEW_H;

    const sea = ctx.createLinearGradient(0, 0, 0, h);
    sea.addColorStop(0, "#0a3a4a");
    sea.addColorStop(0.35, "#11697c");
    sea.addColorStop(0.75, "#1f93a2");
    sea.addColorStop(1, "#0c4b5c");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, w, h);

    // sun glow
    const sun = ctx.createRadialGradient(385, 42, 4, 385, 42, 95);
    sun.addColorStop(0, "rgba(255, 228, 158, 0.62)");
    sun.addColorStop(0.25, "rgba(255, 202, 120, 0.22)");
    sun.addColorStop(1, "rgba(255, 190, 110, 0)");
    ctx.fillStyle = sun;
    ctx.fillRect(270, 0, 210, 160);
    ctx.fillStyle = "rgba(255, 240, 190, 0.85)";
    ctx.beginPath();
    ctx.arc(385, 40, 13, 0, TAU);
    ctx.fill();

    // cloud bands
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 160 + t * 4) % (w + 140)) - 70;
      const cy = 22 + i * 12;
      ctx.fillStyle = `rgba(240, 250, 250, ${0.05 + i * 0.012})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 44 + i * 8, 5 + i, 0, 0, TAU);
      ctx.ellipse(cx + 22, cy + 3, 30, 4, 0, 0, TAU);
      ctx.fill();
    }

    // animated wave lines
    for (let i = 0; i < 26; i++) {
      const yy = 74 + i * 8;
      const off = Math.sin(t * 0.6 + i * 0.7) * 12 + ((t * 5 + i * 17) % 40);
      const len = 12 + (i % 4) * 9;
      ctx.fillStyle = `rgba(180, 240, 240, ${0.05 + (i % 3) * 0.025})`;
      ctx.fillRect(((i * 57 + off) % (w + 60)) - 30, yy, len, 1);
      if (i % 2) ctx.fillRect(((i * 93 + off * 1.4) % (w + 60)) - 30, yy + 3, len * 0.6, 1);
    }

    // distant island silhouette
    ctx.fillStyle = "rgba(9, 46, 52, 0.55)";
    ctx.beginPath();
    ctx.ellipse(72, 94, 54, 16, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(23, 78, 66, 0.6)";
    ctx.beginPath();
    ctx.ellipse(72, 90, 40, 11, 0, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const px = 48 + i * 15;
      const hh = 12 + (i % 2) * 5;
      ctx.fillStyle = "rgba(10, 40, 38, 0.65)";
      ctx.fillRect(px, 90 - hh, 1, hh);
      ctx.fillRect(px - 3, 89 - hh, 7, 2);
    }

    // main island, drifting very slightly
    const ix = w / 2 + Math.sin(t * 0.12) * 3;
    const iy = 192;
    const pulse = Math.sin(t * 0.7) * 0.6;

    // shallow shelf
    const shelf = ctx.createRadialGradient(ix, iy, 30, ix, iy, 150);
    shelf.addColorStop(0, "rgba(84, 208, 205, 0.65)");
    shelf.addColorStop(0.7, "rgba(52, 168, 178, 0.35)");
    shelf.addColorStop(1, "rgba(30, 130, 150, 0)");
    ctx.fillStyle = shelf;
    ctx.beginPath();
    ctx.ellipse(ix, iy, 155, 72, -0.05, 0, TAU);
    ctx.fill();

    // foam ring
    ctx.strokeStyle = "rgba(230, 250, 240, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(ix, iy + 1, 118 + pulse, 53 + pulse, -0.05, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "rgba(230, 250, 240, 0.14)";
    ctx.beginPath();
    ctx.ellipse(ix, iy + 3, 128 - pulse, 59 - pulse, -0.05, 0, TAU);
    ctx.stroke();

    // beach
    ctx.fillStyle = "#efd49b";
    ctx.beginPath();
    ctx.ellipse(ix, iy, 104, 45, -0.05, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#e3c184";
    ctx.beginPath();
    ctx.ellipse(ix - 4, iy + 3, 97, 40, -0.05, 0, TAU);
    ctx.fill();

    // grass
    ctx.fillStyle = "#5aa94f";
    ctx.beginPath();
    ctx.ellipse(ix - 2, iy - 2, 80, 32, -0.05, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#6fbe5c";
    ctx.beginPath();
    ctx.ellipse(ix - 10, iy - 6, 52, 20, -0.02, 0, TAU);
    ctx.fill();

    // mountain
    ctx.fillStyle = "#8b938f";
    ctx.beginPath();
    ctx.moveTo(ix + 6, iy - 30);
    ctx.lineTo(ix + 28, iy - 6);
    ctx.lineTo(ix + 46, iy - 10);
    ctx.lineTo(ix + 30, iy - 34);
    ctx.lineTo(ix + 18, iy - 38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#a8b0a9";
    ctx.beginPath();
    ctx.moveTo(ix + 10, iy - 30);
    ctx.lineTo(ix + 26, iy - 10);
    ctx.lineTo(ix + 34, iy - 31);
    ctx.lineTo(ix + 20, iy - 36);
    ctx.closePath();
    ctx.fill();

    // palms
    const palms = [
      [ix - 52, iy + 2, 0.3], [ix - 28, iy + 12, 1.1], [ix + 52, iy + 8, 2.2],
      [ix + 24, iy + 15, 0.7], [ix - 74, iy + 10, 3.1], [ix + 76, iy - 2, 1.7],
    ];
    for (let i = 0; i < palms.length; i++) {
      const [px, py, ph] = palms[i];
      ctx.save();
      ctx.translate(px, py);
      const scale = 0.65 + (i % 3) * 0.08;
      ctx.scale(scale, scale);
      drawMenuPalm(ctx, t, ph);
      ctx.restore();
    }

    // tiny campfire smoke
    const fx = ix - 12;
    const fy = iy + 4;
    ctx.fillStyle = "#6b4a2c";
    ctx.fillRect(fx - 2, fy - 1, 4, 1);
    ctx.fillStyle = "#ffb23e";
    ctx.fillRect(fx - 1, fy - 3 + Math.sin(t * 9) * 0.6, 2, 2);
    for (let i = 0; i < 5; i++) {
      const p = ((t * 0.2 + i * 0.2) % 1);
      ctx.fillStyle = `rgba(220, 230, 226, ${0.14 * (1 - p)})`;
      ctx.beginPath();
      ctx.arc(fx + Math.sin(t * 0.8 + i) * 3 + p * 3, fy - 6 - p * 26, 2 + p * 4, 0, TAU);
      ctx.fill();
    }

    // birds
    for (let i = 0; i < 3; i++) {
      const bx = ((t * 6 + i * 130) % (w + 80)) - 40;
      const by = 48 + i * 9 + Math.sin(t * 0.7 + i) * 3;
      ctx.strokeStyle = "rgba(12, 44, 46, 0.55)";
      ctx.lineWidth = 1;
      const flap = Math.sin(t * 6 + i * 2) * 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - 4, by + flap);
      ctx.quadraticCurveTo(bx - 2, by - 1, bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 1, bx + 4, by + flap);
      ctx.stroke();
    }

    // foreground wave band
    ctx.fillStyle = "rgba(8, 42, 52, 0.22)";
    ctx.fillRect(0, h - 26, w, 26);
    for (let i = 0; i < 8; i++) {
      const wx = (i * 67 + t * 9) % (w + 40) - 20;
      ctx.fillStyle = `rgba(200, 245, 240, ${0.05 + (i % 2) * 0.03})`;
      ctx.fillRect(wx, h - 18 + (i % 3) * 4, 18, 1);
    }

    // soft top vignette so menu text reads
    const top = ctx.createLinearGradient(0, 0, 0, 120);
    top.addColorStop(0, "rgba(2, 18, 24, 0.45)");
    top.addColorStop(1, "rgba(2, 18, 24, 0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, 120);
  }

  /* ==========================================================
     In-game world
     ========================================================== */
  drawWorld(game, dt) {
    const ctx = this.ctx;
    const world = game.world;
    if (!world || !game.player) return;

    const cam = game.camera;
    const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    const camX = Math.round(clamp(cam.x + shakeX, 0, WORLD_PX - VIEW_W));
    const camY = Math.round(clamp(cam.y + shakeY, 0, WORLD_PX - VIEW_H));

    ctx.fillStyle = "#0d4d60";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (world.terrain) {
      ctx.drawImage(world.terrain, camX, camY, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
    }

    ctx.save();
    ctx.translate(-camX, -camY);

    this.drawWaterDetail(ctx, world, camX, camY, game.elapsed);
    this.drawBuildGhost(ctx, game);
    this.drawWorldSprites(ctx, game);
    this.drawParticles(ctx, game, false);
    ctx.restore();

    this.drawAmbient(ctx, game, camX, camY);
    this.drawLighting(ctx, game);
    this.drawScreenParticles(ctx, game);
    this.drawInteractionRing(ctx, game, camX, camY);
  }

  drawWaterDetail(ctx, world, camX, camY, t) {
    const minTx = Math.floor(camX / TILE) - 1;
    const maxTx = Math.ceil((camX + VIEW_W) / TILE) + 1;
    const minTy = Math.floor(camY / TILE) - 1;
    const maxTy = Math.ceil((camY + VIEW_H) / TILE) + 1;
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!world.inBounds(tx, ty)) continue;
        const tt = world.tileAtTile(tx, ty);
        if (!TILE_DATA[tt].water) continue;
        const ph = hash2(tx, ty, 11) * TAU;
        const x = tx * TILE;
        const y = ty * TILE;
        const drift = Math.sin(t * 0.8 + ph) * 3;
        const a = tt === T.RIVER ? 0.28 : 0.2;
        ctx.fillStyle = `rgba(225, 252, 250, ${a})`;
        ctx.fillRect(Math.round(x + 3 + drift), Math.round(y + 4), 4, 1);
        ctx.fillRect(Math.round(x + 8 - drift), Math.round(y + 11), 3, 1);
        if (hash2(tx, ty, 23) > 0.72) {
          const f = (t * 0.5 + ph) % 1;
          ctx.fillStyle = `rgba(255, 255, 250, ${0.22 * (1 - f)})`;
          ctx.fillRect(Math.round(x + 4 + f * 8), Math.round(y + 7), 2, 1);
        }
      }
    }
  }

  drawBuildGhost(ctx, game) {
    if (!game.buildMode || !game.ghost) return;
    const ghost = game.ghost;
    drawBuilding(ctx, { ...ghost, type: game.buildMode, lit: true }, game.elapsed, true, ghost.valid);
  }

  drawWorldSprites(ctx, game) {
    const { world, player } = game;
    const t = game.elapsed;
    const items = [];
    const view = game.viewBounds();

    const visible = (x, y, pad = 48) =>
      x > view.x - pad && x < view.x + view.w + pad && y > view.y - pad && y < view.y + view.h + pad;

    for (const o of world.objects) {
      if (!visible(o.x, o.y)) continue;
      if (!o.alive) {
        const def = world.objects.length ? null : null;
        if (o.regrowAt > game.elapsed && (o.type === "palm" || o.type === "tree" || o.type === "rock")) {
          items.push({ y: o.y, draw: () => drawObject(ctx, o, t) });
        }
        continue;
      }
      items.push({ y: o.y, draw: () => drawObject(ctx, o, t) });
    }

    for (const b of game.buildings) {
      if (!visible(b.x, b.y, 80)) continue;
      items.push({ y: b.y + 10, draw: () => drawBuilding(ctx, b, t) });
    }

    for (const d of game.drops) {
      if (!visible(d.x, d.y, 30)) continue;
      items.push({ y: d.y, draw: () => this.drawDrop(ctx, d, t) });
    }

    for (const e of game.enemies) {
      if (e.dead || !visible(e.x, e.y, 40)) continue;
      items.push({
        y: e.y, draw: () => {
          drawEnemy(ctx, e, t);
          if (e.hp < e.maxHp) {
            drawHealthBar(ctx, e.x, e.y - (e.kind === "stalker" ? 36 : e.kind === "boar" ? 22 : 16), 16, clamp(e.hp / e.maxHp, 0, 1), e.kind === "stalker" ? "#b07aff" : "#e8574a");
          }
          if (e.alertT > 0) {
            ctx.fillStyle = "#ffe07a";
            ctx.font = "bold 9px monospace";
            ctx.textAlign = "center";
            ctx.fillText("!", e.x, e.y - (e.kind === "stalker" ? 42 : 28));
          }
        },
      });
    }

    items.push({
      y: player.y,
      draw: () => {
        drawPlayer(ctx, player, t);
        drawAttackSwoosh(ctx, player, t);
      },
    });

    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    // floating combat text
    for (const f of game.floaters) {
      const life = f.life / f.maxLife;
      ctx.globalAlpha = clamp(life * 1.6, 0, 1);
      ctx.font = `bold ${f.size || 7}px "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(4, 18, 20, 0.85)";
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
      ctx.globalAlpha = 1;
    }
  }

  drawDrop(ctx, d, t) {
    drawDropBase(ctx, d, t);
    const bob = Math.sin(t * 4 + d.x * 0.1) * 1.4;
    const img = this.iconImage(d.item);
    const size = 11;
    if (img.complete && img.naturalWidth) {
      ctx.drawImage(img, Math.round(d.x - size / 2), Math.round(d.y - size - 2 + bob), size, size);
    } else {
      ctx.fillStyle = "#ffe0a0";
      ctx.fillRect(d.x - 2, d.y - 8, 4, 4);
    }
  }

  drawParticles(ctx, game, front) {
    for (const p of game.particles) {
      if (!!p.front !== !!front) continue;
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = p.fade === false ? 1 : a;
      if (p.type === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.8), 0, TAU);
        ctx.stroke();
      } else if (p.type === "leaf") {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 1);
        ctx.fillRect(Math.round(p.x + 1), Math.round(p.y + 1), 1, 1);
      } else {
        ctx.fillStyle = p.color;
        const s = p.size || 1;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawAmbient(ctx, game, camX, camY) {
    const t = game.elapsed;
    const isNight = phaseFor(game.clock) === "night";
    ctx.save();
    for (const a of game.ambient) {
      const x = a.x - camX;
      const y = a.y - camY;
      if (x < -20 || x > VIEW_W + 20 || y < -20 || y > VIEW_H + 20) continue;
      if (a.kind === "butterfly" && !isNight) {
        const flap = Math.sin(t * 14 + a.phase) * 2;
        ctx.fillStyle = a.color;
        ctx.fillRect(Math.round(x - flap), Math.round(y), 2, 1);
        ctx.fillRect(Math.round(x + flap), Math.round(y), 2, 1);
        ctx.fillStyle = "rgba(30, 30, 20, 0.6)";
        ctx.fillRect(Math.round(x), Math.round(y + 1), 1, 1);
      } else if (a.kind === "firefly" && isNight) {
        const glow = 0.3 + Math.abs(Math.sin(t * 3 + a.phase)) * 0.7;
        ctx.fillStyle = `rgba(220, 255, 140, ${glow * 0.25})`;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(240, 255, 190, ${glow})`;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
    ctx.restore();
  }

  drawScreenParticles(ctx, game) {
    // weather-free; kept as hook for future effects
  }

  drawInteractionRing(ctx, game, camX, camY) {
    const target = game.target;
    if (!target) return;
    const vx = target.x - camX;
    const vy = target.y - camY;
    if (vx < -30 || vx > VIEW_W + 30 || vy < -40 || vy > VIEW_H + 40) return;
    const t = game.elapsed;
    const pulse = 1 + Math.sin(t * 4) * 0.12;
    ctx.strokeStyle = "rgba(255, 238, 170, 0.65)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.lineDashOffset = -t * 8;
    ctx.beginPath();
    ctx.ellipse(Math.round(vx), Math.round(vy), 11 * pulse, 5.5 * pulse, 0, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* ---------------- lighting and day/night ---------------- */
  nightStrength(clock) {
    const hour = (clock * 24 + 6) % 24;
    if (hour >= 20 || hour < 5) return 1;
    if (hour >= 17.5 && hour < 20) return (hour - 17.5) / 2.5;
    if (hour >= 5 && hour < 7) return 1 - (hour - 5) / 2;
    return 0;
  }

  drawLighting(ctx, game) {
    const clock = game.clock;
    const hour = (clock * 24 + 6) % 24;
    const strength = this.nightStrength(clock);

    // warm dusk / dawn wash
    if (hour >= 16.5 && hour < 20) {
      const a = hour < 17.5 ? (hour - 16.5) * 0.07 : 0.07 + (hour - 17.5) * 0.02;
      ctx.fillStyle = `rgba(255, 122, 58, ${clamp(a, 0, 0.09)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (hour >= 5 && hour < 7.5) {
      const a = (1 - (hour - 5) / 2.5) * 0.07;
      ctx.fillStyle = `rgba(255, 186, 150, ${clamp(a, 0, 0.07)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    if (strength > 0.02) {
      const lc = this.lightCtx;
      const player = game.player;
      const lights = [];
      const sx = player.x - game.camera.x;
      const sy = player.y - game.camera.y;
      lights.push({ x: sx, y: sy, r: 54 + (player.hasTorch ? 22 : 0), warm: false });

      for (const b of game.buildings) {
        if (b.type === "campfire" && b.lit !== false) {
          const flicker = Math.sin(game.elapsed * 8 + b.x) * 5;
          lights.push({ x: b.x - game.camera.x, y: b.y - game.camera.y - 3, r: 108 + flicker, warm: true });
        }
        if (b.type === "shelter") {
          lights.push({ x: b.x - game.camera.x, y: b.y - game.camera.y, r: 58, warm: true });
        }
      }

      lc.globalCompositeOperation = "source-over";
      lc.clearRect(0, 0, VIEW_W, VIEW_H);
      lc.fillStyle = `rgba(7, 16, 38, ${0.72 * strength})`;
      lc.fillRect(0, 0, VIEW_W, VIEW_H);

      lc.globalCompositeOperation = "destination-out";
      for (const l of lights) {
        const grad = lc.createRadialGradient(l.x, l.y, l.r * 0.12, l.x, l.y, l.r);
        grad.addColorStop(0, "rgba(0,0,0,0.92)");
        grad.addColorStop(0.55, "rgba(0,0,0,0.55)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        lc.fillStyle = grad;
        lc.beginPath();
        lc.arc(l.x, l.y, l.r, 0, TAU);
        lc.fill();
      }
      lc.globalCompositeOperation = "source-over";
      ctx.drawImage(this.lightCanvas, 0, 0);

      // warm fire glow, additive
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const l of lights) {
        if (!l.warm) continue;
        const grad = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r * 0.85);
        grad.addColorStop(0, `rgba(255, 170, 70, ${0.2 * strength})`);
        grad.addColorStop(0.4, `rgba(255, 130, 40, ${0.09 * strength})`);
        grad.addColorStop(1, "rgba(255, 100, 20, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.r * 0.85, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // cool moonlight tint
      ctx.fillStyle = `rgba(40, 70, 130, ${0.08 * strength})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // sunbeams in the morning
    if (hour >= 6 && hour < 11) {
      const a = 0.035 * (1 - Math.abs(hour - 8.5) / 2.5);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(255, 230, 170, ${a})`;
      ctx.beginPath();
      ctx.moveTo(VIEW_W, 0);
      ctx.lineTo(VIEW_W - 90, 0);
      ctx.lineTo(VIEW_W - 260, VIEW_H);
      ctx.lineTo(VIEW_W - 120, VIEW_H);
      ctx.fill();
      ctx.restore();
    }

    // subtle vignette for mood
    const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(2, 14, 18, 0.22)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

/* simple decorative palm for the menu island */
function drawMenuPalm(ctx, t, phase) {
  const sway = Math.sin(t * 1.1 + phase) * 1.3;
  ctx.strokeStyle = "#5d4024";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-2 + sway * 0.4, -16, sway, -28);
  ctx.stroke();
  ctx.strokeStyle = "#8a6538";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-1, -15, sway, -27);
  ctx.stroke();
  const tx = sway;
  const ty = -28;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    ctx.strokeStyle = i % 2 ? "#3f8c46" : "#57a854";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * 8, ty + Math.sin(a) * 3 - 4, tx + Math.cos(a) * 15, ty + Math.sin(a) * 5 + 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#6b4a2b";
  ctx.beginPath();
  ctx.arc(tx - 1, ty + 3, 1.8, 0, TAU);
  ctx.arc(tx + 3, ty + 3, 1.5, 0, TAU);
  ctx.fill();
}
