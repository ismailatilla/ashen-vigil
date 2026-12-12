import Phaser from 'phaser';
import { VIEW, TUNE } from '../core/constants.js';
import { buildTextures } from '../art/textures.js';
import { Vigil } from '../entities/player.js';
import { Husk } from '../entities/enemies/husk.js';
import { Acolyte } from '../entities/enemies/acolyte.js';
import { Tender } from '../entities/enemies/tender.js';
import { Warden } from '../entities/enemies/warden.js';
import { LampSystem } from '../systems/lamp.js';
import { TouchControls } from '../systems/touch.js';
import { generateRun, makeRng } from '../systems/rooms.js';

// M2a: one run = 12 seeded single-screen arenas (DESIGN.md §3).
// Clear the room → exit door opens → descend. The Ember Lamp IS health AND
// vision — it carries across rooms; lamp oil refills it. Death → Title.
export class RunScene extends Phaser.Scene {
  constructor() { super('Run'); }

  create(data) {
    window.__av.scene = 'Run';
    window.__av.run = this;
    buildTextures(this);
    this.seed = (data && data.seed) || (Date.now() % 2147483647);
    this.rooms = generateRun(this.seed, TUNE.runRooms);
    this.roomIdx = 0;
    this.rng = makeRng((this.seed ^ 0x9e3779b9) >>> 0);
    this.over = false;
    this.cleared = false;
    this.transitioning = false;
    this.freezeUntil = 0;

    this.physics.world.setBounds(0, 0, VIEW.w, VIEW.h);
    this.cameras.main.setBackgroundColor('#0b0b12');
    this.add.tileSprite(VIEW.w / 2, VIEW.h / 2, VIEW.w, VIEW.h, 'floor').setDepth(0);

    // persistent groups: colliders bind once, children swap per room
    this.walls = this.physics.add.staticGroup();
    this.enemyGroup = this.physics.add.group();
    this.projGroup = this.physics.add.group();

    this.player = new Vigil(this, 90, 300);
    window.__av.player = this.player;
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.enemyGroup, this.walls);
    this.physics.add.collider(this.enemyGroup, this.enemyGroup);
    // Projectile hits are distance-checked in update(): Phaser's group-vs-sprite
    // overlap callback hands the SPRITE as arg1 (not the group child) — that once
    // destroyed the Vigil on the first hymn hit. Keep physics callbacks free of
    // argument-order assumptions.

    // particles (same feel kit as the chamber)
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

    // lamp system (fixed corner braziers in every room)
    const braz = [[128, 112], [832, 112], [128, 432], [832, 432]]
      .map(([x, y]) => ({ x, y, r: TUNE.brazierRadius }));
    this.lampSys = new LampSystem(this, braz);
    this.lampSys.setLamp(this.player.lamp);

