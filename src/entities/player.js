import Phaser from 'phaser';
import { TUNE } from '../core/constants.js';

// The Vigil — last ember-bearer. M1 state machine: idle/walk/dodge/light/heavy.
// Feel rules (DESIGN.md §9.3, Hades-forgiving): inputs are buffered, never eaten;
// late dodge-cancel inside swings; generous i-frames.
export class Vigil extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, 'vigil0');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setScale(2);                        // 12×16 art → 24×32 world px
    this.setDepth(10);
    this.body.setSize(8, 12).setOffset(2, 3);
    this.setCollideWorldBounds(true);

    this.lantern = scene.add.image(x, y, 'lantern').setScale(2);
    this.blade = scene.add.image(x, y, 'blade').setScale(2);

    this.state = 'idle';
    this.stateT = 0;
    this.facing = -Math.PI / 2;              // up
    this.lastMove = new Phaser.Math.Vector2(0, -1);
    this.hitIdx = 0;                         // combo hit index (0-based)
    this.swingSide = 1;                      // alternating slash direction
    this.chainT = 0;                         // chain window remaining (s)
    this.chainQueued = false;                // buffered press during a swing
    this.dodgeReadyAt = 0;                   // scene time ms
    this.iframesUntil = 0;
    this.swingHit = false;
    this.lungeT = 0;
    this.lungeSp = 0;
    this.pendingDashT = 0;               // hit-dash: seconds until the earned dash fires
    this.hitDashMem = new Phaser.Math.Vector2(0, 0);   // last direction pressed during the window
    this.dodgeBufT = 0;                  // buffered dodge (s of game time — pauses in hitstop), never eaten
    this.now = 0;                        // scene time, refreshed every update()
    this.followT = 0;
    this.walkT = 0;
    this.ghostT = 0;
    this.dodgeDir = new Phaser.Math.Vector2(0, -1);
    this.lamp = TUNE.lampMax;
    this.dmgMult = 1;                    // ember zeal (tithe reward)
    this.zelUntil = 0;
  }

  update(time, dt, input) {
    this.now = time;
    this.stateT += dt;
    if (this.dodgeBufT > 0) this.dodgeBufT -= dt;   // game-time buffer (hitstop-safe)
    if (input.moveX || input.moveY) this.lastMove.set(input.moveX, input.moveY);

    // --- buffered presses (never eaten)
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
        this.startDodge(time);               // late dodge-cancel (forgiving)
      } else {
        this.dodgeBufT = 0.6;              // buffered — fires on the first free frame, never eaten
      }
    }

    // --- hit-dash: landing a hit schedules a dash after TUNE.hitDashDelay.
    // Direction: keys held at the window's END; any direction pressed anywhere
    // in the window is remembered, so tap-and-release still counts. A buffered
    // manual dodge wins (the player wants i-frames).
    if (this.pendingDashT > 0) {
      const wmx = this.scene.inputMoveX || 0;
      const wmy = this.scene.inputMoveY || 0;
      if (wmx || wmy) {
        const wlen = Math.hypot(wmx, wmy) || 1;
        this.hitDashMem.set(wmx / wlen, wmy / wlen);
      }
      this.pendingDashT -= dt;
      if (this.pendingDashT <= 0) {
        this.pendingDashT = 0;
        if (this.dodgeBufT <= 0 && this.state !== 'dodge') this.tryHitDash();
      }
    }

    switch (this.state) {
      case 'idle':
      case 'walk': this.updateFree(dt); break;
      case 'dodge': this.updateDodge(dt); break;
      case 'light': this.updateLight(dt); break;
      case 'heavy': this.updateHeavy(dt); break;
    }
    this.syncVisuals(time);
  }

  // ---------- free states ----------
  updateFree(dt) {
    // buffered dodge fires the moment we're free (retried while on cooldown)
    if (this.dodgeBufT > 0 && this.now >= this.dodgeReadyAt) {
      this.dodgeBufT = 0;
      this.startDodge(this.now);
      return;
    }
    const mx = this.scene.inputMoveX || 0;   // set by scene before update()
    const my = this.scene.inputMoveY || 0;
    if (mx || my) {
      const len = Math.hypot(mx, my) || 1;
      const nx = mx / len, ny = my / len;
      this.facing = Math.atan2(ny, nx);
      this.body.setVelocity(nx * TUNE.moveSpeed, ny * TUNE.moveSpeed);
      this.walkT += dt;
      if (this.walkT > 0.16) {
        this.walkT = 0;
        this.setTexture(this.texture.key === 'vigil0' ? 'vigil1' : 'vigil0');
      }
      if (this.state !== 'walk') { this.state = 'walk'; this.stateT = 0; }
    } else {
      this.body.setVelocity(0, 0);
      this.setTexture('vigil0');
      if (this.state !== 'idle') { this.state = 'idle'; this.stateT = 0; }
    }
    if (this.chainT > 0) {
      this.chainT -= dt;
      if (this.chainT <= 0) { this.hitIdx = 0; this.chainQueued = false; }
    }
    this.setAlpha(1);
  }

  // ---------- dodge ----------
  startDodge(time) {
    if (time < this.dodgeReadyAt) return;
    this.dodgeReadyAt = time + TUNE.dodgeCD * 1000;
    this.state = 'dodge';
    this.stateT = 0;
    this.iframesUntil = time + TUNE.dodgeIFrames * 1000;
    const mv = this.lastMove;
    if (mv.x || mv.y) this.dodgeDir.set(mv.x, mv.y).normalize();
    else this.dodgeDir.set(Math.cos(this.facing), Math.sin(this.facing));
    this.chainQueued = false;
    this.scene.dustPuff(this.x, this.y + 10, 4);
  }

  updateDodge(dt) {
    const k = this.stateT / TUNE.dodgeTime;
    if (k >= 1) {
      this.state = 'idle'; this.stateT = 0;
      this.setTexture('vigil0');
      this.setAlpha(1);
      this.scene.dustPuff(this.x, this.y + 10, 3);
      return;
    }
    const sp = TUNE.dodgeSpeed * (1.2 - 0.6 * k);   // ease-out roll
    this.body.setVelocity(this.dodgeDir.x * sp, this.dodgeDir.y * sp);
    this.setAlpha(0.7);
    this.ghostT += dt;
    if (this.ghostT > 0.07) { this.ghostT = 0; this.scene.ghost(this); }
  }

  // ---------- hit-dash ----------
  // Earned by landing a hit: a repositioning dash toward the currently held
  // keys. No i-frames and no dodge-cooldown cost — that's the Space tool's job.
  tryHitDash() {
    const mx = this.scene.inputMoveX || 0;
    const my = this.scene.inputMoveY || 0;
    let dx = mx, dy = my;
    if (!dx && !dy && (this.hitDashMem.x || this.hitDashMem.y)) {
      dx = this.hitDashMem.x;            // released before the window ended —
      dy = this.hitDashMem.y;            // the remembered direction still counts
    }
    if (!dx && !dy) return;              // no direction given in the window — stay put
    const len = Math.hypot(dx, dy) || 1;
    this.dodgeDir.set(dx / len, dy / len);
    this.state = 'dodge';
    this.stateT = 0;
    this.ghostT = 0;
    this.chainQueued = false;
    this.scene.dustPuff(this.x, this.y + 10, 4);
  }

  // ---------- light combo ----------
  startLight() {
    this.hitIdx = this.chainT > 0 ? Math.min(this.hitIdx + 1, 2) : 0;
    this.swingSide = this.hitIdx === 1 ? -1 : 1;
    this.state = 'light';
    this.stateT = 0;
    this.swingHit = false;
    this.lungeT = 0;
    this.setTexture('vigil0');
    this.scene.spawnSlash(this, false);
  }

  updateLight(dt) {
    if (this.lungeT > 0) {
      this.lungeT -= dt;
      this.body.setVelocity(Math.cos(this.facing) * this.lungeSp, Math.sin(this.facing) * this.lungeSp);
    }
    if (!this.swingHit && this.stateT >= TUNE.lightHitAt) {
      this.swingHit = true;
      this.lungeSp = TUNE.lightLunge[this.hitIdx] / 0.1;
      this.lungeT = 0.1;
      const hits = this.scene.applyArcHit(
        TUNE.lightRange[this.hitIdx], TUNE.lightCone[this.hitIdx],
        TUNE.lightDmg[this.hitIdx], 190, TUNE.stopLight, false);
      if (hits > 0) { this.pendingDashT = TUNE.hitDashDelay; this.hitDashMem.set(0, 0); }
    }
    if (this.stateT >= TUNE.lightTimes[this.hitIdx]) {
      this.state = 'idle';
      this.stateT = 0;
      this.chainT = TUNE.chainWindow;
      this.body.setVelocity(0, 0);
      const cont = this.chainQueued && this.hitIdx < 2;
      this.chainQueued = false;
      if (cont) this.startLight();
    }
  }

  // ---------- heavy ----------
  startHeavy() {
    this.state = 'heavy';
    this.stateT = 0;
    this.swingHit = false;
    this.followT = 0;
    this.chainQueued = false;
    this.setTexture('vigil0');
  }

  updateHeavy(dt) {
    const t = this.stateT;
    if (t < TUNE.heavyWindup) {
      this.body.setVelocity(this.body.velocity.x * 0.85, this.body.velocity.y * 0.85);
      return;
    }
    if (!this.swingHit) {
      this.swingHit = true;
      this.blade.clearTint();
      const hits = this.scene.applyArcHit(TUNE.heavyRange, TUNE.heavyCone, TUNE.heavyDmg, 320, TUNE.stopHeavy, true);
      if (hits > 0) { this.pendingDashT = TUNE.hitDashDelay; this.hitDashMem.set(0, 0); }
      this.scene.spawnSlash(this, true);
      this.body.setVelocity(Math.cos(this.facing) * 200, Math.sin(this.facing) * 200);
      this.followT = 0.12;
    }
    if (this.followT > 0) this.followT -= dt;
    else this.body.setVelocity(0, 0);
    if (t >= TUNE.heavyWindup + TUNE.heavyRecover) {
      this.state = 'idle';
      this.stateT = 0;
      this.chainT = 0.2;
    }
  }

  // ---------- visuals ----------
  syncVisuals(time) {
    const a = this.facing;
    // lantern trails behind-side
    const la = a + 2.5;
    this.lantern.setPosition(this.x + Math.cos(la) * 15, this.y + Math.sin(la) * 15 + 2);
    this.lantern.setDepth(this.y + 7);

    // blade: idle at facing side; sweep during light swings; raised during heavy windup
    let br = 16, brot = a + Math.PI / 2;
    if (this.state === 'light') {
      const dur = TUNE.lightTimes[this.hitIdx];
      const k = Phaser.Math.Clamp(this.stateT / dur, 0, 1);
      const sweep = this.hitIdx === 2 ? 1.6 : 1.15;
      const off = Phaser.Math.Linear(-sweep, sweep, k) * this.swingSide;
      brot = a + Math.PI / 2 + off;
      br = 13 + 9 * Math.sin(k * Math.PI);
      this.blade.clearTint();
    } else if (this.state === 'heavy') {
      if (this.stateT < TUNE.heavyWindup) {
        brot = a + Math.PI / 2 - 1.0;
        br = 21;
        this.blade.setTint(0xffd27a);
      } else {
        const k = Phaser.Math.Clamp((this.stateT - TUNE.heavyWindup) / TUNE.heavyRecover, 0, 1);
        brot = a + Math.PI / 2 + Phaser.Math.Linear(-1.0, 1.2, k);
        br = 18;
        this.blade.clearTint();
      }
    } else {
      this.blade.clearTint();
    }
    this.blade.setPosition(this.x + Math.cos(a) * br, this.y + Math.sin(a) * br);
    this.blade.setRotation(brot);
    this.blade.setDepth(this.y + 9);

    // y-sort + i-frame shimmer
    this.setDepth(this.y + 8);
    this.setTint(this.dmgMult > 1 ? 0xffe0b0 : 0xffffff);   // zeal warm glow
    if (this.state !== 'dodge') this.setAlpha(time < this.iframesUntil ? 0.8 : 1);
  }
}