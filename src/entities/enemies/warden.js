import { Enemy } from './base.js';
import { TUNE } from '../../core/constants.js';

// Pale Warden — shielded elite (DESIGN.md §4.3, "the Ashes guard's bow"):
// light attacks clang off the pale bulwark; only a HEAVY strike breaks it.
// Break opens a vulnerable window (vulnTime); the shield re-forms after
// shieldRegen seconds. When open it lunges 30% faster.
export class Warden extends Enemy {
  constructor(scene, x, y) {
    super(scene, x, y, 'warden', TUNE.warden, 2.5);   // elite size: reads bigger than the pack
    this.shielded = true;
    this.regenAt = 0;
    this.touchAt = 0;
    this.shieldGlow = scene.add.image(x, y, 'glowPale')
      .setBlendMode(Phaser.BlendModes.ADD).setScale(0.75).setAlpha(0.6)
      .setDepth(1001);
    this.once('destroy', () => { if (this.shieldGlow) this.shieldGlow.destroy(); });
  }

  updateAI(time, dt, player) {
    const t = this.tune;
    if (!this.spawned) { this.body.setVelocity(0, 0); return; }
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;

    if (!this.shielded && time > this.regenAt) {
      this.shielded = true;
      this.clearTint();
      this.scene.burst(this.x, this.y, 6);
    }
    const sp = this.shielded ? t.speed : t.speed * 1.3;   // desperate lunge when open
    if (d > t.keepDist) this.body.setVelocity(nx * sp, ny * sp);
    else this.body.setVelocity(0, 0);
    this.setDepth(this.y);
    this.shieldGlow.setPosition(this.view.x, this.view.y - 3);
    this.shieldGlow.setAlpha(this.shielded ? 0.52 + 0.14 * Math.sin(time / 300) : 0);

    if (d < t.touchR + 8 && time > this.touchAt) {
      this.touchAt = time + 1000;
      this.scene.damagePlayer(t.dmg, time);
      this.setTintFill(0xff7a29);
      this.scene.time.delayedCall(90, () => { if (this.alive) this.clearTint(); });
    }
  }

  hit(dmg, dirX, dirY, kb, heavy) {
    if (!this.alive) return false;
    if (this.shielded) {
      if (!heavy) {
        // clang: no damage, minimal push, pale spark
        this.scene.burst(this.x + dirX * 10, this.y + dirY * 10, 4);
        this.setTintFill(0xbcd0e8);
        this.scene.time.delayedCall(70, () => { if (this.alive) this.clearTint(); });
        this.setVelocity(dirX * kb * 0.25, dirY * kb * 0.25);
        this.kbT = 0.08;
        return false;
      }
      // heavy: shield shatters — damage lands through the break
      this.shielded = false;
      this.regenAt = this.scene.time.now + this.tune.vulnTime * 1000 + this.tune.shieldRegen * 1000;
      this.scene.burst(this.x, this.y, 18);
      this.shieldGlow.setAlpha(0);
    }
    return super.hit(dmg, dirX, dirY, kb, heavy);
  }

  die() {
    if (this.shieldGlow) { this.shieldGlow.destroy(); this.shieldGlow = null; }
    super.die();
  }
}