import Phaser from 'phaser';
import { VIEW, TUNE } from '../core/constants.js';
import { buildTextures } from '../art/textures.js';
import { Vigil } from '../entities/player.js';
import { Dummy } from '../entities/dummy.js';
import { LampSystem } from '../systems/lamp.js';
import { TouchControls } from '../systems/touch.js';

// M1 test chamber: movement + dodge + strike feel + Ember Lamp light.
// Precursor to RunScene (M2). All feel values live in core/constants.js.
export class ChamberScene extends Phaser.Scene {
  constructor() { super('Chamber'); }

  create() {
    window.__av.scene = 'Chamber';
    window.__av.chamber = this;
    buildTextures(this);
    this.physics.world.setBounds(0, 0, VIEW.w, VIEW.h);
    this.cameras.main.setBackgroundColor('#0b0b12');

    // floor
    this.add.tileSprite(VIEW.w / 2, VIEW.h / 2, VIEW.w, VIEW.h, 'floor').setDepth(0);

    // walls & pillars (static, y-sorted)
    this.walls = this.physics.add.staticGroup();
    const T = 32;
    const block = (x, y, w, h, key = 'wall') => {
      const img = this.walls.create(x, y, key);
      img.setDisplaySize(w, h);
      img.body.updateFromGameObject();
      img.setDepth(y + h / 2);
      return img;
    };
    block(VIEW.w / 2, T / 2, VIEW.w, T);
    block(VIEW.w / 2, VIEW.h - T / 2, VIEW.w, T);
    block(T / 2, VIEW.h / 2, T, VIEW.h - 2 * T);
    block(VIEW.w - T / 2, VIEW.h / 2, T, VIEW.h - 2 * T);
    for (const [px, py] of [[256, 208], [704, 208], [256, 368], [704, 368]]) {
      block(px, py, 32, 64, 'pillar');
    }
    block(480, 128, 128, T);                 // broken stubs
    block(480, 416, 128, T);

    // braziers: decor + secondary lights
    const brazXy = [[128, 112], [832, 112], [128, 432], [832, 432]];
    for (const [bx, by] of brazXy) this.add.image(bx, by, 'brazier').setScale(1.5).setDepth(by + 8);

    // dummies
    this.dummies = [[360, 280], [600, 280], [480, 352]].map(([x, y]) => new Dummy(this, x, y));
    this.physics.add.collider(this.dummies, this.walls);
    this.physics.add.collider(this.dummies, this.dummies);

    // player
    this.player = new Vigil(this, 480, 300);
    this.physics.add.collider(this.player, this.walls);
    window.__av.player = this.player;

    // lamp & darkness
    this.lampSys = new LampSystem(this, brazXy.map(([x, y]) => ({ x, y, r: TUNE.brazierRadius })));
    this.lampSys.setLamp(this.player.lamp);

    // particles
    this.sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 60, max: 240 }, angle: { min: 0, max: 360 },
      scale: { start: 1.3, end: 0 }, alpha: { start: 1, end: 0 },
      lifespan: { min: 180, max: 420 }, blendMode: 'ADD', emitting: false,
    }).setDepth(900);
    this.dustFx = this.add.particles(0, 0, 'dust', {
      speed: { min: 10, max: 70 }, angle: { min: 0, max: 360 },
      scale: { start: 1, end: 0 }, alpha: { start: 0.7, end: 0 },
      lifespan: { min: 250, max: 520 }, emitting: false,
    }).setDepth(890);

    // HUD
    this.add.text(VIEW.w / 2, 14, 'ASHEN VIGIL · M1 TEST CHAMBER', {
      fontFamily: 'monospace', fontSize: '12px', color: '#6a6a72',
    }).setOrigin(0.5, 0).setDepth(2000);
    this.add.text(VIEW.w / 2, VIEW.h - 14, 'WASD/arrows move · J/click light · K heavy · SPACE dodge · R restart · ESC title', {
      fontFamily: 'monospace', fontSize: '10px', color: '#5a5a64',
    }).setOrigin(0.5, 1).setDepth(2000);

    // input
    this.keys = this.input.keyboard.addKeys('W,A,S,D,J,K,R,ESC,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT');
    this.mouseLight = false;
    this.mouseHeavy = false;
    if (this.input.mouse) this.input.mouse.disableContextMenu();
    this.input.on('pointerdown', (p) => {
      if (p.wasTouch) return;               // touch uses on-screen controls
      if (p.leftButtonDown()) this.mouseLight = true;
      else if (p.rightButtonDown()) this.mouseHeavy = true;
    });

    // M1.1 mobile: virtual joystick + action buttons (touch devices only)
    this.touch = new TouchControls(this);

    this.inputMoveX = 0;
    this.inputMoveY = 0;
    this.freezeUntil = 0;
  }

  // ---------- combat helpers (called by Vigil / Dummy) ----------
  applyArcHit(range, coneDeg, dmg, kb, stopMs, heavy) {
    const p = this.player;
    let hits = 0;
    for (const d of this.dummies) {
      if (!d.alive) continue;
      const dx = d.x - p.x, dy = d.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > range + 14) continue;
      let ang = Math.atan2(dy, dx) - p.facing;
      while (ang > Math.PI) ang -= Math.PI * 2;
      while (ang < -Math.PI) ang += Math.PI * 2;
      if (Math.abs(ang) > Phaser.Math.DegToRad(coneDeg / 2)) continue;
      const hx = p.x + Math.cos(p.facing) * Math.min(dist, range);
      const hy = p.y + Math.sin(p.facing) * Math.min(dist, range);
      d.hit(dmg, Math.cos(p.facing), Math.sin(p.facing), kb);
      this.sparks.explode(heavy ? 16 : 9, hx, hy);
      hits++;
    }
    if (hits > 0) {
      this.freezeUntil = this.time.now + stopMs;   // hitstop
      if (heavy) this.cameras.main.shake(110, 0.005);
    }
    return hits;
  }

  spawnSlash(player, heavy) {
    const s = this.add.image(player.x, player.y, 'slash')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(900)
      .setRotation(player.facing)
      .setScale(heavy ? 0.62 : 0.42).setAlpha(0.95);
    if (heavy) s.setTint(0xffd27a);
    this.tweens.add({
      targets: s, scale: s.scale * 1.3, alpha: 0,
      duration: heavy ? 200 : 150, onComplete: () => s.destroy(),
    });
  }

  burst(x, y, n) { this.sparks.explode(n, x, y); }
  dustPuff(x, y, n) { this.dustFx.explode(n, x, y); }

  ghost(player) {
    const g = this.add.image(player.x, player.y, player.texture.key)
      .setScale(player.scaleX).setDepth(player.depth - 1).setAlpha(0.4).setTint(0x2a1a3a);
    this.tweens.add({ targets: g, alpha: 0, duration: 280, onComplete: () => g.destroy() });
  }

  // ---------- main loop ----------
  update(time, delta) {
    const dt = Math.min(delta, 50) / 1000;
    const k = this.keys;
    const ts = this.touch.state;
    const input = {
      moveX: ts.moveX || ((k.D.isDown || k.RIGHT.isDown) ? 1 : 0) - ((k.A.isDown || k.LEFT.isDown) ? 1 : 0),
      moveY: ts.moveY || ((k.S.isDown || k.DOWN.isDown) ? 1 : 0) - ((k.W.isDown || k.UP.isDown) ? 1 : 0),
      light: Phaser.Input.Keyboard.JustDown(k.J) || this.mouseLight || ts.light,
      heavy: Phaser.Input.Keyboard.JustDown(k.K) || this.mouseHeavy || ts.heavy,
      dodge: Phaser.Input.Keyboard.JustDown(k.SPACE) || Phaser.Input.Keyboard.JustDown(k.SHIFT) || ts.dodge,
    };
    ts.light = ts.heavy = ts.dodge = false;   // consume edge-triggered touch flags
    this.mouseLight = false;
    this.mouseHeavy = false;
    this.inputMoveX = input.moveX;
    this.inputMoveY = input.moveY;

    if (Phaser.Input.Keyboard.JustDown(k.R)) { this.scene.restart(); return; }
    if (Phaser.Input.Keyboard.JustDown(k.ESC)) { this.scene.start('Title'); return; }

    // hitstop: world freezes, lamp flicker continues (punch without losing mood)
    if (time < this.freezeUntil) {
      this.lampSys.update(this.player, dt);
      return;
    }

    for (const d of this.dummies) d.setDepth(d.y);   // y-sort
    this.player.update(time, dt, input);
    this.lampSys.update(this.player, dt);
  }
}