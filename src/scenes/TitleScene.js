import Phaser from 'phaser';
import { VIEW } from '../core/constants.js';

const W = VIEW.w, H = VIEW.h;

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    window.__av.scene = 'Title';
    this.cameras.main.setBackgroundColor('#0a0a0f');
    this.add.rectangle(W / 2, H / 2, W, H, 0x191026, 0.55); // dusk wash

    // eclipse motif: gold corona + void disc
    const cx = W / 2, cy = H / 2 - 46;
    const corona = this.add.circle(cx, cy, 58, 0xffd27a, 0.85);
    corona.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: corona, scale: 1.08, alpha: 0.65,
      duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });
    this.add.circle(cx, cy, 52, 0x060309, 1);

    // drifting embers
    for (let i = 0; i < 26; i++) {
      const e = this.add.circle(
        Phaser.Math.Between(0, W),
        Phaser.Math.Between(H * 0.4, H),
        Phaser.Math.Between(1, 3),
        0xff7a29, Phaser.Math.FloatBetween(0.3, 0.9),
      );
      e.setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: e,
        y: e.y - Phaser.Math.Between(80, 220),
        x: e.x + Phaser.Math.Between(-40, 40),
        alpha: 0,
        duration: Phaser.Math.Between(2600, 5200),
        delay: Phaser.Math.Between(0, 2600),
        repeat: -1,
        onRepeat: () => {
          e.x = Phaser.Math.Between(0, W);
          e.y = Phaser.Math.Between(H * 0.5, H + 20);
          e.alpha = Phaser.Math.FloatBetween(0.3, 0.9);
        },
      });
    }

    this.add.text(W / 2, H / 2 + 66, 'ASHEN VIGIL', {
      fontFamily: 'monospace', fontSize: '54px', color: '#e8e0d0',
    }).setOrigin(0.5);
    this.add.text(W / 2, H / 2 + 110, 'the last ember', {
      fontFamily: 'monospace', fontSize: '15px', color: '#ffd27a',
    }).setOrigin(0.5);

    const press = this.add.text(W / 2, H / 2 + 146, 'press any key · or tap', {
      fontFamily: 'monospace', fontSize: '12px', color: '#8a8a94',
    }).setOrigin(0.5);
    this.tweens.add({ targets: press, alpha: 0.25, duration: 900, yoyo: true, repeat: -1 });

    this.add.text(W / 2, H - 22, 'v' + ((window.__av && window.__av.version) || '?') + ' · design document: DESIGN.md · Phaser 3 + Vite · MIT', {
      fontFamily: 'monospace', fontSize: '10px', color: '#5a5a64',
    }).setOrigin(0.5);

    const go = () => this.scene.start('Run');   // M2a: title → run (Chamber stays as dev scene)
    this.input.keyboard.once('keydown', go);
    this.input.once('pointerdown', go);
  }
}