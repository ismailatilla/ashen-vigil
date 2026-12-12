// ASHEN VIGIL — M0 scaffold
// Boots to an eclipse title screen. The real game lands milestone by milestone.
// Living design document: DESIGN.md · Engine: Phaser 3 (MIT) + Vite.

import Phaser from 'phaser';

// Validation gate #2 (html5-game-dev): runtime error collector for browser probes.
const errLog = (window.__err = window.__err || []);
window.addEventListener('error', (e) => errLog.push(String(e.message || e.error)));
window.addEventListener('unhandledrejection', (e) => errLog.push('promise: ' + String(e.reason)));

const VERSION = '0.1.0-m0';
const W = 960;
const H = 540;

// Probe handle for browser validation gates (state probes via js()).
window.__av = { version: VERSION, scene: 'boot' };

class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  create() {
    this.scene.start('Title');
  }
}

class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    window.__av.scene = 'Title';
    this.cameras.main.setBackgroundColor('#0a0a0f');
    this.add.rectangle(W / 2, H / 2, W, H, 0x191026, 0.55); // dusk wash

    // Eclipse motif: gold corona ring + void disc swallowing the sun
    const cx = W / 2;
    const cy = H / 2 - 46;
    const corona = this.add.circle(cx, cy, 58, 0xffd27a, 0.85);
    corona.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: corona, scale: 1.08, alpha: 0.65,
      duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });
    this.add.circle(cx, cy, 52, 0x060309, 1);

    // Drifting embers rising from the ash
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
    this.add.text(W / 2, H / 2 + 110, 'the last ember · M0 scaffold', {
      fontFamily: 'monospace', fontSize: '15px', color: '#ffd27a',
    }).setOrigin(0.5);
    this.add.text(W / 2, H - 26, 'design document: DESIGN.md · Phaser 3 + Vite · MIT', {
      fontFamily: 'monospace', fontSize: '11px', color: '#6a6a72',
    }).setOrigin(0.5);

    this.input.keyboard.once('keydown', () => {
      // M1: the Vigil begins (test chamber)
    });
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#0a0a0f',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene],
});

window.__av.game = game;