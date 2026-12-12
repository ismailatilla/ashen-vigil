import Phaser from 'phaser';
import { VIEW, TUNE, PALETTE } from '../core/constants.js';

// Ember Lamp (DESIGN.md §4.1): the lamp IS health — darkness overlay with a soft
// light hole around the player, secondary brazier lights, warm additive glow,
// and the HUD lamp bar. Radius scales with lamp fraction + flickers.
export class LampSystem {
  constructor(scene, extraLights = []) {
    this.scene = scene;
    this.lights = extraLights;
    this.t = 0;

    if (!scene.textures.exists('darkCanvas')) {
      scene.textures.createCanvas('darkCanvas', VIEW.w, VIEW.h);
    }
    this.darkTex = scene.textures.get('darkCanvas');
    this.ctx = this.darkTex.getContext();
    scene.add.image(0, 0, 'darkCanvas').setOrigin(0).setDepth(1000);

    this.glow = scene.add.image(0, 0, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(1001);
    this.brazGlows = extraLights.map((L) =>
      scene.add.image(L.x, L.y, 'glow')
        .setBlendMode(Phaser.BlendModes.ADD).setDepth(1001)
        .setScale((L.r / 64) * 1.7).setAlpha(0.42));

    // HUD: lantern icon + ember bar (bottom-left), above darkness
    const hx = 20, hy = VIEW.h - 30;
    scene.add.image(hx + 4, hy + 5, 'lantern').setScale(1.5).setDepth(2000);
    scene.add.rectangle(hx + 22, hy + 5, 128, 12, 0x14141c).setOrigin(0, 0.5).setDepth(2000);
    this.barFill = scene.add.rectangle(hx + 24, hy + 5, 124, 8, PALETTE.gold).setOrigin(0, 0.5).setDepth(2001);
    const frame = scene.add.rectangle(hx + 22, hy + 5, 128, 12).setOrigin(0, 0.5).setDepth(2002);
    frame.setFillStyle(0x000000, 0);
    frame.setStrokeStyle(1, 0x4a4a55);
    scene.add.text(hx + 158, hy + 5, 'EMBER', {
      fontFamily: 'monospace', fontSize: '9px', color: '#6a6a72',
    }).setOrigin(0, 0.5).setDepth(2000);
  }

  setLamp(v) {
    const f = Phaser.Math.Clamp(v / TUNE.lampMax, 0, 1);
    this.barFill.width = Math.max(0, 124 * f);
    this.barFill.fillColor = f > 0.4 ? PALETTE.gold : (f > 0.2 ? PALETTE.ember : 0xd94f2b);
  }

  update(player, dt) {
    this.t += dt;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    ctx.fillStyle = 'rgba(6,3,9,' + TUNE.darkAlpha + ')';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.globalCompositeOperation = 'destination-out';

    // player light — radius follows lamp fraction, flickers like fire
    const lampFrac = Phaser.Math.Clamp(player.lamp / TUNE.lampMax, 0, 1);
    const flick = 1 + 0.045 * Math.sin(this.t * 9.3) + 0.03 * Math.sin(this.t * 23.7 + 1.7);
    const r = TUNE.lightRadius * (0.58 + 0.42 * lampFrac) * flick;
    let g = ctx.createRadialGradient(player.x, player.y, 0, player.x, player.y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.85)');
    g.addColorStop(0.8, 'rgba(0,0,0,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(player.x, player.y, r, 0, Math.PI * 2); ctx.fill();

    // brazier lights
    for (const L of this.lights) {
      const br = L.r * (1 + 0.06 * Math.sin(this.t * 7.1 + L.x * 0.13));
      g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, br);
      g.addColorStop(0, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(L.x, L.y, br, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    this.darkTex.refresh();

    // warm glow rides the player
    this.glow.setPosition(player.x, player.y)
      .setScale(r / 64)
      .setAlpha(0.45 + 0.12 * Math.sin(this.t * 9.3));
  }
}