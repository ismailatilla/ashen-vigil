// Entities for the true-3D build (branch true-3d).
// The SIMULATION keeps the exact top-down world coordinates (px) and the
// exact Phaser-version game logic — AI, FSMs, combat math are ported 1:1.
// Only rendering is new: each entity owns a billboarded plane (canvas pixel
// art) + a grounding shadow, synced every frame from world (x, y).
import * as THREE from 'three';
import { TUNE } from '../src/core/constants.js';

export const S = 1 / 32;                                  // world px → 3D units
export const wx3 = (wx) => (wx - 480) * S;               // world x → 3D x
export const wz3 = (wy) => (wy - 270) * S;               // world y → 3D z

// circle vs AABB push-out (world px). boxes: [{x1,y1,x2,y2}]
export function collideCircle(px, py, r, boxes) {
  if (!isFinite(px) || !isFinite(py)) { px = 480; py = 270; }   // NaN recovery
  for (const b of boxes) {
    const cx = Math.max(b.x1, Math.min(px, b.x2));
    const cy = Math.max(b.y1, Math.min(py, b.y2));
    const dx = px - cx, dy = py - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        px += (dx / d) * (r - d);
        py += (dy / d) * (r - d);
      } else {
        py -= r; // dead center — rare fallback
      }
    }
  }
  return [
    Math.max(40 + r, Math.min(920 - r, px)),
    Math.max(40 + r, Math.min(500 - r, py)),
  ];
}

// ---------- shared: grounded billboard sprite ----------
class Sprite3D {
  constructor(game, texCanvas, wPx, hPx, scale) {
    this.game = game;
    this.baseEmissive = 0x000000;   // enemies get a faint self-glow so they never read as pure black
    this.wPx = wPx; this.hPx = hPx; this.baseScale = scale;
    this.mat = new THREE.MeshLambertMaterial({
      map: game.tex(texCanvas), alphaTest: 0.5, transparent: true,
    });
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(wPx * scale * S, hPx * scale * S), this.mat);
    this.mesh.quaternion.copy(game.camQ);   // billboard (static camera)
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(wPx * scale * S * 0.55, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    game.scene.add(this.mesh);
    game.scene.add(this.shadow);
  }
  // world (x,y) px + facing → mesh placement. flip when facing screen-left.
  sync(x, y, facing, lift = 0) {
    const h = this.hPx * this.baseScale * S;
    this.mesh.position.set(wx3(x), h / 2 + lift, wz3(y));
    this.shadow.position.set(wx3(x), 0.015, wz3(y));
    if (facing !== undefined) {
      const g = this.game;
      const flip = (Math.cos(facing) * g.camRight.x + Math.sin(facing) * g.camRight.z) < 0;
      this.mesh.scale.x = flip ? -1 : 1;
    }
  }
  setOpacity(o) { this.mat.opacity = o; }
  flash(color, ms) { this.flashUntil = this.game.time + ms; this.flashColor = color; }
  tickFlash() {
    if (this.flashUntil && this.game.time < this.flashUntil) {
      this.mat.emissive.setHex(this.flashColor);
    } else if (this.flashUntil) {
      this.mat.emissive.setHex(this.baseEmissive);
      this.flashUntil = 0;
    }
  }
  dispose() {
    this.game.scene.remove(this.mesh); this.game.scene.remove(this.shadow);
    this.mesh.geometry.dispose(); this.mat.dispose();
    this.shadow.geometry.dispose(); this.shadow.material.dispose();
  }
}

