import { Enemy } from './base.js';
import { TUNE } from '../../core/constants.js';

// Choir Acolyte — ranged "hymn" projectiles; keeps mid distance, strafes,
// and panics (flees fast) when the Vigil closes in (DESIGN.md §4.3).
export class Acolyte extends Enemy {
  constructor(scene, x, y) {
    super(scene, x, y, 'acolyte', TUNE.acolyte);
    this.fireAt = scene.time.now + TUNE.acolyte.fireCD * 1000 * (0.6 + Math.random() * 0.8);
    this.panicUntil = 0;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
  }

  updateAI(time, dt, player) {
    const t = this.tune;
    if (!this.spawned) { this.body.setVelocity(0, 0); return; }
    const dx = player.x - this.x, dy = player.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d, ny = dy / d;
    let vx = 0, vy = 0;

    if (d < t.panicDist) this.panicUntil = time + t.panicTime * 1000;
    if (time < this.panicUntil) {
      vx = -nx * t.speed * 1.25; vy = -ny * t.speed * 1.25;       // flee
    } else if (d > t.keepDist + 30) {
      vx = nx * t.speed; vy = ny * t.speed;                        // close in
    } else if (d < t.keepDist - 30) {
      vx = -nx * t.speed * 0.8; vy = -ny * t.speed * 0.8;          // back off
    } else {
      vx = -ny * t.speed * 0.55 * this.strafe;                     // orbit strafe
      vy = nx * t.speed * 0.55 * this.strafe;
    }
    this.body.setVelocity(vx, vy);
    this.setDepth(this.y);

    // fire hymn projectile when roughly in range
    if (time > this.fireAt && d < 420) {
      this.fireAt = time + t.fireCD * 1000 * (0.85 + Math.random() * 0.3);
      this.scene.spawnProj(this.x, this.y, Math.atan2(dy, dx), t.projSpeed, t.dmg);
      this.setTintFill(0xffd27a);
      this.scene.time.delayedCall(80, () => { if (this.alive) this.clearTint(); });
    }
  }
}