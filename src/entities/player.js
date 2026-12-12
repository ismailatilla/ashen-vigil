import Phaser from 'phaser';
import { TUNE } from '../core/constants.js';
import { ISO, isoProject, isoScreenAngle, isoDepth } from '../core/iso.js';

// The Vigil — last ember-bearer. M1 state machine: idle/walk/dodge/light/heavy.
// Feel rules (DESIGN.md §9.3, Hades-forgiving): inputs are buffered, never eaten;
// late dodge-cancel inside swings; generous i-frames.
export class Vigil extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, 'vigil0');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setScale(2);                        // 12×16 art → 24×32 world px (logic, invisible)
    this.setDepth(10);
    this.body.setSize(8, 12).setOffset(2, 3);
    this.setCollideWorldBounds(true);
    this.setVisible(false);                 // ISO: logic sprite invisible; view renders

    const p0 = isoProject(x, y);
    this.view = scene.add.image(p0.x, p0.y, 'vigil0').setScale(2 * ISO.VIEW_K);
    this.shadow = scene.add.image(p0.x, p0.y + 10, 'shadow').setScale(1.2);
    this.lantern = scene.add.image(p0.x, p0.y, 'lantern').setScale(2 * ISO.VIEW_K);
    this.blade = scene.add.image(p0.x, p0.y, 'blade').setScale(2 * ISO.VIEW_K);
    this.once('destroy', () => {
      if (this.view) this.view.destroy();
      if (this.shadow) this.shadow.destroy();
      if (this.lantern) this.lantern.destroy();
      if (this.blade) this.blade.destroy();
    });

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
    this.followT = 0;
    this.walkT = 0;
    this.ghostT = 0;
    this.dodgeDir = new Phaser.Math.Vector2(0, -1);
    this.lamp = TUNE.lampMax;
    this.dmgMult = 1;                    // ember zeal (tithe reward)
    this.zelUntil = 0;
  }

  update(time, dt, input) {
    this.stateT += dt;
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
      this.scene.applyArcHit(
        TUNE.lightRange[this.hitIdx], TUNE.lightCone[this.hitIdx],
        TUNE.lightDmg[this.hitIdx], 190, TUNE.stopLight, false);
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
      this.scene.applyArcHit(TUNE.heavyRange, TUNE.heavyCone, TUNE.heavyDmg, 320, TUNE.stopHeavy, true);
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

  // ---------- visuals (iso: world logic → projected view space) ----------
  syncVisuals(time) {
    const a = this.facing;
    const d = isoDepth(this.x, this.y);
    const pv = isoProject(this.x, this.y);

    // lantern trails behind-side (world offset → projected)
    const la = a + 2.5;
    const lp = isoProject(this.x + Math.cos(la) * 15, this.y + Math.sin(la) * 15 + 2);
    this.lantern.setPosition(lp.x, lp.y);
    this.lantern.setDepth(d + 4);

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
    const bp = isoProject(this.x + Math.cos(a) * br, this.y + Math.sin(a) * br);
    this.blade.setPosition(bp.x, bp.y);
    this.blade.setRotation(isoScreenAngle(brot));
    this.blade.setDepth(d + 5);

    // view mirror: position, depth, texture, scale, alpha, tint
    if (this.state !== 'dodge') this.setAlpha(time < this.iframesUntil ? 0.8 : 1);
    this.view.setPosition(pv.x, pv.y);
    this.view.setDepth(d);
    this.view.setScale(this.scaleX * ISO.VIEW_K);
    this.view.setTexture(this.texture.key);
    this.view.setAlpha(this.alpha);
    this.shadow.setPosition(pv.x, pv.y + 12);
    this.shadow.setDepth(d - 1);
    if (this.tintFill) this.view.setTintFill(this.tintTopLeft);
    else this.view.setTint(this.dmgMult > 1 ? 0xffe0b0 : 0xffffff);
  }
}