// ---------- The Vigil ----------
export class Vigil extends Sprite3D {
  constructor(game, x, y) {
    super(game, game.art.vigil0, 12, 16, 2);      // 24×32 world px
    this.game = game;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.state = 'idle';
    this.stateT = 0;
    this.facing = -Math.PI / 2;
    this.lastMove = { x: 0, y: -1 };
    this.hitIdx = 0;
    this.swingSide = 1;
    this.chainT = 0;
    this.chainQueued = false;
    this.dodgeReadyAt = 0;
    this.iframesUntil = 0;
    this.swingHit = false;
    this.lungeT = 0; this.lungeSp = 0;
    this.followT = 0;
    this.walkT = 0;
    this.ghostT = 0;
    this.dodgeDir = { x: 0, y: -1 };
    this.lamp = TUNE.lampMax;
    this.dmgMult = 1;
    this.zelUntil = 0;
    this.frame = 0;
    // attachments
    this.lantern = new THREE.Mesh(
      new THREE.PlaneGeometry(6 * 2 * S, 8 * 2 * S),
      new THREE.MeshBasicMaterial({ map: game.tex(game.art.lantern), alphaTest: 0.4, transparent: true }));
    this.lantern.quaternion.copy(game.camQ);
    this.blade = new THREE.Mesh(
      new THREE.PlaneGeometry(3 * 2 * S, 14 * 2 * S),
      new THREE.MeshLambertMaterial({ map: game.tex(game.art.blade), alphaTest: 0.4, transparent: true }));
    this.blade.quaternion.copy(game.camQ);
    game.scene.add(this.lantern);
    game.scene.add(this.blade);
  }

  dispose() {
    super.dispose();
    this.game.scene.remove(this.lantern); this.game.scene.remove(this.blade);
    this.lantern.geometry.dispose(); this.blade.geometry.dispose();
  }

  setMap(tex) { this.mat.map = tex; }

  update(time, dt, input) {
    this.stateT += dt;
    if (input.moveX || input.moveY) { this.lastMove.x = input.moveX; this.lastMove.y = input.moveY; }

    // buffered presses (never eaten) — same feel rules as the 2D build
    if (input.light) {
      input.light = false;
      if (this.state === 'light' || this.state === 'heavy') this.chainQueued = true;
      else this.startLight();
    }
    if (input.heavy) {
      input.heavy = false;
      if (this.state === 'idle' || this.state === 'walk') this.startHeavy();
    }
    if (input.dodge) {
      input.dodge = false;
      if (this.state === 'idle' || this.state === 'walk') this.startDodge(time);
      else if (this.state === 'light' && this.stateT > TUNE.lightTimes[this.hitIdx] * 0.55) {
        this.startDodge(time);
      }
    }

    switch (this.state) {
      case 'idle': case 'walk': this.updateFree(dt); break;
      case 'dodge': this.updateDodge(dt); break;
      case 'light': this.updateLight(dt); break;
      case 'heavy': this.updateHeavy(dt); break;
    }

    // integrate + collide
    const [nx, ny] = collideCircle(this.x + this.vx * dt, this.y + this.vy * dt, 9, this.game.colliders);
    this.x = nx; this.y = ny;
    this.syncVisuals(time, dt);
  }

  updateFree(dt) {
    const mx = this.game.worldMoveX || 0, my = this.game.worldMoveY || 0;
    if (mx || my) {
      const len = Math.hypot(mx, my) || 1;
      this.facing = Math.atan2(my / len, mx / len);
      this.vx = (mx / len) * TUNE.moveSpeed;
      this.vy = (my / len) * TUNE.moveSpeed;
      this.walkT += dt;
      if (this.walkT > 0.16) {
        this.walkT = 0;
        this.frame = 1 - this.frame;
        this.setMap(this.frame ? this.game.tex(this.game.art.vigil1) : this.game.tex(this.game.art.vigil0));
      }
      if (this.state !== 'walk') { this.state = 'walk'; this.stateT = 0; }
    } else {
      this.vx = 0; this.vy = 0;
      if (this.state !== 'idle') { this.state = 'idle'; this.stateT = 0; }
    }
    if (this.chainT > 0) {
      this.chainT -= dt;
      if (this.chainT <= 0) { this.hitIdx = 0; this.chainQueued = false; }
    }
    this.setOpacity(1);
  }