    // HUD
    this.add.text(VIEW.w / 2, 12, 'ASHEN VIGIL · THE ASHEN NAVE', {
      fontFamily: 'monospace', fontSize: '12px', color: '#6a6a72',
    }).setOrigin(0.5, 0).setDepth(2000);
    this.roomText = this.add.text(VIEW.w / 2, 30, '', {
      fontFamily: 'monospace', fontSize: '11px', color: '#ffd27a',
    }).setOrigin(0.5, 0).setDepth(2000);
    this.stateText = this.add.text(VIEW.w / 2, VIEW.h - 14, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#5a5a64',
    }).setOrigin(0.5, 1).setDepth(2000);

    // input (keyboard + mouse + touch — one merge, M1.1 pattern)
    this.keys = this.input.keyboard.addKeys('W,A,S,D,J,K,E,ESC,UP,DOWN,LEFT,RIGHT,SPACE,SHIFT');
    this.mouseLight = false;
    this.mouseHeavy = false;
    if (this.input.mouse) this.input.mouse.disableContextMenu();
    this.input.on('pointerdown', (p) => {
      // touch/mouse: tapping the altar interacts (mobile tithe path)
      if (this.altar && !this.titheDone &&
          Phaser.Math.Distance.Between(p.worldX, p.worldY, this.altar.x, this.altar.y) < 70) {
        this.tryTithe(this.time.now);
      }
      if (p.wasTouch) return;
      if (p.leftButtonDown()) this.mouseLight = true;
      else if (p.rightButtonDown()) this.mouseHeavy = true;
    });
    this.touch = new TouchControls(this);
    this.inputMoveX = 0;
    this.inputMoveY = 0;

    this.buildRoom(0);
  }

  // ---------- room construction ----------
  buildRoom(i) {
    for (const e of this.enemies || []) e.destroy();
    for (const p of this.projs || []) p.destroy();
    for (const o of this.oils || []) o.destroy();
    for (const d of this.decor || []) d.destroy();
    if (this.altar) { this.altar.destroy(); this.altar = null; }
    if (this.altarGlow) { this.altarGlow.destroy(); this.altarGlow = null; }
    if (this.altarText) { this.altarText.destroy(); this.altarText = null; }
    this.walls.clear(true, true);
    this.enemyGroup.clear(true, false);

    const room = this.rooms[i];
    this.roomIdx = i;
    this.cleared = false;
    window.__av.room = i;

    // perimeter walls + seeded pillar layout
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
    for (const [px, py, pw, ph] of room.layout) block(px, py, pw, ph, 'pillar');

    // decor: corner braziers (visual; their light lives in LampSystem)
    this.decor = [];
    for (const [bx, by] of [[128, 112], [832, 112], [128, 432], [832, 432]]) {
      this.decor.push(this.add.image(bx, by, 'brazier').setScale(1.5).setDepth(by + 8));
    }

    // doors: left entry arch (visual) + right exit (opens on clear)
    this.decor.push(this.add.image(26, 270, 'door').setDepth(298).setFlipX(true));
    this.doorExit = this.add.image(VIEW.w - 26, 270, 'door').setDepth(298);
    this.doorBeacon = this.add.image(VIEW.w - 26, 270, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(1002).setScale(0.55).setAlpha(0.28);
    this.doorGlow = this.add.image(VIEW.w - 26, 270, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(1002).setScale(1.5).setAlpha(0);
    this.decor.push(this.doorExit, this.doorBeacon, this.doorGlow);

    // enemies
    this.enemies = [];
    for (const e of room.enemies) {
      const inst = e.type === 'husk' ? new Husk(this, e.x, e.y)
        : e.type === 'acolyte' ? new Acolyte(this, e.x, e.y)
        : e.type === 'tender' ? new Tender(this, e.x, e.y)
        : new Warden(this, e.x, e.y);
      this.enemies.push(inst);
      this.enemyGroup.add(inst);
    }

    // lamp oil pickups
    this.oils = room.oil.map(([ox, oy]) =>
      this.add.image(ox, oy, 'oil').setScale(2).setDepth(oy));

    // Ember Tithe altar (M2b §4.1): enemy-free room; offer lamp % for a reward
    this.titheDone = false;
    if (room.type === 'tithe' && room.altar) {
      const [ax, ay] = room.altar;
      this.altar = this.add.image(ax, ay, 'altar').setScale(2).setDepth(ay);
      this.altarGlow = this.add.image(ax, ay - 16, 'glow')
        .setBlendMode(Phaser.BlendModes.ADD).setScale(0.5).setAlpha(0.5).setDepth(1001);
      this.altarText = this.add.text(ax, ay - 60, '', {
        fontFamily: 'monospace', fontSize: '10px', color: '#ffd27a',
      }).setOrigin(0.5).setDepth(2000);
    } else {
      this.altar = null;
      this.altarGlow = null;
      this.altarText = null;
    }

    // projectiles
    this.projs = [];

    // player enters from the left; the lamp carries across rooms
    this.player.setPosition(90, 300);
    this.player.body.setVelocity(0, 0);
    this.player.setAlpha(1);

    this.roomText.setText('ROOM ' + (i + 1) + ' / ' + this.rooms.length + ' · seed ' + this.seed);
    this.cameras.main.fadeIn(280, 6, 3, 9);
  }

  // ---------- combat helpers (called by Vigil / enemies) ----------
  applyArcHit(range, coneDeg, dmg, kb, stopMs, heavy) {
    const p = this.player;
    let hits = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > range + 14) continue;
      let ang = Math.atan2(dy, dx) - p.facing;
      while (ang > Math.PI) ang -= Math.PI * 2;
      while (ang < -Math.PI) ang += Math.PI * 2;
      if (Math.abs(ang) > Phaser.Math.DegToRad(coneDeg / 2)) continue;
      const hx = p.x + Math.cos(p.facing) * Math.min(dist, range);
      const hy = p.y + Math.sin(p.facing) * Math.min(dist, range);
      const mult = this.player.dmgMult || 1;   // ember zeal (tithe reward)
      e.hit(dmg * mult, Math.cos(p.facing), Math.sin(p.facing), kb, heavy);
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

  spawnProj(x, y, angle, speed, dmg) {
    const p = this.projGroup.create(x, y, 'proj');
    p.setBlendMode(Phaser.BlendModes.ADD).setDepth(1002).setScale(1.7);
    p.body.setAllowGravity(false);
    p.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    p.dieAt = this.time.now + TUNE.acolyte.projLife * 1000;
    p.dmg = dmg;
    this.projs.push(p);
    return p;
  }

  onEnemyKilled(enemy) {
    // oil drop — generosity over stinginess (§9.3)
    if (this.rng() < TUNE.oilDropChance) {
      this.oils.push(this.add.image(enemy.x, enemy.y, 'oil').setScale(2).setDepth(enemy.y));
    }
  }

  burst(x, y, n) { this.sparks.explode(n, x, y); }
  dustPuff(x, y, n) { this.dustFx.explode(n, x, y); }

  ghost(player) {
    const g = this.add.image(player.x, player.y, player.texture.key)
      .setScale(player.scaleX).setDepth(player.depth - 1).setAlpha(0.4).setTint(0x2a1a3a);
    this.tweens.add({ targets: g, alpha: 0, duration: 280, onComplete: () => g.destroy() });
  }

  // Ember Tithe (DESIGN.md §4.1): offer 25% of the lamp at the altar.
  // Reward roll: heal (1.5× returned) or ember zeal (+30% damage, 18s).
  tryTithe(time) {
    if (!this.altar || this.titheDone || this.over || this.transitioning) return;
    const p = this.player;
    if (Phaser.Math.Distance.Between(p.x, p.y, this.altar.x, this.altar.y) > 90) return;
    const pay = Math.ceil(p.lamp * TUNE.tithe.offerPct);
    if (p.lamp - pay < 10) {
      const warn = this.add.text(p.x, p.y - 30, 'too little ember to offer', {
        fontFamily: 'monospace', fontSize: '10px', color: '#d94f2b',
      }).setOrigin(0.5).setDepth(2001);
      this.tweens.add({ targets: warn, alpha: 0, duration: 1200, onComplete: () => warn.destroy() });
      return;
    }
    p.lamp -= pay;
    this.lampSys.setLamp(p.lamp);
    this.titheDone = true;
    this.altar.setAlpha(0.45);
    this.burst(this.altar.x, this.altar.y - 16, 16);
    let msg;
    if (this.rng() < 0.5) {
      const back = Math.round(pay * TUNE.tithe.healMul);
      p.lamp = Math.min(TUNE.lampMax, p.lamp + back);
      this.lampSys.setLamp(p.lamp);
      msg = 'the ember returns (+' + back + ')';
    } else {
      p.dmgMult = TUNE.tithe.zealMult;
      p.zelUntil = time + TUNE.tithe.zealTime * 1000;
      msg = 'ember zeal: +' + Math.round((TUNE.tithe.zealMult - 1) * 100) + '% damage';
    }
    const t = this.add.text(this.altar.x, this.altar.y - 60, msg, {
      fontFamily: 'monospace', fontSize: '11px', color: '#ffd27a',
    }).setOrigin(0.5).setDepth(2001);
    this.tweens.add({ targets: t, y: t.y - 20, alpha: 0, duration: 1800, onComplete: () => t.destroy() });
  }

  // ---------- lamp = health ----------
  damagePlayer(dmg, time) {
    if (this.over) return;
    if (time < this.player.iframesUntil) return;   // dodge / mercy i-frames
    // §4.1 dark double-edge: below 40% lamp, foes strike 25% harder
    if (this.player.lamp / TUNE.lampMax < 0.4) dmg = Math.round(dmg * 1.25);
    this.player.lamp = Math.max(0, this.player.lamp - dmg);
    this.lampSys.setLamp(this.player.lamp);
    this.player.iframesUntil = time + TUNE.mercyIFrames;
    this.player.setTintFill(0xd94f2b);
    this.time.delayedCall(90, () => { if (!this.over) this.player.clearTint(); });
    this.cameras.main.shake(90, 0.004);
    this.burst(this.player.x, this.player.y, 6);
    if (this.player.lamp <= 0) this.gameOver();
  }

  openDoor() {
    this.cleared = true;
    this.doorGlow.setAlpha(0.8);
    this.doorExit.setTint(0xffd27a);
    this.burst(this.doorExit.x, this.doorExit.y, 12);
  }

  nextRoom() {
    if (this.transitioning || this.over) return;
    if (this.roomIdx + 1 >= this.rooms.length) { this.runComplete(); return; }
    this.transitioning = true;
    this.cameras.main.fadeOut(240, 6, 3, 9);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.buildRoom(this.roomIdx + 1);
      this.transitioning = false;
    });
  }

  gameOver() {
    if (this.over) return;
    this.over = true;
    this.player.body.setVelocity(0, 0);
    this.burst(this.player.x, this.player.y, 26);
    this.cameras.main.fadeOut(520, 6, 3, 9);
    this.time.delayedCall(540, () => this.showDeathScreen());
  }

  endScreen(title, titleColor, sub) {
    const cx = VIEW.w / 2, cy = VIEW.h / 2;
    this.add.rectangle(cx, cy, VIEW.w, VIEW.h, 0x060309, 0.55).setDepth(3000);
    this.add.text(cx, cy - 26, title, {
      fontFamily: 'monospace', fontSize: '26px', color: titleColor,
    }).setOrigin(0.5).setDepth(3001);
    this.add.text(cx, cy + 10, sub, {
      fontFamily: 'monospace', fontSize: '11px', color: '#8a8a94',
    }).setOrigin(0.5).setDepth(3001);
    const press = this.add.text(cx, cy + 44, 'press any key', {
      fontFamily: 'monospace', fontSize: '12px', color: '#ffd27a',
    }).setOrigin(0.5).setDepth(3001);
    this.tweens.add({ targets: press, alpha: 0.3, duration: 800, yoyo: true, repeat: -1 });
    let done = false;
    const leave = () => { if (!done) { done = true; this.scene.start('Title'); } };
    this.time.delayedCall(350, () => {
      this.input.keyboard.once('keydown', leave);
      this.input.once('pointerdown', leave);
    });
  }

  showDeathScreen() {
    this.endScreen('THE EMBER FADES', '#e8e0d0',
      'fell in room ' + (this.roomIdx + 1) + ' · seed ' + this.seed);
  }

  runComplete() {
    if (this.over) return;
    this.over = true;
    this.cameras.main.fadeOut(400, 6, 3, 9);
    this.time.delayedCall(420, () => {
      this.endScreen('THE ASHEN NAVE IS CLEANSED', '#ffd27a',
        'the stairway down waits… (M3: The Hushed Saint)');
    });
  }

  // ---------- main loop ----------
  update(time, delta) {
    if (this.over) return;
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

    if (Phaser.Input.Keyboard.JustDown(k.ESC)) { this.scene.start('Title'); return; }
    if (Phaser.Input.Keyboard.JustDown(k.E)) this.tryTithe(time);

    // lamp + darkness animate EVERY frame (hitstop freezes the world, not the light)
    this.lampSys.update(this.player, dt);

    // hit-dash armed halo: visible gold pulse while the earned dash charges,
    // so the 1s window is never invisible. Rides above the darkness layer.
    const pd = this.player.pendingDashT;
    if (pd > 0 && !this.over && !this.transitioning) {
      if (!this.dashRing) {
        this.dashRing = this.add.image(0, 0, 'glow')
          .setBlendMode(Phaser.BlendModes.ADD).setDepth(1002).setTint(0xffd27a);
      }
      const k = pd / TUNE.hitDashDelay;               // 1 -> 0, window closing
      const pulse = 0.5 + 0.5 * Math.sin(time / 55);
      this.dashRing.setVisible(true)
        .setPosition(this.player.x, this.player.y)
        .setScale(0.26 + 0.12 * pulse)
        .setAlpha(0.16 + 0.34 * (1 - k) + 0.14 * pulse);
    } else if (this.dashRing) {
      this.dashRing.setVisible(false);
    }

    // hitstop: world freezes, but the lamp keeps flickering above
    if (time < this.freezeUntil) return;

    this.player.update(time, dt, input);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.tickKB(dt)) continue;            // knockback window owns the enemy
      e.updateAI(time, dt, this.player);
    }

    // projectiles: player hit (distance), then lifetime + bounds cleanup
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      if (!p.active) { this.projs.splice(i, 1); continue; }
      if (Phaser.Math.Distance.Between(p.x, p.y, this.player.x, this.player.y) < 16) {
        this.damagePlayer(p.dmg || 10, time);
        this.burst(p.x, p.y, 6);
        p.destroy();
        this.projs.splice(i, 1);
        continue;
      }
      if (time > p.dieAt || p.x < -24 || p.x > VIEW.w + 24 || p.y < -24 || p.y > VIEW.h + 24) {
        p.destroy();
        this.projs.splice(i, 1);
      }
    }

    // oil pickups (walk-over)
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const o = this.oils[i];
      o.setDepth(o.y);
      o.setScale(2 + 0.1 * Math.sin(time / 240 + i * 2.1));
      if (Phaser.Math.Distance.Between(o.x, o.y, this.player.x, this.player.y) < 22) {
        this.player.lamp = Math.min(TUNE.lampMax, this.player.lamp + TUNE.oilHeal);
        this.lampSys.setLamp(this.player.lamp);
        this.burst(o.x, o.y, 8);
        o.destroy();
        this.oils.splice(i, 1);
      }
    }

    // door: opens on clear; walk into it to descend
    let alive = 0;
    for (const e of this.enemies) if (e.alive) alive++;
    if (!this.cleared && alive === 0) this.openDoor();
    if (this.cleared && !this.transitioning) {
      this.doorGlow.setAlpha(0.55 + 0.2 * Math.sin(time / 200));
      if (Phaser.Math.Distance.Between(this.doorExit.x, this.doorExit.y, this.player.x, this.player.y) < 46) {
        this.nextRoom();
      }
    }
    // ember zeal expiry + altar prompt
    if (this.player.dmgMult > 1 && time > this.player.zelUntil) {
      this.player.dmgMult = 1;
      this.burst(this.player.x, this.player.y, 6);
    }
    if (this.altarText) {
      const near = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.altar.x, this.altar.y) < 90;
      const want = (!this.titheDone && near)
        ? (this.touch.enabled ? 'tap the altar · offer 25% of lamp' : 'press E · offer 25% of lamp')
        : '';
      if (this.altarText.text !== want) this.altarText.setText(want);
      if (this.altarGlow) this.altarGlow.setAlpha(this.titheDone ? 0.08 : 0.4 + 0.15 * Math.sin(time / 260));
    }
    this.stateText.setText(this.cleared ? 'the door is open →' : 'foes remaining: ' + alive);
  }
}