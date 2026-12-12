import Phaser from 'phaser';
import { ISO, isoProject, isoDepth } from '../../core/iso.js';

// Enemy base (DESIGN.md §4.3). Shared: hp / knockback / hit flash / ember death,
// spawn fade-in, and a knockback window that briefly overrides AI.
// Hades-forgiving: no instakill mechanics; difficulty comes from density (§9.3).
// ISO (branch iso-3d): the physics sprite is invisible LOGIC — it keeps world
// coordinates so all AI/collision code stays top-down. `view` (iso-projected
// image) + `shadow` mirror it every frame via syncIsoView().
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, texKey, tune, scale = 2) {
    super(scene, x, y, texKey);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setScale(scale);
    this.setDepth(y);
    this.setCollideWorldBounds(true);
    this.setVisible(false);              // logic only — the view renders
    this.tune = tune;
    this.maxHp = tune.hp;
    this.hp = tune.hp;
    this.alive = true;
    this.spawned = false;      // fade-in guard: no actions until visible
    this.kbT = 0;              // knockback window remaining (s)
    this.body.setDrag(600);    // knockback decay
    this.setAlpha(0);

    const p0 = isoProject(x, y);
    this.view = scene.add.image(p0.x, p0.y, texKey).setScale(scale * ISO.VIEW_K);
    this.shadow = scene.add.image(p0.x, p0.y + 8, 'shadow').setScale(scale * 0.55);
    this.once('destroy', () => {
      if (this.view) { this.view.destroy(); this.view = null; }
      if (this.shadow) { this.shadow.destroy(); this.shadow = null; }
    });

    scene.tweens.add({
      targets: this, alpha: 1, duration: 420,
      onComplete: () => { this.spawned = true; },
    });
  }

  // Mirror logic state → iso view (called by RunScene after AI).
  syncIsoView() {
    if (!this.view) return;
    const p = isoProject(this.x, this.y);
    const d = isoDepth(this.x, this.y);
    this.view.setPosition(p.x, p.y);
    this.view.setDepth(d);
    this.view.setScale(this.scaleX * ISO.VIEW_K);
    this.view.setTexture(this.texture.key);
    this.view.setAlpha(this.alpha);
    if (this.shadow) {
      this.shadow.setPosition(p.x, p.y + 8);
      this.shadow.setDepth(d - 1);
    }
    if (this.tintFill) this.view.setTintFill(this.tintTopLeft);
    else if (this.tintTopLeft !== 0xffffff) this.view.setTint(this.tintTopLeft);
    else this.view.clearTint();
  }

  updateAI(time, dt, player) { /* subclass */ }

  // Returns true while the knockback window owns this enemy (AI stands down).
  tickKB(dt) {
    if (this.kbT <= 0) return false;
    this.kbT -= dt;
    return true;
  }

  hit(dmg, dirX, dirY, kb) {
    if (!this.alive) return false;
    this.hp -= dmg;
    const res = 1 - (this.tune.kbRes || 0);
    this.setVelocity(dirX * kb * res, dirY * kb * res);
    this.kbT = 0.13;
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => { if (this.alive) this.clearTint(); });
    if (this.hp <= 0) this.die();
    return true;
  }

  die() {
    this.alive = false;
    this.scene.onEnemyKilled(this);
    this.scene.burst(this.x, this.y, 14);
    this.setVisible(false);
    if (this.view) this.view.setVisible(false);
    if (this.shadow) this.shadow.setVisible(false);
    this.body.enable = false;
    this.setVelocity(0, 0);
  }
}