  startDodge(time) {
    if (time < this.dodgeReadyAt) return;
    this.dodgeReadyAt = time + TUNE.dodgeCD * 1000;
    this.state = 'dodge'; this.stateT = 0;
    this.iframesUntil = time + TUNE.dodgeIFrames * 1000;
    const mv = this.lastMove;
    if (mv.x || mv.y) {
      const l = Math.hypot(mv.x, mv.y) || 1;
      this.dodgeDir.x = mv.x / l; this.dodgeDir.y = mv.y / l;
    } else {
      this.dodgeDir.x = Math.cos(this.facing); this.dodgeDir.y = Math.sin(this.facing);
    }
    this.chainQueued = false;
    this.game.dustPuff(this.x, this.y + 10, 4);
  }

  updateDodge(dt) {
    const k = this.stateT / TUNE.dodgeTime;
    if (k >= 1) {
      this.state = 'idle'; this.stateT = 0;
      this.setOpacity(1);
      this.game.dustPuff(this.x, this.y + 10, 3);
      return;
    }
    const sp = TUNE.dodgeSpeed * (1.2 - 0.6 * k);
    this.vx = this.dodgeDir.x * sp; this.vy = this.dodgeDir.y * sp;
    this.setOpacity(0.7);
    this.ghostT += dt;
    if (this.ghostT > 0.07) { this.ghostT = 0; this.game.ghost(this); }
  }

  startLight() {
    this.hitIdx = this.chainT > 0 ? Math.min(this.hitIdx + 1, 2) : 0;
    this.swingSide = this.hitIdx === 1 ? -1 : 1;
    this.state = 'light'; this.stateT = 0;
    this.swingHit = false; this.lungeT = 0;
    this.game.spawnSlash(this, false);
  }

  updateLight(dt) {
    if (this.lungeT > 0) {
      this.lungeT -= dt;
      this.vx = Math.cos(this.facing) * this.lungeSp;
      this.vy = Math.sin(this.facing) * this.lungeSp;
    } else { this.vx *= 0.8; this.vy *= 0.8; }
    if (!this.swingHit && this.stateT >= TUNE.lightHitAt) {
      this.swingHit = true;
      this.lungeSp = TUNE.lightLunge[this.hitIdx] / 0.1;
      this.lungeT = 0.1;
      this.game.applyArcHit(
        TUNE.lightRange[this.hitIdx], TUNE.lightCone[this.hitIdx],
        TUNE.lightDmg[this.hitIdx], 190, TUNE.stopLight, false);
    }
    if (this.stateT >= TUNE.lightTimes[this.hitIdx]) {
      this.state = 'idle'; this.stateT = 0;
      this.chainT = TUNE.chainWindow;
      this.vx = 0; this.vy = 0;
      const cont = this.chainQueued && this.hitIdx < 2;
      this.chainQueued = false;
      if (cont) this.startLight();
    }
  }

  startHeavy() {
    this.state = 'heavy'; this.stateT = 0;
    this.swingHit = false; this.followT = 0;
    this.chainQueued = false;
  }

  updateHeavy(dt) {
    const t = this.stateT;
    if (t < TUNE.heavyWindup) { this.vx *= 0.85; this.vy *= 0.85; return; }
    if (!this.swingHit) {
      this.swingHit = true;
      this.game.applyArcHit(TUNE.heavyRange, TUNE.heavyCone, TUNE.heavyDmg, 320, TUNE.stopHeavy, true);
      this.game.spawnSlash(this, true);
      this.vx = Math.cos(this.facing) * 200;
      this.vy = Math.sin(this.facing) * 200;
      this.followT = 0.12;
    }
    if (this.followT > 0) this.followT -= dt;
    else { this.vx = 0; this.vy = 0; }
    if (t >= TUNE.heavyWindup + TUNE.heavyRecover) {
      this.state = 'idle'; this.stateT = 0;
      this.chainT = 0.2;
    }
  }

