import Phaser from 'phaser';
import { VIEW, TUNE } from '../core/constants.js';
import { buildTextures } from '../art/textures.js';
import { ISO, isoProject, isoScreenAngle, isoDepth, blockTexture, buildIsoAssets } from '../core/iso.js';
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
// ISO (branch iso-3d): simulation stays top-down in world coordinates; ONLY
// rendering projects world → screen (see core/iso.js). Logic sprites are
// invisible; `view` images mirror them every frame.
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
    // iso floor: the arena diamond (930×465) anchored at its bbox corner
    buildIsoAssets(this);
    const fAnchor = isoProject(0, VIEW.h);
    const tAnchor = isoProject(0, 0);
    this.add.image(fAnchor.x, tAnchor.y, 'isoFloor').setOrigin(0).setDepth(0);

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

    // particles (same feel kit as the chamber; above entities ≤900, under darkness 1000)
    this.sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 60, max: 240 }, angle: { min: 0, max: 360 },
      scale: { start: 1.3, end: 0 }, alpha: { start: 1, end: 0 },
      lifespan: { min: 180, max: 420 }, blendMode: 'ADD', emitting: false,
    }).setDepth(990);
    this.dustFx = this.add.particles(0, 0, 'dust', {
      speed: { min: 10, max: 70 }, angle: { min: 0, max: 360 },
      scale: { start: 1, end: 0 }, alpha: { start: 0.7, end: 0 },
      lifespan: { min: 250, max: 520 }, emitting: false,
    }).setDepth(985);

    // lamp system: braziers projected to screen space; radius compensated
    const braz = [[128, 112], [832, 112], [128, 432], [832, 432]]
      .map(([x, y]) => {
        const p = isoProject(x, y);
        return { x: p.x, y: p.y, r: TUNE.brazierRadius * ISO.S * ISO.LIGHT_K };
      });
    this.lampSys = new LampSystem(this, braz);
    this.lampSys.setLamp(this.player.lamp);
    // screen-space proxy source for LampSystem (it reads .x/.y/.lamp only)
    this.lampSrc = { x: VIEW.w / 2, y: VIEW.h / 2, lamp: this.player.lamp };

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
    for (const p of this.projs || []) this.killProj(p);
    for (const o of this.oils || []) o.view.destroy();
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

    // perimeter walls + seeded pillar layout. Physics stays top-down and
    // INVISIBLE; each block gets an extruded iso view (depth-sorted).
    const T = 32;
    this.decor = [];
    const PAL = { top: 0x4a4a55, east: 0x2a2a32, south: 0x1a1a22 };
    const H = 24;   // extrusion height (screen px)
    const isoBlock = (cx, cy, w, h, depth) => {
      const img = this.walls.create(cx, cy, 'wall');
      img.setDisplaySize(w, h);
      img.body.updateFromGameObject();
      img.setVisible(false);
      const bt = blockTexture(this, 'blk_' + w + 'x' + h, w, h, H, PAL.top, PAL.east, PAL.south);
      const anchor = isoProject(cx - w / 2, cy - h / 2);
      this.decor.push(this.add.image(anchor.x, anchor.y, bt.key)
        .setOrigin(bt.originX, bt.originY).setDepth(depth));
    };
    isoBlock(VIEW.w / 2, T / 2, VIEW.w, T, 10);                    // north — behind everything
    isoBlock(T / 2, VIEW.h / 2, T, VIEW.h - 2 * T, 10);            // west  — behind everything
    isoBlock(VIEW.w - T / 2, VIEW.h / 2, T, VIEW.h - 2 * T, 950);  // east  — in front (camera side)
    isoBlock(VIEW.w / 2, VIEW.h - T / 2, VIEW.w, T, 950);          // south — in front (camera side)
    for (const [px, py, pw, ph] of room.layout) isoBlock(px, py, pw, ph, isoDepth(px, py));

    // decor: corner braziers (visual; their light lives in LampSystem)
    for (const [bx, by] of [[128, 112], [832, 112], [128, 432], [832, 432]]) {
      const p = isoProject(bx, by);
      this.decor.push(this.add.image(p.x, p.y, 'brazier').setScale(1.5 * ISO.VIEW_K).setDepth(isoDepth(bx, by)));
    }

    // doors: left entry arch (visual) + right exit (opens on clear)
    const eIn = isoProject(26, 270);
    this.decor.push(this.add.image(eIn.x, eIn.y, 'door').setScale(ISO.VIEW_K)
      .setDepth(isoDepth(26, 270)).setFlipX(true));
    const eOut = isoProject(VIEW.w - 26, 270);
    this.doorExit = this.add.image(eOut.x, eOut.y, 'door').setScale(ISO.VIEW_K).setDepth(960);
    this.doorBeacon = this.add.image(eOut.x, eOut.y, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(1002).setScale(0.55).setAlpha(0.28);
    this.doorGlow = this.add.image(eOut.x, eOut.y, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(1002).setScale(1.5).setAlpha(0);
    this.decor.push(this.doorExit, this.doorBeacon, this.doorGlow);
    this.doorW = { x: VIEW.w - 26, y: 270 };   // world anchor for distance checks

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

    // lamp oil pickups (wrapper: world coords + iso view)
    this.oils = room.oil.map(([ox, oy]) => {
      const p = isoProject(ox, oy);
      return { wx: ox, wy: oy, view: this.add.image(p.x, p.y, 'oil').setScale(2 * ISO.VIEW_K).setDepth(isoDepth(ox, oy)) };
    });

    // Ember Tithe altar (M2b §4.1): enemy-free room; offer lamp % for a reward
    this.titheDone = false;
    if (room.type === 'tithe' && room.altar) {
      const [ax, ay] = room.altar;
      const p = isoProject(ax, ay);
      this.altarW = { x: ax, y: ay };
      this.altar = this.add.image(p.x, p.y, 'altar').setScale(2 * ISO.VIEW_K).setDepth(isoDepth(ax, ay));
      this.altarGlow = this.add.image(p.x, p.y - 16, 'glow')
        .setBlendMode(Phaser.BlendModes.ADD).setScale(0.5).setAlpha(0.5).setDepth(1001);
      this.altarText = this.add.text(p.x, p.y - 60, '', {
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
      const hp = isoProject(hx, hy);
      this.sparks.explode(heavy ? 16 : 9, hp.x, hp.y);
      hits++;
    }
    if (hits > 0) {
      this.freezeUntil = this.time.now + stopMs;   // hitstop
      if (heavy) this.cameras.main.shake(110, 0.005);
    }
    return hits;
  }

  spawnSlash(player, heavy) {
    const p = isoProject(player.x, player.y);
    const s = this.add.image(p.x, p.y, 'slash')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(995)
      .setRotation(isoScreenAngle(player.facing))
      .setScale((heavy ? 0.62 : 0.42) * ISO.VIEW_K).setAlpha(0.95);
    if (heavy) s.setTint(0xffd27a);
    this.tweens.add({
      targets: s, scale: s.scale * 1.3, alpha: 0,
      duration: heavy ? 200 : 150, onComplete: () => s.destroy(),
    });
  }

  spawnProj(x, y, angle, speed, dmg) {
    const p = this.projGroup.create(x, y, 'proj');
    p.setVisible(false);                       // logic only — view renders
    p.body.setAllowGravity(false);
    p.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    p.dieAt = this.time.now + TUNE.acolyte.projLife * 1000;
    p.dmg = dmg;
    const pv = isoProject(x, y);
    p.view = this.add.image(pv.x, pv.y, 'proj')
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(1002).setScale(1.7 * ISO.VIEW_K);
    this.projs.push(p);
    return p;
  }

  killProj(p) {
    if (p.view) { p.view.destroy(); p.view = null; }
    p.destroy();
  }

  onEnemyKilled(enemy) {
    // oil drop — generosity over stinginess (§9.3)
    if (this.rng() < TUNE.oilDropChance) {
      const p = isoProject(enemy.x, enemy.y);
      this.oils.push({
        wx: enemy.x, wy: enemy.y,
        view: this.add.image(p.x, p.y, 'oil').setScale(2 * ISO.VIEW_K).setDepth(isoDepth(enemy.x, enemy.y)),
      });
    }
  }

  burst(x, y, n) { const p = isoProject(x, y); this.sparks.explode(n, p.x, p.y); }
  dustPuff(x, y, n) { const p = isoProject(x, y); this.dustFx.explode(n, p.x, p.y); }

  ghost(player) {
    const p = isoProject(player.x, player.y);
    const g = this.add.image(p.x, p.y, player.view.texture.key)
      .setScale(player.view.scaleX).setDepth(player.view.depth - 1)
      .setAlpha(0.4).setTint(0x2a1a3a);
    this.tweens.add({ targets: g, alpha: 0, duration: 280, onComplete: () => g.destroy() });
  }

  // Ember Tithe (DESIGN.md §4.1): offer 25% of the lamp at the altar.
  // Reward roll: heal (1.5× returned) or ember zeal (+30% damage, 18s).
  tryTithe(time) {
    if (!this.altar || this.titheDone || this.over || this.transitioning) return;
    const p = this.player;
    if (Phaser.Math.Distance.Between(p.x, p.y, this.altarW.x, this.altarW.y) > 90) return;
    const pay = Math.ceil(p.lamp * TUNE.tithe.offerPct);
    if (p.lamp - pay < 10) {
      const wp = isoProject(p.x, p.y);
      const warn = this.add.text(wp.x, wp.y - 30, 'too little ember to offer', {
        fontFamily: 'monospace', fontSize: '10px', color: '#d94f2b',
      }).setOrigin(0.5).setDepth(2001);
      this.tweens.add({ targets: warn, alpha: 0, duration: 1200, onComplete: () => warn.destroy() });
      return;
    }
    p.lamp -= pay;
    this.lampSys.setLamp(p.lamp);
    this.titheDone = true;
    this.altar.setAlpha(0.45);
    this.burst(this.altarW.x, this.altarW.y - 16, 16);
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
    this.burst(this.doorW.x, this.doorW.y, 12);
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
    // ISO: movement intent is SCREEN-space → rotate 45° into world intent
    const smx = input.moveX, smy = input.moveY;
    this.inputMoveX = (smx + smy) * 0.7071;
    this.inputMoveY = (smy - smx) * 0.7071;

    // lamp source = projected player position (screen space)
    const pv = isoProject(this.player.x, this.player.y);
    this.lampSrc.x = pv.x; this.lampSrc.y = pv.y; this.lampSrc.lamp = this.player.lamp;

    if (Phaser.Input.Keyboard.JustDown(k.ESC)) { this.scene.start('Title'); return; }
    if (Phaser.Input.Keyboard.JustDown(k.E)) this.tryTithe(time);

    // hitstop: world freezes, lamp flicker continues
    if (time < this.freezeUntil) {
      this.lampSys.update(this.lampSrc, dt);
      return;
    }

    this.player.update(time, dt, input);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.tickKB(dt)) { e.syncIsoView(); continue; }   // knockback window owns the enemy
      e.updateAI(time, dt, this.player);
      e.syncIsoView();
    }
    this.lampSys.update(this.lampSrc, dt);

    // projectiles: player hit (distance), then lifetime + bounds cleanup
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      if (!p.active) { this.killProj(p); this.projs.splice(i, 1); continue; }
      const pp = isoProject(p.x, p.y);
      p.view.setPosition(pp.x, pp.y);
      if (Phaser.Math.Distance.Between(p.x, p.y, this.player.x, this.player.y) < 16) {
        this.damagePlayer(p.dmg || 10, time);
        this.burst(p.x, p.y, 6);
        this.killProj(p);
        this.projs.splice(i, 1);
        continue;
      }
      if (time > p.dieAt || p.x < -24 || p.x > VIEW.w + 24 || p.y < -24 || p.y > VIEW.h + 24) {
        this.killProj(p);
        this.projs.splice(i, 1);
      }
    }

    // oil pickups (walk-over)
    for (let i = this.oils.length - 1; i >= 0; i--) {
      const o = this.oils[i];
      o.view.setDepth(isoDepth(o.wx, o.wy));
      o.view.setScale(2 * ISO.VIEW_K * (1 + 0.05 * Math.sin(time / 240 + i * 2.1)));
      if (Phaser.Math.Distance.Between(o.wx, o.wy, this.player.x, this.player.y) < 22) {
        this.player.lamp = Math.min(TUNE.lampMax, this.player.lamp + TUNE.oilHeal);
        this.lampSys.setLamp(this.player.lamp);
        this.burst(o.wx, o.wy, 8);
        o.view.destroy();
        this.oils.splice(i, 1);
      }
    }

    // door: opens on clear; walk into it to descend
    let alive = 0;
    for (const e of this.enemies) if (e.alive) alive++;
    if (!this.cleared && alive === 0) this.openDoor();
    if (this.cleared && !this.transitioning) {
      this.doorGlow.setAlpha(0.55 + 0.2 * Math.sin(time / 200));
      if (Phaser.Math.Distance.Between(this.doorW.x, this.doorW.y, this.player.x, this.player.y) < 46) {
        this.nextRoom();
      }
    }
    // ember zeal expiry + altar prompt
    if (this.player.dmgMult > 1 && time > this.player.zelUntil) {
      this.player.dmgMult = 1;
      this.burst(this.player.x, this.player.y, 6);
    }
    if (this.altarText) {
      const near = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.altarW.x, this.altarW.y) < 90;
      const want = (!this.titheDone && near)
        ? (this.touch.enabled ? 'tap the altar · offer 25% of lamp' : 'press E · offer 25% of lamp')
        : '';
      if (this.altarText.text !== want) this.altarText.setText(want);
      if (this.altarGlow) this.altarGlow.setAlpha(this.titheDone ? 0.08 : 0.4 + 0.15 * Math.sin(time / 260));
    }
    this.stateText.setText(this.cleared ? 'the door is open →' : 'foes remaining: ' + alive);
  }
}
