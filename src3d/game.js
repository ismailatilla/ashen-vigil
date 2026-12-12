// ASHEN VIGIL — true-3D build (branch true-3d, "yöntem 2").
// Real 3D: Three.js orthographic isometric camera, extruded box geometry,
// REAL dynamic lighting — the Ember Lamp is a point light whose radius is
// literally the lamp health (the core fantasy, realized), braziers are fire
// lights, depth occlusion comes from the z-buffer (no sort hacks).
// The simulation keeps the Phaser version's exact world coords + logic.
import * as THREE from 'three';
import { VIEW, TUNE } from '../src/core/constants.js';
import { generateRun, makeRng } from '../src/systems/rooms.js';
import { buildArt } from './art.js';
import { Vigil, Husk, Acolyte, Tender, Warden, S, wx3, wz3 } from './entities.js';

export const VERSION = '0.4.1-true3d';
const WALL_H = 0.75;          // wall extrusion height (3D units)
const TEX_S = S;              // alias

export class Game {
  constructor(container) {
    this.container = container;
    this.W = VIEW.w; this.H = VIEW.h;
    this.time = 0;
    this.state = 'title';
    this.over = false;
    this.cleared = false;
    this.transitioning = false;
    this.freezeUntil = 0;
    this.shakeUntil = 0; this.shakeAmp = 0;

    // --- renderer / scene / iso camera
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.W, this.H);
    this.renderer.setClearColor(0x060309);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = this.W / this.H;
    const vs = 10.8;
    this.camera = new THREE.OrthographicCamera(-vs * aspect, vs * aspect, vs, -vs, 0.1, 200);
    this.camBase = new THREE.Vector3(30, 30, 30);
    this.camera.position.copy(this.camBase);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.camQ = this.camera.quaternion.clone();
    this.camRight = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    this.camUp = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    this.fwd = new THREE.Vector3();
    this.camera.getWorldDirection(this.fwd);
    this.fwd.y = 0; this.fwd.normalize();

    // --- lights: readable-but-moody fill + lamp (player) + braziers (per room)
    // (0.4.1: "çok karanlık" geçişi — hemisferik gökyüzü dolgusu zemin/duvar
    //  okunurluğunu ambient ile birlikte taşıyor; lamba hâlâ oyunun kalbi)
    this.scene.add(new THREE.AmbientLight(0x555070, 1.2));
    this.scene.add(new THREE.HemisphereLight(0x9a94c0, 0x403a58, 1.4));
    this.lampLight = new THREE.PointLight(0xffa050, 6.5, 9, 1.15);
    this.scene.add(this.lampLight);

    // --- art + shared textures
    this.art = buildArt();
    this.texCache = new Map();
    this.floorTex = this.tex(this.art.floorTile);
    this.floorTex.wrapS = this.floorTex.wrapT = THREE.RepeatWrapping;
    this.floorTex.repeat.set(VIEW.w / 32, VIEW.h / 32);