  syncVisuals(time, dt) {
    this.sync(this.x, this.y, this.facing);
    const a = this.facing;
    const h = 16 * 2 * S;
    // lantern trails behind-side
    const la = a + 2.5;
    const lx = this.x + Math.cos(la) * 15, ly = this.y + Math.sin(la) * 15 + 2;
    this.lantern.position.set(wx3(lx), h * 0.55, wz3(ly));
    // blade at the facing side; gold during heavy windup
    let br = 16, bladeTint = 0xffffff;
    if (this.state === 'heavy' && this.stateT < TUNE.heavyWindup) { br = 21; bladeTint = 0xffd27a; }
    const bx = this.x + Math.cos(a) * br, by = this.y + Math.sin(a) * br;
    this.blade.position.set(wx3(bx), h * 0.62, wz3(by));
    this.blade.material.emissive.setHex(this.state === 'light' ? 0x33160a : 0x000000);
    if (bladeTint !== 0xffffff) this.blade.material.emissive.setHex(0x553311);
    // i-frame shimmer + dodge alpha + zeal warmth
    let op = 1;
    if (this.state !== 'dodge') op = time < this.iframesUntil ? 0.8 : 1;
    else op = 0.7;
    this.setOpacity(op);
    if (this.tintFlashUntil && time < this.tintFlashUntil) this.mat.emissive.setHex(0xd94f2b);
    else if (this.dmgMult > 1) this.mat.emissive.setHex(0x2a1a08);
    else if (!this.flashUntil || time >= this.flashUntil) this.mat.emissive.setHex(0x000000);
    this.tickFlash();
  }
}

// ---------- Enemy base ----------
class Enemy3D extends Sprite3D {
  constructor(game, x, y, texCanvas, wPx, hPx, tune, scale = 2) {
    super(game, texCanvas, wPx, hPx, scale);
    this.x = x; this.y = y;               // world px — simulation position
    this.tune = tune;
    this.maxHp = tune.hp; this.hp = tune.hp;
    this.alive = true;
    this.spawnT = 0.42;                 // scale-in (ported fade)
    this.kbT = 0; this.kbVX = 0; this.kbVY = 0;
    this.vx = 0; this.vy = 0;
    this.facing = 0;
    this.sync(x, y);
    this.mesh.scale.setScalar(0.2);
  }

  tickSpawn(dt) {
    if (this.spawnT > 0) {
      this.spawnT -= dt;
      const k = Math.max(0.2, 1 - this.spawnT / 0.42);
      this.mesh.scale.set(k, k, 1);
      this.setOpacity(k);
      return this.spawnT <= 0;
    }
    return true;
  }

  integrate(dt, colliders) {
    // knockback decays exponentially (ported drag)
    let vx = this.vx, vy = this.vy;
    if (this.kbT > 0) {
      this.kbT -= dt;
      const decay = Math.exp(-6 * dt);
      this.kbVX *= decay; this.kbVY *= decay;
      vx += this.kbVX; vy += this.kbVY;
    }
    const r = (this.tune.touchR || 20) * 0.55;
    const [nx, ny] = collideCircle(this.x + vx * dt, this.y + vy * dt, r, colliders);
    this.x = nx; this.y = ny;
  }

  hit(dmg, dirX, dirY, kb, heavy) {
    if (!this.alive) return false;
    this.hp -= dmg;
    const res = 1 - (this.tune.kbRes || 0);
    this.kbVX = dirX * kb * res; this.kbVY = dirY * kb * res;
    this.kbT = 0.13;
    this.flash(0xffffff, 70);
    if (this.hp <= 0) this.die();
    return true;
  }

  die() {
    this.alive = false;
    this.game.onEnemyKilled(this);
    this.game.burst(this.x, this.y, 14);
    this.mesh.visible = false;
    this.shadow.visible = false;
  }

