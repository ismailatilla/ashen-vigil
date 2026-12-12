import { Enemy } from './base.js';
import { TUNE } from '../../core/constants.js';

// Grave Tender — telegraphed charge (DESIGN.md §4.3): stalks to charge range,
// freezes for a 0.6s tell (ember flare, direction locked), then lunges in a
// straight line. One damage per charge; getting hit during tell/charge
// staggers it back to stalk (Hades-forgiving punish window).
export class Tender extends Enemy {
  constructor(scene, x, y) {
    super(scene, x, y, 'tender', TUNE.tender);
    this.phase = 'stalk';          // stalk | tell | charge | recover
    this.phaseUntil = 0;
    this.nextChargeAt = scene.time.now + 1800 + Math.random() * 1200;
    this.chargeDir = { x: 0, y: 0 };
    this.chargeHit = false;
    // tell flare: warm glow ring under the sprite so the wind-up pops at distance
    this.tellGlow = scene.add.image(x, y, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD).setScale(0.45).setAlpha(0).setDepth(1001);
    this.once('destroy', () => { if (this.tellGlow) this.tellGlow.destroy(); });
  }

  updateAI(time, dt, player) {
    const t = this.tune;
    if (!this.spawned) { this.body.setVelocity(0, 0); return; }
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;

    if (this.phase === 'stalk') {
      if (d > t.chargeRange) {
        this.body.setVelocity(nx * t.speed, ny * t.speed);
      } else {
        this.body.setVelocity(0, 0);
        if (time > this.nextChargeAt) {
          this.phase = 'tell';
          this.phaseUntil = time + t.telegraph * 1000;
          this.chargeDir.x = nx; this.chargeDir.y = ny;   // direction locks at the tell
          this.setTint(0xffd27a);                          // gold flare — readable wind-up
          this.scene.dustPuff(this.x, this.y + 6, 5);
        }
      }
    } else if (this.phase === 'tell') {
      this.body.setVelocity(0, 0);
      this.setAlpha(0.7 + 0.3 * Math.sin(time / 55));      // flare pulse = the tell
      this.tellGlow.setPosition(this.view.x, this.view.y);      // growing warm ring
      this.tellGlow.setAlpha(0.3 + 0.18 * Math.sin(time / 70));
      this.tellGlow.setScale(0.4 + 0.1 * Math.sin(time / 70));
      if (time >= this.phaseUntil) {
        this.phase = 'charge';
        this.phaseUntil = time + t.chargeTime * 1000;
        this.chargeHit = false;
        this.setAlpha(1);
        this.tellGlow.setAlpha(0);
        this.clearTint();
        this.setTintFill(0xffd27a);
        this.scene.time.delayedCall(80, () => { if (this.alive) this.clearTint(); });
      }
    } else if (this.phase === 'charge') {
      this.body.setVelocity(this.chargeDir.x * t.chargeSpeed, this.chargeDir.y * t.chargeSpeed);
      if (!this.chargeHit && d < t.touchR + 10) {
        this.chargeHit = true;
        this.scene.damagePlayer(t.dmg, time);
        this.phase = 'recover';
        this.phaseUntil = time + t.recover * 1000;
        this.body.setVelocity(0, 0);
      } else if (time >= this.phaseUntil) {
        this.phase = 'recover';
        this.phaseUntil = time + t.recover * 1000;
        this.body.setVelocity(0, 0);
      }
    } else {                                              // recover — vulnerable
      this.body.setVelocity(0, 0);
      this.setAlpha(1);
      this.tellGlow.setAlpha(0);
      if (time >= this.phaseUntil) {
        this.phase = 'stalk';
        this.nextChargeAt = time + t.cd * 1000 * (0.8 + Math.random() * 0.4);
      }
    }
    this.setDepth(this.y);
  }

  hit(dmg, dirX, dirY, kb, heavy) {
    const r = super.hit(dmg, dirX, dirY, kb, heavy);
    // interrupting a tell/charge staggers the Tender (forgiving counterplay)
    if (this.alive && (this.phase === 'tell' || this.phase === 'charge')) {
      this.phase = 'recover';
      this.phaseUntil = this.scene.time.now + 400;
      this.clearTint();
      this.setAlpha(1);
    }
    return r;
  }
}