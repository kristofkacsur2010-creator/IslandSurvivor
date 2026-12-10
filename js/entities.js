/* ============================================================
   Player and creature behaviour
   ============================================================ */

import { dist, clamp } from "./utils.js";

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 6;
    this.maxHp = 100;
    this.hp = 100;
    this.hunger = 100;
    this.stamina = 100;
    this.maxStamina = 100;
    this.dir = "down";
    this.facing = 1;
    this.moving = false;
    this.walkAnim = 0;
    this.attackT = 0;
    this.attackDuration = 0.26;
    this.attackCd = 0;
    this.interactCd = 0;
    this.hurtT = 0;
    this.invuln = 0;
    this.aimAngle = Math.PI / 2;
    this.equipped = "hand";
    this.inWater = false;
    this.sprinting = false;
    this.sinceHurt = 0;
    this.staminaDelay = 0;
    this.hasTorch = false;
    this.footT = 0;
  }

  get speed() {
    return this.sprinting ? 102 : 63;
  }
}

export const ENEMY_DEFS = {
  crab: {
    name: "Coconut Crab", hp: 26, speed: 20, chaseSpeed: 38, damage: 6,
    aggro: 74, radius: 7, barY: 16, meat: 1, hide: 0, color: "#e8574a",
  },
  boar: {
    name: "Wild Boar", hp: 58, speed: 26, chaseSpeed: 60, damage: 12,
    aggro: 130, radius: 10, barY: 24, meat: 2, hide: 1, color: "#e8574a",
  },
  stalker: {
    name: "Night Stalker", hp: 46, speed: 30, chaseSpeed: 62, damage: 14,
    aggro: 330, radius: 8, barY: 40, meat: 0, hide: 1, color: "#b07aff",
  },
};

export function createEnemy(kind, x, y, id) {
  const def = ENEMY_DEFS[kind];
  return {
    id,
    kind,
    def,
    x,
    y,
    homeX: x,
    homeY: y,
    hp: def.hp,
    maxHp: def.hp,
    facing: Math.random() < 0.5 ? -1 : 1,
    moving: false,
    wanderAngle: Math.random() * Math.PI * 2,
    wanderT: Math.random() * 2,
    alertT: 0,
    attackCd: Math.random() * 0.5,
    provoked: 0,
    hitFlash: 0,
    state: "idle",
    chargeT: 0,
    chargeCd: 0,
    chargeDir: 0,
    dead: false,
    fade: kind === "stalker" ? 0 : 1,
    remove: false,
    bobPhase: Math.random() * 10,
  };
}

function tryMove(game, e, dx, dy, allowWater = false) {
  const r = e.def.radius;
  let moved = false;
  const nx = e.x + dx;
  if (game.enemyCanStand(nx, e.y, r, allowWater)) {
    e.x = nx;
    moved = true;
  }
  const ny = e.y + dy;
  if (game.enemyCanStand(e.x, ny, r, allowWater)) {
    e.y = ny;
    moved = true;
  }
  return moved;
}

export function updateEnemy(e, game, dt) {
  if (e.dead) return;
  const p = game.player;
  const def = e.def;
  e.attackCd -= dt;
  e.alertT -= dt;
  e.hitFlash -= dt;
  e.provoked -= dt;
  e.chargeCd -= dt;

  if (e.fade < 1) e.fade = Math.min(1, e.fade + dt * 1.4);

  const dToPlayer = dist(e.x, e.y, p.x, p.y);

  if (e.kind === "stalker") {
    if (game.phase !== "night") {
      e.fade -= dt * 0.8;
      if (e.fade <= 0) e.remove = true;
      return;
    }
    // campfire light burns them back
    let repelled = false;
    for (const b of game.buildings) {
      if (b.type !== "campfire" || b.lit === false) continue;
      const d = dist(e.x, e.y, b.x, b.y);
      if (d < 96) {
        repelled = true;
        const a = Math.atan2(e.y - b.y, e.x - b.x);
        tryMove(game, e, Math.cos(a) * def.chaseSpeed * 1.25 * dt, Math.sin(a) * def.chaseSpeed * 1.25 * dt, true);
        e.facing = Math.cos(a) < 0 ? -1 : 1;
        return;
      }
    }
    if (repelled) return;
  }

  let chase = false;
  if (e.kind === "stalker") chase = dToPlayer < def.aggro;
  else if (e.kind === "boar") chase = dToPlayer < def.aggro || e.provoked > 0;
  else chase = e.provoked > 0 && dToPlayer < 190;

  // boar charge behaviour
  if (e.kind === "boar") {
    if (e.state === "windup") {
      e.chargeT -= dt;
      e.alertT = 0.5;
      if (e.chargeT <= 0) {
        e.state = "charge";
        e.chargeT = 0.48;
        e.chargeDir = Math.atan2(p.y - e.y, p.x - e.x);
        game.audio.play("alert");
      }
      return;
    }
    if (e.state === "charge") {
      e.chargeT -= dt;
      const stepped = tryMove(game, e, Math.cos(e.chargeDir) * 158 * dt, Math.sin(e.chargeDir) * 158 * dt);
      e.moving = stepped;
      if (stepped) {
        game.spawnDust(e.x, e.y + 2, "sand");
      }
      if (dToPlayer < def.radius + p.radius + 4) {
        game.damagePlayer(def.damage + 2, e);
        e.state = "idle";
        e.chargeCd = 2.4;
        e.chargeT = 0;
      }
      if (e.chargeT <= 0) {
        e.state = "idle";
        e.chargeCd = 2.4;
      }
      return;
    }
    if (chase && dToPlayer < 150 && e.chargeCd <= 0 && dToPlayer > 28) {
      e.state = "windup";
      e.chargeT = 0.45;
      e.facing = p.x < e.x ? -1 : 1;
      return;
    }
  }

  if (chase) {
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    const surrounded = dToPlayer < def.radius + p.radius + 3;
    const speed = def.chaseSpeed * (e.kind === "stalker" ? 1 : 1);
    if (!surrounded) {
      e.moving = tryMove(game, e, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt, e.kind === "stalker");
      e.facing = Math.cos(a) < 0 ? -1 : 1;
    } else {
      e.moving = false;
    }

    if (dToPlayer < def.radius + p.radius + 7 && e.attackCd <= 0) {
      game.damagePlayer(def.damage, e);
      e.attackCd = e.kind === "stalker" ? 1.25 : 1.4;
    }
  } else {
    e.wanderT -= dt;
    if (e.wanderT <= 0) {
      e.wanderT = 2 + Math.random() * 3;
      e.wanderAngle = Math.random() * Math.PI * 2;
      e.idle = Math.random() < 0.35;
    }
    const homeDist = dist(e.x, e.y, e.homeX, e.homeY);
    let a = e.wanderAngle;
    if (homeDist > 90) a = Math.atan2(e.homeY - e.y, e.homeX - e.x);
    if (!e.idle) {
      const speed = def.speed * 0.55;
      e.moving = tryMove(game, e, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt, e.kind === "stalker");
      if (!e.moving) e.wanderAngle += 1.4;
      if (e.kind !== "stalker") e.facing = Math.cos(a) < 0 ? -1 : 1;
    } else {
      e.moving = false;
    }
  }

  if (e.kind === "crab" && e.moving && Math.random() < 0.06) {
    game.spawnDust(e.x, e.y + 1, "sand");
  }
}