  syncAI(time, dt, player) {
    this.sync(this.x, this.y, this.facing);
    this.tickFlash();
  }
}

// ---------- Ashen Husk ----------
export class Husk extends Enemy3D {
  constructor(game, x, y) {
    super(game, x, y, game.art.husk, 12, 14, TUNE.husk);
    this.baseEmissive = 0x1c1208; this.mat.emissive.setHex(this.baseEmissive);
    this.touchAt = 0;
    this.wobble = Math.random() * Math.PI * 2;
    this.eyeGlow = game.makeGlow(game.art.glow, 0.44, 0.7);
    this.aura = game.makeGlow(game.art.glow, 0.42, 0.15);
    game.scene.add(this.eyeGlow);
    game.scene.add(this.aura);
  }
  updateAI(time, dt, player) {
    if (!this.tickSpawn(dt)) { this.vx = 0; this.vy = 0; return; }
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    this.wobble += dt * 3.1;
    const sp = this.tune.speed;
    this.vx = nx * sp - ny * Math.sin(this.wobble) * sp * 0.25;
    this.vy = ny * sp + nx * Math.sin(this.wobble) * sp * 0.25;
    this.facing = Math.atan2(dy, dx);
    // eye glow rides above the scene (additive plane, billboarded)
    const h = 14 * 2 * S;
    this.eyeGlow.position.set(wx3(this.x), h * 0.72, wz3(this.y));
    this.eyeGlow.material.opacity = 0.68 + 0.16 * Math.sin(time / 180 + this.wobble);
    this.aura.position.set(wx3(this.x), h * 0.45, wz3(this.y));
    this.aura.position.addScaledVector(this.game.fwd, -0.08);   // camera bias — no z-fight with body
    if (d < this.tune.touchR + 8 && time > this.touchAt) {
      this.touchAt = time + this.tune.touchCD * 1000;
      this.game.damagePlayer(this.tune.dmg, time);
      this.flash(0xff7a29, 90);
    }
    this.syncAI(time, dt, player);
  }
  dispose() { super.dispose(); this.game.scene.remove(this.eyeGlow); this.game.scene.remove(this.aura); }
}

// ---------- Choir Acolyte ----------
export class Acolyte extends Enemy3D {
  constructor(game, x, y) {
    super(game, x, y, game.art.acolyte, 12, 16, TUNE.acolyte);
    this.baseEmissive = 0x120e1e; this.mat.emissive.setHex(this.baseEmissive);
    this.fireAt = game.time + TUNE.acolyte.fireCD * 1000 * (0.6 + Math.random() * 0.8);
    this.panicUntil = 0;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.maskPhase = Math.random() * Math.PI * 2;
    this.maskGlow = game.makeGlow(game.art.glowPale, 0.34, 0);
    game.scene.add(this.maskGlow);
  }
  updateAI(time, dt, player) {
    if (!this.tickSpawn(dt)) { this.vx = 0; this.vy = 0; return; }
    const t = this.tune;
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    let vx = 0, vy = 0;
    if (d < t.panicDist) this.panicUntil = time + t.panicTime * 1000;
    if (time < this.panicUntil) {
      vx = -nx * t.speed * 1.25; vy = -ny * t.speed * 1.25;
    } else if (d > t.keepDist + 30) {
      vx = nx * t.speed; vy = ny * t.speed;
    } else if (d < t.keepDist - 30) {
      vx = -nx * t.speed * 0.8; vy = -ny * t.speed * 0.8;
    } else {
      vx = -ny * t.speed * 0.55 * this.strafe;
      vy = nx * t.speed * 0.55 * this.strafe;
    }
    this.vx = vx; this.vy = vy;
    this.facing = Math.atan2(dy, dx);
    if (time > this.fireAt && d < 420) {
      this.fireAt = time + t.fireCD * 1000 * (0.85 + Math.random() * 0.3);
      this.game.spawnProj(this.x, this.y, Math.atan2(dy, dx), t.projSpeed, t.dmg);
      this.flash(0xffd27a, 80);
    }
    // bone-mask shimmer — cool pale glint so acolytes read in the dark
    const h = 16 * 2 * S;
    this.maskGlow.position.set(wx3(this.x), h * 0.78, wz3(this.y));
    this.maskGlow.material.opacity = 0.24 + 0.1 * Math.sin(time / 240 + this.maskPhase);
    this.syncAI(time, dt, player);
  }
  dispose() { super.dispose(); this.game.scene.remove(this.maskGlow); }
}

