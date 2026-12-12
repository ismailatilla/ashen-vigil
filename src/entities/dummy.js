import Phaser from 'phaser';

// Training dummy — M1 strike-feel target. Hades-forgiving: fast respawn (1.8s).
export class Dummy extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, 'dummy');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setScale(1.5);
    this.body.setSize(10, 16).setOffset(3, 5);
    this.body.setDrag(900);                  // knockback decay
    this.setCollideWorldBounds(true);
    this.homeX = x;
    this.homeY = y;
    this.maxHp = 50;
    this.hp = this.maxHp;
    this.alive = true;
    this.setDepth(y);
  }

  hit(dmg, dirX, dirY, kb) {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.setVelocity(dirX * kb, dirY * kb);
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => { if (this.alive) this.clearTint(); });
    if (this.hp <= 0) this.die();
    return true;
  }

  die() {
    this.alive = false;
    this.scene.burst(this.x, this.y, 16);
    this.setVisible(false);
    this.body.enable = false;
    this.scene.time.delayedCall(1800, () => this.respawn());
  }

  respawn() {
    this.hp = this.maxHp;
    this.alive = true;
    this.clearTint();
    this.setPosition(this.homeX, this.homeY);
    this.setVelocity(0, 0);
    this.body.enable = true;
    this.setVisible(true);
    this.setAlpha(0);
    this.scene.tweens.add({ targets: this, alpha: 1, duration: 400 });
    this.scene.dustPuff(this.x, this.y + 8, 6);
  }
}