    // floor (persists across rooms)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(VIEW.w * TEX_S, VIEW.h * TEX_S),
      new THREE.MeshLambertMaterial({ map: this.floorTex }));
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // --- particles (ember sparks + ash dust)
    this.sparks = new ParticlePool(this.scene, this.tex(this.art.spark), 0.13, 0xffb060, true);
    this.dustFx = new ParticlePool(this.scene, this.tex(this.art.dust), 0.1, 0x6a6a78, false);

    // --- run state
    this.seed = (Date.now() % 2147483647) | 0;
    this.rooms = generateRun(this.seed, TUNE.runRooms);
    this.roomIdx = 0;
    this.rng = makeRng((this.seed ^ 0x9e3779b9) >>> 0);
    this.enemies = [];
    this.projs = [];
    this.oils = [];
    this.colliders = [];
    this.roomGroup = new THREE.Group();
    this.scene.add(this.roomGroup);

    // --- player
    this.player = new Vigil(this, 90, 300);
    this.worldMoveX = 0; this.worldMoveY = 0;

    this.buildHUD();
    this.buildInput();
    this.buildRoom(0);
    this.showTitle();

    this.lastT = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    window.__av = Object.assign(window.__av || {}, {
      version: VERSION, scene: 'true3d', game: this, player: this.player,
    });
  }

  // ---------- textures / glows ----------
  tex(canvas) {
    if (this.texCache.has(canvas)) return this.texCache.get(canvas);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    this.texCache.set(canvas, t);
    return t;
  }

  makeGlow(canvas, scale, alpha) {
    const size = scale * 3.6;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: this.tex(canvas), blending: THREE.AdditiveBlending,
        depthWrite: false, transparent: true, opacity: alpha,
      }));
    m.quaternion.copy(this.camQ);
    return m;
  }

  // ---------- HUD (DOM) ----------
  buildHUD() {
    const st = document.createElement('style');
    st.textContent = `
      #av3-wrap{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#000}
      #av3-stage{position:relative;aspect-ratio:16/9;max-width:100vw;max-height:100vh;width:100%}
      #av3-stage canvas{display:block;width:100%;height:100%}
      #av3-hud{position:absolute;inset:0;pointer-events:none;font-family:monospace;color:#e8e0d0}
      .av3-top{position:absolute;top:2.2%;left:0;right:0;text-align:center}
      #av3-title-line{font-size:clamp(8px,1.4vmin,13px);color:#6a6a72;letter-spacing:2px}
      #av3-room{font-size:clamp(8px,1.3vmin,12px);color:#ffd27a;margin-top:2px}
      #av3-emberwrap{position:absolute;left:2%;bottom:4%;width:22%;height:2.6%;background:#14141e;border:1px solid #2a2a36}
      #av3-ember{height:100%;width:100%;background:linear-gradient(90deg,#b3521c,#ff7a29,#ffd27a);transition:width .15s}
      #av3-emberlabel{position:absolute;left:calc(2% + 22.5%);bottom:3.6%;font-size:clamp(7px,1.2vmin,11px);color:#8a8a94}
      #av3-state{position:absolute;bottom:1.6%;left:0;right:0;text-align:center;font-size:clamp(7px,1.2vmin,11px);color:#5a5a64}
      #av3-prompt{position:absolute;top:56%;left:0;right:0;text-align:center;font-size:clamp(8px,1.4vmin,13px);color:#ffd27a;text-shadow:0 0 6px #000}
      .av3-float{position:absolute;font-size:clamp(8px,1.3vmin,12px);text-shadow:0 0 6px #000;transform:translate(-50%,-50%);transition:all 1.6s ease-out;white-space:nowrap}
      #av3-fade{position:absolute;inset:0;background:#060309;opacity:0;pointer-events:none;transition:opacity .24s}
      .av3-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(6,3,9,.62);text-align:center}
      .av3-overlay h1{font-size:clamp(18px,4.5vmin,42px);margin:0 0 8px;letter-spacing:3px}
      .av3-overlay p{font-size:clamp(9px,1.6vmin,14px);color:#8a8a94;margin:4px 0}
      .av3-overlay .press{color:#ffd27a;margin-top:18px;animation:av3p 1.4s infinite}
      @keyframes av3p{50%{opacity:.35}}
      .hidden{display:none!important}
      #av3-touch{position:absolute;inset:0;pointer-events:none;display:none}
      body.av3touch #av3-touch{display:block}
      #av3-joyzone{position:absolute;left:0;bottom:0;width:45%;height:60%;pointer-events:auto}
      #av3-joy{position:absolute;width:19vmin;height:19vmin;border-radius:50%;border:2px solid #3a3a4666;background:#14141e55;display:none}
      #av3-joyknob{position:absolute;left:50%;top:50%;width:8vmin;height:8vmin;margin:-4vmin;border-radius:50%;background:#ffd27a55}
      #av3-btns{position:absolute;right:2%;bottom:4%;display:flex;gap:2.4vmin;pointer-events:auto}
      .av3-btn{width:11vmin;height:11vmin;border-radius:50%;border:2px solid #3a3a46;background:#14141eaa;color:#ffd27a;display:flex;align-items:center;justify-content:center;font-size:4.5vmin;user-select:none;-webkit-user-select:none}
      .av3-btn:active{background:#ffd27a33}
    `;
    document.head.appendChild(st);

    const wrap = document.createElement('div');
    wrap.id = 'av3-wrap';
    wrap.innerHTML = `
      <div id="av3-stage">
        <div id="av3-hud">
          <div class="av3-top"><div id="av3-title-line">ASHEN VIGIL · THE ASHEN NAVE · TRUE 3D</div><div id="av3-room"></div></div>
          <div id="av3-emberwrap"><div id="av3-ember"></div></div>
          <div id="av3-emberlabel">EMBER 100</div>
          <div id="av3-state"></div>
          <div id="av3-prompt"></div>
          <div id="av3-floats"></div>
          <div id="av3-touch">
            <div id="av3-joyzone"><div id="av3-joy"><div id="av3-joyknob"></div></div></div>
            <div id="av3-btns">
              <div class="av3-btn" data-k="dodge">»</div>
              <div class="av3-btn" data-k="heavy">✦</div>
              <div class="av3-btn" data-k="light">⚔</div>
            </div>
          </div>
          <div id="av3-fade"></div>
          <div id="av3-title" class="av3-overlay">
            <h1 style="color:#e8e0d0">ASHEN VIGIL</h1>
            <p style="color:#ff7a29">the sun died in an eclipse · you carry the last ember</p>
            <p>real-3D branch · isometric orthographic · lamp = light = health</p>
            <p class="press">press any key · or tap</p>
          </div>
          <div id="av3-death" class="av3-overlay hidden">
            <h1 style="color:#e8e0d0">THE EMBER FADES</h1>
            <p id="av3-deathsub"></p>
            <p class="press">press any key</p>
          </div>
          <div id="av3-clear" class="av3-overlay hidden">
            <h1 style="color:#ffd27a">THE ASHEN NAVE IS CLEANSED</h1>
            <p>the stairway down waits… (M3: The Hushed Saint)</p>
            <p class="press">press any key</p>
          </div>
        </div>
      </div>`;
    this.container.appendChild(wrap);
    // move the canvas into the stage (renderer appended to container first)
    const stage = wrap.querySelector('#av3-stage');
    stage.insertBefore(this.renderer.domElement, stage.firstChild);

    this.$ = {
      room: wrap.querySelector('#av3-room'),
      ember: wrap.querySelector('#av3-ember'),
      emberLabel: wrap.querySelector('#av3-emberlabel'),
      state: wrap.querySelector('#av3-state'),
      prompt: wrap.querySelector('#av3-prompt'),
      floats: wrap.querySelector('#av3-floats'),
      fade: wrap.querySelector('#av3-fade'),
      title: wrap.querySelector('#av3-title'),
      death: wrap.querySelector('#av3-death'),
      deathSub: wrap.querySelector('#av3-deathsub'),
      clear: wrap.querySelector('#av3-clear'),
      joy: wrap.querySelector('#av3-joy'),
      joyKnob: wrap.querySelector('#av3-joyknob'),
      joyZone: wrap.querySelector('#av3-joyzone'),
    };
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) document.body.classList.add('av3touch');
  }

  // ---------- input ----------
  buildInput() {
    this.keys = {};
    this.edges = { light: false, heavy: false, dodge: false, e: false, esc: false };
    this.touchState = { moveX: 0, moveY: 0, light: false, heavy: false, dodge: false };
    const KEYMAP = {
      KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
      KeyJ: 'light', KeyK: 'heavy', Space: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge',
      KeyE: 'e', Escape: 'esc',
    };
    window.addEventListener('keydown', (ev) => {
      const a = KEYMAP[ev.code];
      if (!a) return;
      ev.preventDefault();
      if (this.state !== 'run') { this.anyKey(); return; }
      if (!ev.repeat) {
        if (a === 'light') this.edges.light = true;
        if (a === 'heavy') this.edges.heavy = true;
        if (a === 'dodge') this.edges.dodge = true;
        if (a === 'e') this.edges.e = true;
        if (a === 'esc') this.edges.esc = true;
      }
      this.keys[a] = true;
    });
    window.addEventListener('keyup', (ev) => {
      const a = KEYMAP[ev.code];
      if (a) this.keys[a] = false;
    });

    // mouse (desktop): left = light, right = heavy
    const cv = this.renderer.domElement;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      if (this.state !== 'run') { this.anyKey(); return; }
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.edges.light = true;
        if (e.button === 2) this.edges.heavy = true;
      }
    });

    // touch: left zone = floating joystick, buttons = actions
    let joyId = null, joyAnchor = null;
    const stage = this.container.querySelector('#av3-stage');
    this.$.joyZone.addEventListener('pointerdown', (e) => {
      if (this.state !== 'run') return;
      joyId = e.pointerId;
      joyAnchor = { x: e.clientX, y: e.clientY };
      const r = stage.getBoundingClientRect();
      this.$.joy.style.display = 'block';
      this.$.joy.style.left = (e.clientX - r.left - this.$.joy.offsetWidth / 2) + 'px';
      this.$.joy.style.top = (e.clientY - r.top - this.$.joy.offsetHeight / 2) + 'px';
      e.preventDefault();
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyId || !joyAnchor) return;
      const dx = e.clientX - joyAnchor.x, dy = e.clientY - joyAnchor.y;
      const l = Math.hypot(dx, dy);
      const cl = Math.min(l, 48) / (l || 1);
      this.touchState.moveX = (dx * cl) / 48;
      this.touchState.moveY = (dy * cl) / 48;
      this.$.joyKnob.style.transform = `translate(${dx * cl}px, ${dy * cl}px)`;
    });
    const joyEnd = (e) => {
      if (e.pointerId !== joyId) return;
      joyId = null; joyAnchor = null;
      this.touchState.moveX = 0; this.touchState.moveY = 0;
      this.$.joy.style.display = 'none';
      this.$.joyKnob.style.transform = '';
    };
    window.addEventListener('pointerup', joyEnd);
    window.addEventListener('pointercancel', joyEnd);
    document.querySelectorAll('.av3-btn').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.state !== 'run') { this.anyKey(); return; }
        const k = b.dataset.k;
        if (k === 'light') this.touchState.light = true;
        if (k === 'heavy') this.touchState.heavy = true;
        if (k === 'dodge') this.touchState.dodge = true;
      });
    });
  }

  anyKey() {
    if (this.state === 'title') this.startRun();
    else if (this.state === 'dead' || this.state === 'clear') {
      this.seed = (Date.now() % 2147483647) | 0;
      this.rooms = generateRun(this.seed, TUNE.runRooms);
      this.startRun();
    }
  }

  showTitle() {
    this.state = 'title';
    this.$.title.classList.remove('hidden');
    this.$.death.classList.add('hidden');
    this.$.clear.classList.add('hidden');
  }

  startRun() {
    this.$.title.classList.add('hidden');
    this.$.death.classList.add('hidden');
    this.$.clear.classList.add('hidden');
    this.state = 'run';
    this.over = false;
    this.rooms = generateRun(this.seed, TUNE.runRooms);
    this.rng = makeRng((this.seed ^ 0x9e3779b9) >>> 0);
    this.player.lamp = TUNE.lampMax;
    this.player.dmgMult = 1;
    this.player.zelUntil = 0;
    this.buildRoom(0);
    window.__av.room = 0;
  }

  // ---------- room construction ----------
  disposeRoom() {
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    for (const p of this.projs) this.killProj(p);
    this.projs = [];
    this.oils = [];
    this.roomGroup.traverse((o) => {
      if (o.isMesh || o.isPoints) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      }
    });
    this.scene.remove(this.roomGroup);
    this.roomGroup = new THREE.Group();
    this.scene.add(this.roomGroup);
    this.colliders = [];
    this.brazLights = [];
  }

  buildRoom(i) {
    this.disposeRoom();
    const room = this.rooms[i];
    this.roomIdx = i;
    this.cleared = false;
    this.transitioning = false;
    window.__av.room = i;
    const g = this.roomGroup;
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x32323e });
    const pillarMat = new THREE.MeshLambertMaterial({ color: 0x3e3e4c });

    const addBox = (cx, cy, w, h, mat, height = WALL_H) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * TEX_S, height, h * TEX_S), mat);
      m.position.set(wx3(cx), height / 2, wz3(cy));
      g.add(m);
      this.colliders.push({ x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2 });
      return m;
    };

    // perimeter (T=32)
    const T = 32;
    addBox(VIEW.w / 2, T / 2, VIEW.w, T, wallMat);
    addBox(VIEW.w / 2, VIEW.h - T / 2, VIEW.w, T, wallMat);
    addBox(T / 2, VIEW.h / 2, T, VIEW.h - 2 * T, wallMat);
    addBox(VIEW.w - T / 2, VIEW.h / 2, T, VIEW.h - 2 * T, wallMat);
    // pillars
    for (const [px, py, pw, ph] of room.layout) addBox(px, py, pw, ph, pillarMat, WALL_H + 0.25);

    // braziers: billboard flame + glow + real fire light
    this.brazLights = [];
    for (const [bx, by] of [[128, 112], [832, 112], [128, 432], [832, 432]]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.3), new THREE.MeshLambertMaterial({ color: 0x20202e }));
      stand.position.set(wx3(bx), 0.21, wz3(by));
      g.add(stand);
      const flame = new THREE.Mesh(
        new THREE.PlaneGeometry(0.5, 0.5),
        new THREE.MeshBasicMaterial({ map: this.tex(this.art.brazier), transparent: true, alphaTest: 0.3 }));
      flame.quaternion.copy(this.camQ);
      flame.position.set(wx3(bx), 0.55, wz3(by));
      g.add(flame);
      const glow = this.makeGlow(this.art.glow, 0.55, 0.5);
      glow.position.set(wx3(bx), 0.55, wz3(by));
      g.add(glow);
      const light = new THREE.PointLight(0xff7a29, 13, TUNE.brazierRadius * TEX_S * 1.45, 1.4);
      light.position.set(wx3(bx), 0.8, wz3(by));
      g.add(light);
      this.brazLights.push(light);
    }

    // doors: entry (west) + exit (east); exit glows when open
    const doorMat = new THREE.MeshBasicMaterial({ map: this.tex(this.art.door), transparent: true });
    const mkDoor = (wx, wy, rotY) => {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(32 * TEX_S, 56 * TEX_S), doorMat);
      d.rotation.y = rotY;
      d.position.set(wx3(wx), 56 * TEX_S / 2 - 0.1, wz3(wy));
      g.add(d);
      return d;
    };
    mkDoor(26, 270, Math.PI / 2);
    this.doorExit = mkDoor(VIEW.w - 26, 270, -Math.PI / 2);
    this.doorBeacon = this.makeGlow(this.art.glow, 0.5, 0.28);
    this.doorBeacon.position.set(wx3(VIEW.w - 26), 0.9, wz3(270));
    g.add(this.doorBeacon);
    this.doorGlow = this.makeGlow(this.art.glow, 0.9, 0);
    this.doorGlow.position.set(wx3(VIEW.w - 26), 0.9, wz3(270));
    g.add(this.doorGlow);
    this.doorW = { x: VIEW.w - 26, y: 270 };

    // enemies
    for (const e of room.enemies) {
      const inst = e.type === 'husk' ? new Husk(this, e.x, e.y)
        : e.type === 'acolyte' ? new Acolyte(this, e.x, e.y)
        : e.type === 'tender' ? new Tender(this, e.x, e.y)
        : new Warden(this, e.x, e.y);
      this.enemies.push(inst);
    }

    // lamp oil pickups
    this.oils = room.oil.map(([ox, oy]) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(8 * 2 * TEX_S, 10 * 2 * TEX_S),
        new THREE.MeshBasicMaterial({ map: this.tex(this.art.oil), transparent: true, alphaTest: 0.3 }));
      m.quaternion.copy(this.camQ);
      m.position.set(wx3(ox), 0.22, wz3(oy));
      g.add(m);
      return { wx: ox, wy: oy, mesh: m };
    });

    // Ember Tithe altar
    this.titheDone = false;
    if (room.type === 'tithe' && room.altar) {
      const [ax, ay] = room.altar;
      this.altarW = { x: ax, y: ay };
      const am = new THREE.Mesh(
        new THREE.PlaneGeometry(20 * 2 * TEX_S, 24 * 2 * TEX_S),
        new THREE.MeshLambertMaterial({ map: this.tex(this.art.altar), transparent: true, alphaTest: 0.4 }));
      am.quaternion.copy(this.camQ);
      am.position.set(wx3(ax), 24 * TEX_S, wz3(ay));
      g.add(am);
      this.altar = am;
      this.altarGlow = this.makeGlow(this.art.glow, 0.5, 0.5);
      this.altarGlow.position.set(wx3(ax), 0.85, wz3(ay));
      g.add(this.altarGlow);
      this.altarLight = new THREE.PointLight(0xffd27a, 10, 4.2, 1.4);
      this.altarLight.position.set(wx3(ax), 1.0, wz3(ay));
      g.add(this.altarLight);
    } else {
      this.altar = null; this.altarGlow = null; this.altarLight = null;
    }

    // player enters from the left; the lamp carries across rooms
    this.player.x = 90; this.player.y = 300;
    this.player.vx = 0; this.player.vy = 0;
    this.player.setOpacity(1);
    this.player.sync(90, 300, this.player.facing);

    this.$.room.textContent = 'ROOM ' + (i + 1) + ' / ' + this.rooms.length + ' · seed ' + this.seed;
    this.fadeIn();
  }

  fadeIn() {
    this.$.fade.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => { this.$.fade.style.opacity = '0'; }));
  }

  // ---------- combat helpers ----------
  applyArcHit(range, coneDeg, dmg, kb, stopMs, heavy) {
    const p = this.player;
    let hits = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (!isFinite(dist) || dist > range + 14) continue;
      let ang = Math.atan2(dy, dx) - p.facing;
      while (ang > Math.PI) ang -= Math.PI * 2;
      while (ang < -Math.PI) ang += Math.PI * 2;
      if (Math.abs(ang) > THREE.MathUtils.degToRad(coneDeg / 2)) continue;
      const hx = p.x + Math.cos(p.facing) * Math.min(dist, range);
      const hy = p.y + Math.sin(p.facing) * Math.min(dist, range);
      const mult = p.dmgMult || 1;
      e.hit(dmg * mult, Math.cos(p.facing), Math.sin(p.facing), kb, heavy);
      this.burst(hx, hy, heavy ? 16 : 9);
      hits++;
    }
    if (hits > 0) {
      this.freezeUntil = this.time + stopMs;
      if (heavy) this.shake(110, 0.09);
    }
    return hits;
  }

  screenAngleOf(a) {
    const fx = Math.cos(a), fz = Math.sin(a);
    const sx = fx * this.camRight.x + fz * this.camRight.z;
    const sy = fx * this.camUp.x + fz * this.camUp.z;
    return Math.atan2(sy, sx);
  }

  spawnSlash(player, heavy) {
    const range = heavy ? TUNE.heavyRange : TUNE.lightRange[player.hitIdx];
    const size = range * 2 * TEX_S * 1.15;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: this.tex(this.art.slash), blending: THREE.AdditiveBlending,
        depthWrite: false, transparent: true, opacity: 0.95,
        color: heavy ? 0xffd27a : 0xffffff,
      }));
    m.quaternion.copy(this.camQ);
    m.rotateZ(this.screenAngleOf(player.facing));
    m.position.set(wx3(player.x + Math.cos(player.facing) * 10), 0.55, wz3(player.y + Math.sin(player.facing) * 10));
    this.scene.add(m);
    const t0 = this.time;
    const dur = heavy ? 200 : 150;
    const anim = () => {
      const k = (this.time - t0) / dur;
      if (k >= 1) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); return; }
      m.scale.setScalar(1 + 0.3 * k);
      m.material.opacity = 0.95 * (1 - k);
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  spawnProj(x, y, angle, speed, dmg) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(8 * 1.7 * TEX_S, 8 * 1.7 * TEX_S),
      new THREE.MeshBasicMaterial({ map: this.tex(this.art.proj), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    m.quaternion.copy(this.camQ);
    m.position.set(wx3(x), 0.5, wz3(y));
    this.roomGroup.add(m);
    const p = { mesh: m, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, dmg, dieAt: this.time + TUNE.acolyte.projLife * 1000 };
    this.projs.push(p);
    return p;
  }

  killProj(p) {
    if (p.mesh) { this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
  }

  onEnemyKilled(enemy) {
    if (this.rng() < TUNE.oilDropChance) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(8 * 2 * TEX_S, 10 * 2 * TEX_S),
        new THREE.MeshBasicMaterial({ map: this.tex(this.art.oil), transparent: true, alphaTest: 0.3 }));
      m.quaternion.copy(this.camQ);
      m.position.set(wx3(enemy.x), 0.22, wz3(enemy.y));
      this.roomGroup.add(m);
      this.oils.push({ wx: enemy.x, wy: enemy.y, mesh: m });
    }
  }

  burst(x, y, n) { this.sparks.burst(x, y, n); }
  dustPuff(x, y, n) { this.dustFx.burst(x, y, n); }

  ghost(player) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(24 * TEX_S, 32 * TEX_S),
      new THREE.MeshBasicMaterial({ map: this.tex(this.art.vigil0), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35, color: 0x6a4a9a }));
    m.quaternion.copy(this.camQ);
    m.position.set(wx3(player.x), 0.5, wz3(player.y));
    this.scene.add(m);
    const t0 = this.time;
    const anim = () => {
      const k = (this.time - t0) / 280;
      if (k >= 1) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); return; }
      m.material.opacity = 0.35 * (1 - k);
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  floatText(wx, wy, str, color) {
    const v = new THREE.Vector3(wx3(wx), 1.3, wz3(wy)).project(this.camera);
    const el = document.createElement('div');
    el.className = 'av3-float';
    el.textContent = str;
    el.style.color = color;
    el.style.left = ((v.x * 0.5 + 0.5) * 100) + '%';
    el.style.top = ((-v.y * 0.5 + 0.5) * 100) + '%';
    this.$.floats.appendChild(el);
    requestAnimationFrame(() => {
      el.style.top = (parseFloat(el.style.top) - 4) + '%';
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 1700);
  }

  // Ember Tithe: offer 25% of the lamp at the altar (heal or zeal).
  tryTithe(time) {
    if (!this.altar || this.titheDone || this.over || this.transitioning) return;
    const p = this.player;
    if (Math.hypot(p.x - this.altarW.x, p.y - this.altarW.y) > 90) return;
    const pay = Math.ceil(p.lamp * TUNE.tithe.offerPct);
    if (p.lamp - pay < 10) {
      this.floatText(p.x, p.y, 'too little ember to offer', '#d94f2b');
      return;
    }
    p.lamp -= pay;
    this.titheDone = true;
    this.altar.material.opacity = 0.45;
    if (this.altarLight) this.altarLight.intensity = 3;
    this.burst(this.altarW.x, this.altarW.y - 16, 16);
    if (this.rng() < 0.5) {
      const back = Math.round(pay * TUNE.tithe.healMul);
      p.lamp = Math.min(TUNE.lampMax, p.lamp + back);
      this.floatText(this.altarW.x, this.altarW.y, 'the ember returns (+' + back + ')', '#ffd27a');
    } else {
      p.dmgMult = TUNE.tithe.zealMult;
      p.zelUntil = time + TUNE.tithe.zealTime * 1000;
      this.floatText(this.altarW.x, this.altarW.y, 'ember zeal: +30% damage', '#ffd27a');
    }
  }

  damagePlayer(dmg, time) {
    if (this.over) return;
    if (time < this.player.iframesUntil) return;
    if (this.player.lamp / TUNE.lampMax < 0.4) dmg = Math.round(dmg * 1.25);   // dark double-edge
    this.player.lamp = Math.max(0, this.player.lamp - dmg);
    this.player.iframesUntil = time + TUNE.mercyIFrames;
    this.player.tintFlashUntil = time + 90;
    this.shake(90, 0.07);
    this.burst(this.player.x, this.player.y, 6);
    if (this.player.lamp <= 0) this.gameOver();
  }

  shake(ms, amp) {
    this.shakeUntil = Math.max(this.shakeUntil, this.time + ms);
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  openDoor() {
    this.cleared = true;
    this.doorExit.material.color.setHex(0xffd27a);
    this.burst(this.doorW.x, this.doorW.y, 12);
  }

  nextRoom() {
    if (this.transitioning || this.over) return;
    if (this.roomIdx + 1 >= this.rooms.length) { this.runComplete(); return; }
    this.transitioning = true;
    this.$.fade.style.opacity = '1';
    setTimeout(() => {
      this.buildRoom(this.roomIdx + 1);
      this.transitioning = false;
    }, 250);
  }

  gameOver() {
    if (this.over) return;
    this.over = true;
    this.state = 'dead';
    this.burst(this.player.x, this.player.y, 26);
    this.$.deathSub.textContent = 'fell in room ' + (this.roomIdx + 1) + ' · seed ' + this.seed;
    setTimeout(() => this.$.death.classList.remove('hidden'), 540);
  }

  runComplete() {
    if (this.over) return;
    this.over = true;
    this.state = 'clear';
    setTimeout(() => this.$.clear.classList.remove('hidden'), 420);
  }

  // ---------- main loop ----------
  loop(t) {
    requestAnimationFrame(this.loop);
    const dt = Math.min((t - this.lastT) / 1000, 0.05);
    this.lastT = t;
    this.time = t;

    if (this.state === 'run' && t >= this.freezeUntil) this.simulate(t, dt);
    this.visuals(t, dt);
    this.renderer.render(this.scene, this.camera);
    window.__av.player = this.player;
    window.__av.run = this;
  }

  simulate(time, dt) {
    // input merge (screen-space) → world-space rotation
    const k = this.keys, ts = this.touchState;
    const mx = ts.moveX || ((k.right ? 1 : 0) - (k.left ? 1 : 0));
    const my = ts.moveY || ((k.down ? 1 : 0) - (k.up ? 1 : 0));
    const dirX = this.camRight.x * mx + this.fwd.x * (-my);
    const dirZ = this.camRight.z * mx + this.fwd.z * (-my);
    const l = Math.hypot(dirX, dirZ);
    this.worldMoveX = l > 0.01 ? dirX / l : 0;
    this.worldMoveY = l > 0.01 ? dirZ / l : 0;

    const input = {
      moveX: mx, moveY: my,
      light: this.edges.light || ts.light,
      heavy: this.edges.heavy || ts.heavy,
      dodge: this.edges.dodge || ts.dodge,
    };
    this.edges.light = this.edges.heavy = this.edges.dodge = false;
    ts.light = ts.heavy = ts.dodge = false;

    if (this.edges.e || this.$.prompt.dataset.e) { /* handled below */ }
    if (this.edges.e) { this.tryTithe(time); this.edges.e = false; }
    if (this.edges.esc) { this.edges.esc = false; this.showTitle(); return; }

    this.player.update(time, dt, input);

    // enemies: AI + integrate + cheap separation
    for (const e of this.enemies) {
      if (!e.alive) continue;
      let kbOwned = false;
      if (e.kbT > 0) { e.kbT -= dt; kbOwned = true; }
      if (!kbOwned) e.updateAI(time, dt, this.player);
      e.integrate(dt, this.colliders);
      e.sync(e.x, e.y, e.facing);
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (!b.alive) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 18;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }

    // projectiles
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.mesh.position.set(wx3(p.x), 0.5, wz3(p.y));
      if (Math.hypot(p.x - this.player.x, p.y - this.player.y) < 16) {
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
      if (Math.hypot(o.wx - this.player.x, o.wy - this.player.y) < 22) {
        this.player.lamp = Math.min(TUNE.lampMax, this.player.lamp + TUNE.oilHeal);
        this.burst(o.wx, o.wy, 8);
        this.roomGroup.remove(o.mesh);
        o.mesh.geometry.dispose(); o.mesh.material.dispose();
        this.oils.splice(i, 1);
      }
    }

    // door
    let alive = 0;
    for (const e of this.enemies) if (e.alive) alive++;
    if (!this.cleared && alive === 0) this.openDoor();
    if (this.cleared && !this.transitioning &&
        Math.hypot(this.doorW.x - this.player.x, this.doorW.y - this.player.y) < 46) {
      this.nextRoom();
    }

    // zeal expiry
    if (this.player.dmgMult > 1 && time > this.player.zelUntil) {
      this.player.dmgMult = 1;
      this.burst(this.player.x, this.player.y, 6);
    }

    // altar prompt
    if (this.altar) {
      const near = Math.hypot(this.player.x - this.altarW.x, this.player.y - this.altarW.y) < 90;
      const want = (!this.titheDone && near) ? 'press E · offer 25% of lamp' : '';
      if (this.$.prompt.textContent !== want) this.$.prompt.textContent = want;
    } else if (this.$.prompt.textContent) {
      this.$.prompt.textContent = '';
    }

    this.$.state.textContent = this.cleared ? 'the door is open →' : 'foes remaining: ' + alive;
  }

  visuals(t, dt) {
    // lamp = the ember light: radius AND intensity follow lamp health.
    // decay 1.0 (game-like, not physical) + low intensity: point-blank
    // entities must NOT blow out to orange — the 2D build's soft halo feel.
    const p = this.player;
    const frac = Math.max(0, p.lamp / TUNE.lampMax);
    const flick = 1 + 0.06 * Math.sin(t / 90) + 0.04 * Math.sin(t / 37);
    this.lampLight.position.set(wx3(p.x), 0.9, wz3(p.y));
    this.lampLight.distance = TUNE.lightRadius * (0.58 + 0.42 * frac) * TEX_S * 1.45;
    this.lampLight.intensity = 6.5 * (0.7 + 0.3 * frac) * flick;

    // brazier flicker (wider, softer pools after the brightness pass)
    if (this.brazLights) {
      this.brazLights.forEach((L, i) => {
        L.intensity = 13 * (1 + 0.16 * Math.sin(t / 120 + i * 2.4));
      });
    }
    // door glow pulse when open
    if (this.doorGlow) {
      this.doorGlow.material.opacity = this.cleared ? 0.55 + 0.2 * Math.sin(t / 200) : 0;
    }
    if (this.altarGlow && !this.titheDone) {
      this.altarGlow.material.opacity = 0.4 + 0.15 * Math.sin(t / 260);
    }
    // oil bob
    for (const o of this.oils) {
      o.mesh.position.y = 0.22 + 0.04 * Math.sin(t / 300 + o.wx);
    }
    // particles + camera shake
    this.sparks.update(dt);
    this.dustFx.update(dt);
    if (t < this.shakeUntil) {
      const a = this.shakeAmp;
      this.camera.position.set(
        this.camBase.x + (Math.random() - 0.5) * a,
        this.camBase.y + (Math.random() - 0.5) * a,
        this.camBase.z + (Math.random() - 0.5) * a);
    } else {
      this.camera.position.copy(this.camBase);
      this.shakeAmp = 0;
    }
    // HUD ember
    this.$.ember.style.width = (frac * 100) + '%';
    this.$.emberLabel.textContent = 'EMBER ' + Math.round(p.lamp);
  }
}

// ---------- particle pool ----------
class ParticlePool {
  constructor(scene, tex, size, color, additive, max = 320) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      size, map: tex, color, transparent: true, opacity: 0.95,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  burst(wx, wy, n) {
    let placed = 0;
    for (let i = 0; i < this.max && placed < n; i++) {
      if (this.life[i] > 0) continue;
      this.life[i] = 0.3 + Math.random() * 0.22;
      this.pos[i * 3] = wx3(wx) + (Math.random() - 0.5) * 0.15;
      this.pos[i * 3 + 1] = 0.3 + Math.random() * 0.2;
      this.pos[i * 3 + 2] = wz3(wy) + (Math.random() - 0.5) * 0.15;
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 3.5;
      this.vel[i * 3] = Math.cos(a) * sp * 0.5;
      this.vel[i * 3 + 1] = 1.5 + Math.random() * 2.5;
      this.vel[i * 3 + 2] = Math.sin(a) * sp * 0.5;
      placed++;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 12 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.life[i] <= 0 || this.pos[i * 3 + 1] < 0) {
        this.life[i] = 0;
        this.pos[i * 3 + 1] = -999;
      }
    }
    if (any) this.geo.attributes.position.needsUpdate = true;
  }
}
