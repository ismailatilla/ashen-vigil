// ASHEN VIGIL — Phaser boot + scene registry.
// Living design document: DESIGN.md · Engine: Phaser 3 (MIT) + Vite.
import Phaser from 'phaser';
import { TitleScene } from './scenes/TitleScene.js';
import { ChamberScene } from './scenes/ChamberScene.js';

// Validation gate #2 (html5-game-dev): runtime error collector for browser probes.
const errLog = (window.__err = window.__err || []);
window.addEventListener('error', (e) => {
  const st = (e.error && e.error.stack) ? String(e.error.stack).split('\n')[1] || '' : '';
  errLog.push(String(e.message || e.error) + (st.trim() ? ' @ ' + st.trim() : ''));
});
window.addEventListener('unhandledrejection', (e) => errLog.push('promise: ' + String(e.reason)));

export const VERSION = '0.1.1-m1';
window.__av = { version: VERSION, scene: 'boot' };

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  backgroundColor: '#0a0a0f',
  pixelArt: true,
  input: { activePointers: 3 },
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [TitleScene, ChamberScene],
});

window.__av.game = game;