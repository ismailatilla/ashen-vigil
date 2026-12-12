import { Enemy } from './base.js';
import { TUNE } from '../../core/constants.js';

// Ashen Husk — slow melee swarm pressure (DESIGN.md §4.3): shambling chase
// with a slight sideways drift, contact damage on a per-enemy cooldown.
export class Husk extends Enemy {
  constructor(scene, x, y) {
    super(scene, x, y, 'husk', TUNE.husk);
    this.touchAt = 0;
    this.wobble = Math.random() * Math.PI * 2;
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
    // contact damage (player i-frames checked scene-side)
    if (d < this.tune.touchR + 8 && time > this.touchAt) {
      this.touchAt = time + this.tune.touchCD * 1000;
      this.scene.damagePlayer(this.tune.dmg, time);
      this.setTintFill(0xff7a29);
      this.scene.time.delayedCall(90, () => { if (this.alive) this.clearTint(); });
    }
  }
}