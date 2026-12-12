import Phaser from 'phaser';
import { Enemy } from './base.js';
import { TUNE } from '../../core/constants.js';

// Ashen Husk — slow melee swarm pressure (DESIGN.md §4.3): shambling chase
// with a slight sideways drift, contact damage on a per-enemy cooldown.
// Brightness pass (0.2.1): ember eye glow rides ABOVE the darkness layer
// (depth 1002) so husks read as glowing eyes in the dark, not invisible blobs.
export class Husk extends Enemy {
  constructor(scene, x, y) {
    super(scene, x, y, 'husk', TUNE.husk);
    this.touchAt = 0;
    this.wobble = Math.random() * Math.PI * 2;
    this.eyeGlow = scene.add.image(x, y - 4, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.28).setAlpha(0.58).setDepth(1002);
    this.once('destroy', () => { if (this.eyeGlow) this.eyeGlow.destroy(); });
  }

  updateAI(time, dt, player) {
    if (!this.spawned) { this.body.setVelocity(0, 0); return; }
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    this.wobble += dt * 3.1;
    const sp = this.tune.speed;
    // shamble: forward + slight perpendicular sway
    this.body.setVelocity(
      nx * sp - ny * Math.sin(this.wobble) * sp * 0.25,
      ny * sp + nx * Math.sin(this.wobble) * sp * 0.25,
    );
    this.setDepth(this.y);
    this.eyeGlow.setPosition(this.view.x, this.view.y - 5);
    this.eyeGlow.setAlpha(0.5 + 0.14 * Math.sin(time / 180 + this.wobble));
    // contact damage (player i-frames checked scene-side)
    if (d < this.tune.touchR + 8 && time > this.touchAt) {
      this.touchAt = time + this.tune.touchCD * 1000;
      this.scene.damagePlayer(this.tune.dmg, time);
      this.setTintFill(0xff7a29);
      this.scene.time.delayedCall(90, () => { if (this.alive) this.clearTint(); });
    }
  }

  die() {
    if (this.eyeGlow) { this.eyeGlow.destroy(); this.eyeGlow = null; }
    super.die();
  }
}