// ---------- Grave Tender ----------
export class Tender extends Enemy3D {
  constructor(game, x, y) {
    super(game, x, y, game.art.tender, 12, 16, TUNE.tender);
    this.baseEmissive = 0x181008; this.mat.emissive.setHex(this.baseEmissive);
    this.phase = 'stalk';
    this.phaseUntil = 0;
    this.nextChargeAt = game.time + 1800 + Math.random() * 1200;
    this.chargeDir = { x: 0, y: 0 };
    this.chargeHit = false;
    this.tellGlow = game.makeGlow(game.art.glow, 0.45, 0);
    this.eyeGlow = game.makeGlow(game.art.glow, 0.3, 0);
    game.scene.add(this.tellGlow);
    game.scene.add(this.eyeGlow);
  }
  updateAI(time, dt, player) {
    if (!this.tickSpawn(dt)) { this.vx = 0; this.vy = 0; return; }
    const t = this.tune;
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;

    if (this.phase === 'stalk') {
      if (d > t.chargeRange) { this.vx = nx * t.speed; this.vy = ny * t.speed; }
      else {
        this.vx = 0; this.vy = 0;
        if (time > this.nextChargeAt) {
          this.phase = 'tell';
          this.phaseUntil = time + t.telegraph * 1000;
          this.chargeDir.x = nx; this.chargeDir.y = ny;
          this.mat.emissive.setHex(0x553311);          // gold flare — readable wind-up
          this.game.dustPuff(this.x, this.y + 6, 5);
        }
      }
    } else if (this.phase === 'tell') {
      this.vx = 0; this.vy = 0;
      this.setOpacity(0.7 + 0.3 * Math.sin(time / 55));
      const h = 16 * 2 * S;
      this.tellGlow.position.set(wx3(this.x), h * 0.4, wz3(this.y));
      this.tellGlow.material.opacity = 0.3 + 0.18 * Math.sin(time / 70);
      const s = 0.4 + 0.1 * Math.sin(time / 70);
      this.tellGlow.scale.set(s, s, 1);
      if (time >= this.phaseUntil) {
        this.phase = 'charge';
        this.phaseUntil = time + t.chargeTime * 1000;
        this.chargeHit = false;
        this.setOpacity(1);
        this.tellGlow.material.opacity = 0;
        this.mat.emissive.setHex(0x000000);
        this.flash(0xffd27a, 80);
      }
    } else if (this.phase === 'charge') {
      this.vx = this.chargeDir.x * t.chargeSpeed;
      this.vy = this.chargeDir.y * t.chargeSpeed;
      if (!this.chargeHit && d < t.touchR + 10) {
        this.chargeHit = true;
        this.game.damagePlayer(t.dmg, time);
        this.phase = 'recover';
        this.phaseUntil = time + t.recover * 1000;
        this.vx = 0; this.vy = 0;
      } else if (time >= this.phaseUntil) {
        this.phase = 'recover';
        this.phaseUntil = time + t.recover * 1000;
        this.vx = 0; this.vy = 0;
      }
    } else {
      this.vx = 0; this.vy = 0;
      this.setOpacity(1);
      this.tellGlow.material.opacity = 0;
      if (time >= this.phaseUntil) {
        this.phase = 'stalk';
        this.nextChargeAt = time + t.cd * 1000 * (0.8 + Math.random() * 0.4);
      }
    }
    this.facing = Math.atan2(this.chargeDir.y || dy, this.chargeDir.x || dx);
    // ember eyes: dim while stalking, flare through tell/charge
    const hE = 16 * 2 * S;
    this.eyeGlow.position.set(wx3(this.x), hE * 0.72, wz3(this.y));
    this.eyeGlow.material.opacity = this.phase === 'stalk' ? 0.3 + 0.08 * Math.sin(time / 220)
      : this.phase === 'tell' ? 0.55 : this.phase === 'charge' ? 0.68 : 0.25;
    this.syncAI(time, dt, player);
  }
  hit(dmg, dirX, dirY, kb, heavy) {
    const r = super.hit(dmg, dirX, dirY, kb, heavy);
    if (this.alive && (this.phase === 'tell' || this.phase === 'charge')) {
      this.phase = 'recover';
      this.phaseUntil = this.game.time + 400;
      this.mat.emissive.setHex(0x000000);
      this.setOpacity(1);
    }
    return r;
  }
  dispose() { super.dispose(); this.game.scene.remove(this.tellGlow); this.game.scene.remove(this.eyeGlow); }
}

