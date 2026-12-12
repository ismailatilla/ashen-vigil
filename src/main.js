// ASHEN VIGIL — Phaser boot + scene registry.
// Living design document: DESIGN.md · Engine: Phaser 3 (MIT) + Vite.
import Phaser from 'phaser';
import { TitleScene } from './scenes/TitleScene.js';
import { RunScene } from './scenes/RunScene.js';
import { ChamberScene } from './scenes/ChamberScene.js';

// Validation gate #2 (html5-game-dev): runtime error collector for browser probes.
const errLog = (window.__err = window.__err || []);
window.addEventListener('error', (e) => {
  const st = (e.error && e.error.stack) ? String(e.error.stack).split('\n')[1] || '' : '';
  errLog.push(String(e.message || e.error) + (st.trim() ? ' @ ' + st.trim() : ''));
});
window.addEventListener('unhandledrejection', (e) => errLog.push('promise: ' + String(e.reason)));

export const VERSION = '0.4.0-iso';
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
  scene: [TitleScene, RunScene, ChamberScene],
});

window.__av.game = game;

// Safety net: Phaser's RAF loop stops rescheduling when the step callback throws
// (requestAnimationFrame is scheduled AFTER the callback) — one bad frame would
// freeze the whole game. Wrap the loop callback: errors get logged, loop lives.
{
  const raf = game.loop.raf;
  const orig = raf.callback;
  raf.callback = function (time) {
    try { orig(time); }
    catch (e) {
      if (errLog.length < 50) {
        errLog.push('loop: ' + (e && e.stack ? String(e.stack).split('\n').slice(0, 2).join(' | ') : String(e)));
      }
    }
  };
}