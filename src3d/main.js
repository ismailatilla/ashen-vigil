// ASHEN VIGIL — true-3D boot (branch true-3d, "yöntem 2": real 3D).
import { Game, VERSION } from './game.js';

// Same hardening hooks as the 2D build: window.onerror → __err + #err banner,
// RAF safety net, debug handle.
window.__av = { version: VERSION, scene: 'true3d', errors: [] };

const onErr = (ev) => {
  const msg = ev.message + ' @ ' + (ev.filename || '').split('/').pop() + ':' + ev.lineno;
  if (!window.__av.errors) window.__av.errors = [];
  window.__av.errors.push(msg);
  console.error('[av3]', msg);
  let b = document.getElementById('err');
  if (!b) {
    b = document.createElement('div');
    b.id = 'err';
    b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;background:#3a0a0a;color:#ffb3a0;font:12px monospace;padding:4px 8px;z-index:99;white-space:pre-wrap';
    document.body.appendChild(b);
  }
  b.textContent = window.__av.errors.slice(-4).join('\n');
};
window.addEventListener('error', onErr);
window.addEventListener('unhandledrejection', (e) => onErr({ message: 'rejection: ' + e.reason, lineno: 0 }));

// RAF safety net
let last = performance.now();
const tick = (t) => { requestAnimationFrame(tick); last = t; };
requestAnimationFrame(tick);

const container = document.getElementById('app') || document.body;
try {
  window.__av.game = new Game(container);
} catch (e) {
  onErr({ message: 'boot: ' + (e && e.stack ? e.stack : e), lineno: 0 });
}