// ---------- Pale Warden ----------
export class Warden extends Enemy3D {
  constructor(game, x, y) {
    super(game, x, y, game.art.warden, 14, 18, TUNE.warden, 2.5);   // elite size
    this.baseEmissive = 0x10141c; this.mat.emissive.setHex(this.baseEmissive);
    this.shielded = true;
    this.regenAt = 0;
    this.touchAt = 0;
    this.shieldGlow = game.makeGlow(game.art.glowPale, 0.75, 0.6);
    game.scene.add(this.shieldGlow);
  }
  updateAI(time, dt, player) {
    if (!this.tickSpawn(dt)) { this.vx = 0; this.vy = 0; return; }
    const t = this.tune;
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;

    if (!this.shielded && time > this.regenAt) {
      this.shielded = true;
      this.mat.emissive.setHex(0x000000);
      this.game.burst(this.x, this.y, 6);
    }
    const sp = this.shielded ? t.speed : t.speed * 1.3;
    if (d > t.keepDist) { this.vx = nx * sp; this.vy = ny * sp; }
    else { this.vx = 0; this.vy = 0; }
    this.facing = Math.atan2(dy, dx);

    const h = 18 * 2.5 * S;
    this.shieldGlow.position.set(wx3(this.x), h * 0.5, wz3(this.y));
    this.shieldGlow.material.opacity = this.shielded ? 0.64 + 0.16 * Math.sin(time / 300) : 0;

    if (d < t.touchR + 8 && time > this.touchAt) {
      this.touchAt = time + 1000;
      this.game.damagePlayer(t.dmg, time);
      this.flash(0xff7a29, 90);
    }
    this.syncAI(time, dt, player);
  }
  hit(dmg, dirX, dirY, kb, heavy) {
    if (!this.alive) return false;
    if (this.shielded) {
      if (!heavy) {
        // clang: no damage, minimal push, pale spark
        this.game.burst(this.x + dirX * 10, this.y + dirY * 10, 4);
        this.flash(0xbcd0e8, 70);
        this.kbVX = dirX * kb * 0.25; this.kbVY = dirY * kb * 0.25;
        this.kbT = 0.08;
        return false;
      }
      // heavy: shield shatters — damage lands through the break
      this.shielded = false;
      this.regenAt = this.game.time + this.tune.vulnTime * 1000 + this.tune.shieldRegen * 1000;
      this.game.burst(this.x, this.y, 18);
      this.shieldGlow.material.opacity = 0;
    }
    return super.hit(dmg, dirX, dirY, kb, heavy);
  }
  die() {
    this.game.scene.remove(this.shieldGlow);
    super.die();
  }
  dispose() { super.dispose(); this.game.scene.remove(this.shieldGlow); }
}
