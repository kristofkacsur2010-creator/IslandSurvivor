/* ============================================================
   Procedural island: terrain, rivers, resources, collision
   ============================================================ */

import {
  T, TILE, MAP_TILES, WORLD_PX, TILE_DATA, OBJECT_TYPES,
} from "./config.js";
import { makeNoise, fbm, mulberry32, hash2, clamp, dist } from "./utils.js";

const CELL = 48;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.size = MAP_TILES;
    this.tiles = new Uint8Array(MAP_TILES * MAP_TILES);
    this.objects = [];
    this.solidIndex = new Map();
    this.terrain = null;
    this.spawn = { x: WORLD_PX / 2, y: WORLD_PX / 2 };
    this.generate();
  }

  idx(tx, ty) {
    return ty * this.size + tx;
  }

  inBounds(tx, ty) {
    return tx >= 0 && ty >= 0 && tx < this.size && ty < this.size;
  }

  tileAtTile(tx, ty) {
    if (!this.inBounds(tx, ty)) return T.DEEP;
    return this.tiles[ty * this.size + tx];
  }

  tileTypeAt(x, y) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    return this.tileAtTile(tx, ty);
  }

  isSolidTile(tx, ty) {
    return TILE_DATA[this.tileAtTile(tx, ty)].solid;
  }

  isWaterAt(x, y) {
    return TILE_DATA[this.tileTypeAt(x, y)].water;
  }

  slowAt(x, y) {
    return TILE_DATA[this.tileTypeAt(x, y)].slow || 1;
  }

  isLandAt(x, y) {
    const t = this.tileTypeAt(x, y);
    return t === T.SAND || t === T.GRASS || t === T.JUNGLE || t === T.ROCK;
  }

  /* ---------------- generation ---------------- */

  generate() {
    const N = this.size;
    const rng = mulberry32(this.seed);
    const baseNoise = makeNoise(rng);
    const wobbleNoise = makeNoise(rng);
    const detailNoise = makeNoise(rng);
    const mountainNoise = makeNoise(rng);

    const cx = N / 2;
    const cy = N / 2;

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const nx = (x - cx) / cx;
        const ny = (y - cy) / cy;
        // squash the island slightly so it feels hand-shaped
        const d = Math.sqrt(nx * nx * 1.02 + ny * ny * 1.12);
        const warp = fbm(wobbleNoise, x * 0.018, y * 0.018, 3);
        const shape = fbm(baseNoise, x * 0.035, y * 0.035, 5);
        let land = 0.60 + (shape - 0.5) * 0.58 + (warp - 0.5) * 0.16 - Math.pow(d, 1.85) * 1.08;

        // guaranteed inner highland ridge
        const ridge = fbm(mountainNoise, x * 0.055, y * 0.055, 3);
        land += Math.max(0, 0.55 - d) * (ridge - 0.35) * 0.22;

        let type;
        if (land < 0.015) type = T.DEEP;
        else if (land < 0.095) type = T.SHALLOW;
        else if (land < 0.165) type = T.SAND;
        else {
          const detail = fbm(detailNoise, x * 0.085, y * 0.085, 3);
          if (d < 0.42 && land > 0.76 && detail > 0.58) type = T.CLIFF;
          else if (land > 0.68 && detail > 0.55) type = T.ROCK;
          else if (detail > 0.52) type = T.JUNGLE;
          else type = T.GRASS;
        }
        this.tiles[y * N + x] = type;
      }
    }

    this.carveRivers(rng, baseNoise);
    this.chooseSpawn(rng);
    this.scatterObjects(rng);
    this.plantStarterGrove(rng);
    this.buildSolidIndex();
    this.paintTerrain();
  }

  carveRivers(rng, noise) {
    const N = this.size;
    const rivers = 2 + Math.floor(rng() * 2);
    for (let r = 0; r < rivers; r++) {
      const angle = rng() * Math.PI * 2;
      const startR = 8 + rng() * 12;
      let x = N / 2 + Math.cos(angle) * startR;
      let y = N / 2 + Math.sin(angle) * startR;
      let dir = angle + (rng() - 0.5) * 0.9;
      let carve = 0;
      for (let step = 0; step < 70; step++) {
        x += Math.cos(dir);
        y += Math.sin(dir);
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        if (!this.inBounds(tx, ty)) break;
        const t = this.tileAtTile(tx, ty);
        if (t === T.DEEP || t === T.SHALLOW) break;

        const wobble = (noise(x * 0.2, y * 0.2) - 0.5) * 0.9;
        dir += (rng() - 0.5) * 0.4 + wobble * 0.15;
        // keep rivers heading roughly outward
        const outward = Math.atan2(y - N / 2, x - N / 2);
        dir = dir * 0.96 + outward * 0.04;

        carve++;
        for (let off = -1; off <= 1; off++) {
          const px = Math.floor(x + Math.cos(dir + Math.PI / 2) * off);
          const py = Math.floor(y + Math.sin(dir + Math.PI / 2) * off);
          if (!this.inBounds(px, py)) continue;
          const pt = this.tileAtTile(px, py);
          if (pt === T.DEEP || pt === T.SHALLOW) continue;
          const k = this.idx(px, py);
          if (off === 0 || (rng() > 0.35 && carve > 3)) {
            this.tiles[k] = T.RIVER;
          } else if (pt !== T.RIVER) {
            this.tiles[k] = T.SAND;
          }
        }
      }
    }
  }

  chooseSpawn(rng) {
    const N = this.size;
    let best = null;
    let bestScore = -1;
    for (let ty = 10; ty < N - 10; ty += 2) {
      for (let tx = 10; tx < N - 10; tx += 2) {
        const t = this.tileAtTile(tx, ty);
        if (t !== T.SAND) continue;
        const nx = tx - N / 2;
        const ny = ty - N / 2;
        const d = Math.sqrt(nx * nx + ny * ny) / (N / 2);
        if (d < 0.3 || d > 0.68) continue;
        let landN = 0;
        let waterN = 0;
        for (let oy = -2; oy <= 2; oy++) {
          for (let ox = -2; ox <= 2; ox++) {
            const tt = this.tileAtTile(tx + ox, ty + oy);
            if (TILE_DATA[tt].water) waterN++;
            else if (!TILE_DATA[tt].solid) landN++;
          }
        }
        if (waterN < 4 || landN < 9) continue;
        // prefer a spot on the south-ish shore, close to palm country
        const southness = (ty - N / 2) / (N / 2);
        const score = southness * 0.6 + landN * 0.02 - Math.abs(d - 0.45) * 1.4 + rng() * 0.25;
        if (score > bestScore) {
          bestScore = score;
          best = { tx, ty };
        }
      }
    }
    if (!best) best = { tx: Math.floor(N / 2), ty: Math.floor(N / 2) + 20 };

    const x = best.tx * TILE + TILE / 2;
    const y = best.ty * TILE + TILE / 2;
    // nudge to dry, open ground
    let sx = x;
    let sy = y;
    for (let r = 0; r < 8; r++) {
      if (this.isLandAt(sx, sy) && this.slowAt(sx, sy) >= 0.9) break;
      sy -= TILE;
      if (sy < TILE * 4) break;
    }
    this.spawn = { x: sx, y: sy };
  }

  clearArea(x, y, radius) {
    for (const o of this.objects) {
      if (dist(o.x, o.y, x, y) < radius) {
        o.alive = false;
        o.cleared = true;
      }
    }
  }

  scatterObjects(rng) {
    const N = this.size;
    for (let ty = 1; ty < N - 1; ty++) {
      for (let tx = 1; tx < N - 1; tx++) {
        const t = this.tileAtTile(tx, ty);
        if (t === T.DEEP || t === T.SHALLOW || t === T.CLIFF || t === T.RIVER) continue;

        const roll = rng();
        const nearWater = this.hasNeighborWater(tx, ty);
        let type = null;

        if (t === T.SAND) {
          if (roll < 0.028) type = "palm";
          else if (roll < 0.048) type = "driftwood";
          else if (roll < 0.085) type = "fiber";
          else if (roll < 0.096) type = "rock";
        } else if (t === T.GRASS) {
          if (roll < 0.075) type = nearWater ? "palm" : "tree";
          else if (roll < 0.098) type = "bush";
          else if (roll < 0.13) type = "fiber";
          else if (roll < 0.148) type = "rock";
        } else if (t === T.JUNGLE) {
          if (roll < 0.16) type = "tree";
          else if (roll < 0.19) type = "palm";
          else if (roll < 0.23) type = "bush";
          else if (roll < 0.27) type = "fiber";
          else if (roll < 0.283) type = "rock";
        } else if (t === T.ROCK) {
          if (roll < 0.11) type = "rock";
          else if (roll < 0.14) type = "fiber";
        }

        if (type) {
          const def = OBJECT_TYPES[type];
          this.objects.push({
            id: this.objects.length,
            type,
            x: tx * TILE + 4 + rng() * 8,
            y: ty * TILE + 6 + rng() * 6,
            hp: def.hp,
            maxHp: def.hp,
            alive: true,
            regrowAt: 0,
            shake: 0,
            variant: Math.floor(rng() * 1000),
          });
        }
      }
    }
  }

  hasNeighborWater(tx, ty) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (TILE_DATA[this.tileAtTile(tx + ox, ty + oy)].water) return true;
      }
    }
    return false;
  }

  plantStarterGrove(rng) {
    const { x, y } = this.spawn;
    this.clearArea(x, y, 26);
    const spots = [
      { type: "palm", dx: 34, dy: -10 },
      { type: "palm", dx: -38, dy: 8 },
      { type: "fiber", dx: 16, dy: 22 },
      { type: "bush", dx: -20, dy: -30 },
      { type: "driftwood", dx: 8, dy: 38 },
      { type: "tree", dx: 52, dy: 30 },
    ];
    for (const s of spots) {
      const px = clamp(x + s.dx, TILE * 2, WORLD_PX - TILE * 2);
      const py = clamp(y + s.dy, TILE * 2, WORLD_PX - TILE * 2);
      if (!this.isLandAt(px, py)) continue;
      if (this.solidNear(px, py, 6)) continue;
      const def = OBJECT_TYPES[s.type];
      this.objects.push({
        id: this.objects.length,
        type: s.type,
        x: px,
        y: py,
        hp: def.hp,
        maxHp: def.hp,
        alive: true,
        regrowAt: 0,
        shake: 0,
        variant: Math.floor(rng() * 1000),
      });
    }
  }

  buildSolidIndex() {
    this.solidIndex.clear();
    for (const o of this.objects) {
      const def = OBJECT_TYPES[o.type];
      if (!def.solid) continue;
      const c = this.cellKey(o.x, o.y);
      if (!this.solidIndex.has(c)) this.solidIndex.set(c, []);
      this.solidIndex.get(c).push(o);
    }
  }

  cellKey(x, y) {
    return `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  }

  solidNear(x, y, radius = 6) {
    const minCX = Math.floor((x - radius - 8) / CELL);
    const maxCX = Math.floor((x + radius + 8) / CELL);
    const minCY = Math.floor((y - radius - 8) / CELL);
    const maxCY = Math.floor((y + radius + 8) / CELL);
    for (let cy = minCY; cy <= maxCY; cy++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const list = this.solidIndex.get(`${cx},${cy}`);
        if (!list) continue;
        for (const o of list) {
          if (!o.alive) continue;
          const r = OBJECT_TYPES[o.type].radius;
          if ((o.x - x) ** 2 + (o.y - y) ** 2 < (r + radius) ** 2) return o;
        }
      }
    }
    return null;
  }

  /* Circle vs all terrain in the bounding box */
  circleHitsTile(x, y, r) {
    const minTx = Math.floor((x - r) / TILE);
    const maxTx = Math.floor((x + r) / TILE);
    const minTy = Math.floor((y - r) / TILE);
    const maxTy = Math.floor((y + r) / TILE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!this.isSolidTile(tx, ty)) continue;
        const rx = tx * TILE;
        const ry = ty * TILE;
        const nearX = clamp(x, rx, rx + TILE);
        const nearY = clamp(y, ry, ry + TILE);
        if ((x - nearX) ** 2 + (y - nearY) ** 2 < r * r) return true;
      }
    }
    return false;
  }

  /* ---------------- painting ---------------- */

  paintTerrain() {
    const N = this.size;
    const canvas = document.createElement("canvas");
    canvas.width = WORLD_PX;
    canvas.height = WORLD_PX;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    const palettes = {
      [T.DEEP]: ["#14657f", "#106079", "#17698a"],
      [T.SHALLOW]: ["#2b95ad", "#30a0b8", "#349fb4"],
      [T.RIVER]: ["#3aa6b8", "#369fb2", "#40aec0"],
      [T.SAND]: ["#f0d69c", "#ecd094", "#f3dba6"],
      [T.GRASS]: ["#75bd5a", "#6fb654", "#7cc662"],
      [T.JUNGLE]: ["#4d9c4b", "#479345", "#529f4e"],
      [T.ROCK]: ["#9aa1a5", "#939a9f", "#a2a9ac"],
      [T.CLIFF]: ["#7c8489", "#757d82", "#838b90"],
    };

    // base pass
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        const t = this.tileAtTile(tx, ty);
        const pal = palettes[t] || palettes[T.GRASS];
        const v = hash2(tx, ty, this.seed);
        ctx.fillStyle = pal[Math.floor(v * pal.length)];
        ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      }
    }

    // detail pass
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        const t = this.tileAtTile(tx, ty);
        const x = tx * TILE;
        const y = ty * TILE;
        const r = (n) => hash2(tx * 7 + n, ty * 13 + n, this.seed + n * 31);

        if (t === T.GRASS || t === T.JUNGLE) {
          const blades = t === T.JUNGLE ? 4 : 3;
          for (let i = 0; i < blades; i++) {
            const bx = x + Math.floor(r(i) * 14) + 1;
            const by = y + Math.floor(r(i + 9) * 14) + 1;
            ctx.fillStyle = t === T.JUNGLE ? (i % 2 ? "#3d8540" : "#5fae57") : i % 2 ? "#5aa748" : "#8ed06a";
            ctx.fillRect(bx, by, 1, 2);
            if (i === 0) ctx.fillRect(bx + 1, by + 1, 1, 1);
          }
          if (r(3) > 0.985) {
            // wildflowers
            const fx = x + 4 + Math.floor(r(4) * 8);
            const fy = y + 4 + Math.floor(r(5) * 8);
            const colors = ["#ffd45e", "#ff8a7a", "#f6f2d0", "#d68aff"];
            ctx.fillStyle = colors[Math.floor(r(6) * colors.length)];
            ctx.fillRect(fx, fy, 1, 1);
            ctx.fillRect(fx + 2, fy + 1, 1, 1);
            ctx.fillRect(fx + 1, fy + 2, 1, 1);
            ctx.fillStyle = "#4f8f3d";
            ctx.fillRect(fx + 1, fy + 1, 1, 1);
          }
        } else if (t === T.SAND) {
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = i % 2 ? "#e4c587" : "#f8e5b8";
            ctx.fillRect(x + Math.floor(r(i) * 15), y + Math.floor(r(i + 7) * 15), 1, 1);
          }
          if (r(12) > 0.985) {
            // tiny shell
            const sx = x + 5 + Math.floor(r(13) * 5);
            const sy = y + 5 + Math.floor(r(14) * 5);
            ctx.fillStyle = "#fff4dd";
            ctx.fillRect(sx, sy, 2, 2);
            ctx.fillStyle = "#d9b98a";
            ctx.fillRect(sx, sy + 1, 1, 1);
          }
        } else if (t === T.DEEP) {
          if (r(2) > 0.82) {
            ctx.fillStyle = "rgba(120, 215, 228, 0.18)";
            ctx.fillRect(x + 3, y + 5, 5, 1);
            ctx.fillRect(x + 9, y + 11, 3, 1);
          }
        } else if (t === T.SHALLOW || t === T.RIVER) {
          ctx.fillStyle = "rgba(180, 240, 240, 0.22)";
          if (r(2) > 0.6) {
            ctx.fillRect(x + 2 + Math.floor(r(3) * 6), y + 4 + Math.floor(r(4) * 8), 4, 1);
          }
          if (t === T.SHALLOW && r(5) > 0.94) {
            ctx.fillStyle = "#d9c48f";
            ctx.fillRect(x + Math.floor(r(6) * 14), y + Math.floor(r(7) * 14), 1, 1);
          }
        } else if (t === T.ROCK) {
          ctx.fillStyle = "#b6bcbe";
          const rx = x + 3 + Math.floor(r(1) * 7);
          const ry = y + 3 + Math.floor(r(2) * 7);
          ctx.fillRect(rx, ry, 2, 1);
          ctx.fillStyle = "#70787d";
          ctx.fillRect(rx + 2, ry + 2, 1, 2);
        } else if (t === T.CLIFF) {
          ctx.fillStyle = "#697176";
          ctx.fillRect(x, y + 14, 16, 2);
          ctx.fillStyle = "#8f979b";
          ctx.fillRect(x + 2, y + 2 + Math.floor(r(1) * 8), 1, 4);
          ctx.fillRect(x + 10, y + 4 + Math.floor(r(2) * 7), 1, 3);
        }
      }
    }

    // shoreline: wet sand rim + foam dashes
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        const t = this.tileAtTile(tx, ty);
        if (!TILE_DATA[t].water || t === T.RIVER) continue;
        const x = tx * TILE;
        const y = ty * TILE;
        const around = [
          [0, -1, 0, 0, 16, 2],
          [0, 1, 0, 14, 16, 2],
          [-1, 0, 0, 0, 2, 16],
          [1, 0, 14, 0, 2, 16],
        ];
        for (const [ox, oy, fx, fy, fw, fh] of around) {
          const nt = this.tileAtTile(tx + ox, ty + oy);
          if (nt === T.SAND || nt === T.GRASS || nt === T.JUNGLE || nt === T.ROCK) {
            if (t === T.SHALLOW) {
              ctx.fillStyle = "rgba(238, 250, 240, 0.4)";
              ctx.fillRect(x + fx, y + fy, fw, fh);
              ctx.fillStyle = "rgba(190, 235, 235, 0.22)";
              ctx.fillRect(x + fx, y + fy + (oy > 0 ? -2 : 2), fw, 1);
            }
          }
        }
        // shallow water blends into sand
        if (t === T.SHALLOW && hash2(tx, ty, 77) > 0.82) {
          ctx.fillStyle = "rgba(236, 213, 161, 0.25)";
          ctx.fillRect(x + 2, y + 6, 3, 1);
        }
      }
    }

    // darkened wet edge on sand tiles bordering water
    for (let ty = 0; ty < N; ty++) {
      for (let tx = 0; tx < N; tx++) {
        if (this.tileAtTile(tx, ty) !== T.SAND) continue;
        const x = tx * TILE;
        const y = ty * TILE;
        if (TILE_DATA[this.tileAtTile(tx, ty - 1)].water) {
          ctx.fillStyle = "rgba(166, 137, 88, 0.28)";
          ctx.fillRect(x, y, 16, 2);
        }
        if (TILE_DATA[this.tileAtTile(tx, ty + 1)].water) {
          ctx.fillStyle = "rgba(166, 137, 88, 0.28)";
          ctx.fillRect(x, y + 14, 16, 2);
        }
        if (TILE_DATA[this.tileAtTile(tx - 1, ty)].water) {
          ctx.fillStyle = "rgba(166, 137, 88, 0.28)";
          ctx.fillRect(x, y, 2, 16);
        }
        if (TILE_DATA[this.tileAtTile(tx + 1, ty)].water) {
          ctx.fillStyle = "rgba(166, 137, 88, 0.28)";
          ctx.fillRect(x + 14, y, 2, 16);
        }
      }
    }

    this.terrain = canvas;
  }

  /* ---------------- helpers ---------------- */

  nearestObject(x, y, radius, filter) {
    let best = null;
    let bestD = radius * radius;
    for (const o of this.objects) {
      if (!o.alive) continue;
      if (filter && !filter(o)) continue;
      const d = (o.x - x) ** 2 + (o.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  nearbyObjects(x, y, radius) {
    const out = [];
    for (const o of this.objects) {
      if (!o.alive) continue;
      if ((o.x - x) ** 2 + (o.y - y) ** 2 <= radius * radius) out.push(o);
    }
    return out;
  }

  randomWalkablePoint(rng, aroundX, aroundY, minDist, maxDist) {
    for (let i = 0; i < 40; i++) {
      const a = rng() * Math.PI * 2;
      const d = minDist + rng() * (maxDist - minDist);
      const x = aroundX + Math.cos(a) * d;
      const y = aroundY + Math.sin(a) * d;
      if (x < TILE * 2 || y < TILE * 2 || x > WORLD_PX - TILE * 2 || y > WORLD_PX - TILE * 2) continue;
      if (!this.isLandAt(x, y) || this.circleHitsTile(x, y, 7)) continue;
      if (this.solidNear(x, y, 6)) continue;
      return { x, y };
    }
    return { x: aroundX, y: aroundY };
  }

  applySave(objectState) {
    if (!objectState) return;
    for (const key in objectState) {
      const o = this.objects[Number(key)];
      if (!o) continue;
      const s = objectState[key];
      o.alive = !!s.a;
      o.hp = typeof s.hp === "number" ? s.hp : o.maxHp;
      o.regrowAt = s.r || 0;
    }
  }

  serialize() {
    const out = {};
    for (const o of this.objects) {
      if (!o.alive || o.hp < o.maxHp || o.regrowAt > 0) {
        out[o.id] = { a: o.alive ? 1 : 0, hp: Math.round(o.hp), r: Math.round(o.regrowAt) };
      }
    }
    return out;
  }
}
