import Phaser from 'phaser';

// M1.1 mobile controls: floating virtual joystick (left zone) + three
// edge-triggered action buttons (right thumb arc). Visible only on touch
// devices; keyboard/mouse paths are untouched. DESIGN.md §9.3 forgiving feel.

const R_JOY = 48;   // joystick knob travel radius (px)
const DEAD = 8;     // joystick deadzone (px)
const BTN = {
  light: { x: 866, y: 458, r: 46, label: 'LIGHT' },
  heavy: { x: 758, y: 398, r: 37, label: 'HEAVY' },
  dodge: { x: 880, y: 350, r: 33, label: 'DODGE' },
};

export class TouchControls {
  constructor(scene) {
    this.scene = scene;
    this.enabled = !!(scene.game.device.input && scene.game.device.input.hasTouch) ||
      ('ontouchstart' in window) || ((navigator.maxTouchPoints || 0) > 0);
    this.state = { moveX: 0, moveY: 0, light: false, heavy: false, dodge: false };
    this.joyId = null;
    this.joyBase = new Phaser.Math.Vector2(0, 0);
    this.knob = new Phaser.Math.Vector2(0, 0);
    this.pressed = { light: false, heavy: false, dodge: false };

    this.g = scene.add.graphics().setDepth(1500);
    this.texts = {};
    for (const [name, b] of Object.entries(BTN)) {
      this.texts[name] = scene.add.text(b.x, b.y + b.r + 8, b.label, {
        fontFamily: 'monospace', fontSize: '9px', color: '#c9b896',
      }).setOrigin(0.5, 0).setDepth(1501);
    }
    this.setVisible(this.enabled);
    if (!this.enabled) return;

    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    this.redraw();
  }

  setVisible(v) {
    this.g.setVisible(v);
    for (const t of Object.values(this.texts)) t.setVisible(v);
  }

  // ---- touch handlers (mouse pointers are ignored) ----
  onDown(p) {
    if (!p.wasTouch) return;
    const wx = p.worldX, wy = p.worldY;
    for (const [name, b] of Object.entries(BTN)) {
      if (Phaser.Math.Distance.Between(wx, wy, b.x, b.y) <= b.r + 10) {
        this.pressed[name] = true;
        this.state[name] = true;            // edge-triggered; scene consumes
        this.redraw();
        return;
      }
    }
    if (wx < 430 && this.joyId === null) {  // left zone -> floating joystick
      this.joyId = p.id;
      this.joyBase.set(Phaser.Math.Clamp(wx, 70, 400), Phaser.Math.Clamp(wy, 90, 470));
      this.knob.set(0, 0);
      this.redraw();
    }
  }

  onMove(p) {
    if (!p.wasTouch || this.joyId === null || p.id !== this.joyId) return;
    let dx = p.worldX - this.joyBase.x;
    let dy = p.worldY - this.joyBase.y;
    const d = Math.hypot(dx, dy);
    if (d > R_JOY) { dx = (dx / d) * R_JOY; dy = (dy / d) * R_JOY; }
    this.knob.set(dx, dy);
    if (d < DEAD) { this.state.moveX = 0; this.state.moveY = 0; }
    else { this.state.moveX = dx / R_JOY; this.state.moveY = dy / R_JOY; }
    this.redraw();
  }

  onUp(p) {
    if (!p.wasTouch) return;
    if (this.joyId !== null && p.id === this.joyId) {
      this.joyId = null;
      this.knob.set(0, 0);
      this.state.moveX = 0;
      this.state.moveY = 0;
    }
    for (const name of Object.keys(BTN)) this.pressed[name] = false;
    this.redraw();
  }

  // ---- drawing ----
  redraw() {
    const g = this.g;
    g.clear();
    if (!this.enabled) return;
    for (const [name, b] of Object.entries(BTN)) {
      const on = this.pressed[name];
      g.fillStyle(0x1a1420, on ? 0.85 : 0.5);
      g.lineStyle(2, 0xffd27a, on ? 0.95 : 0.45);
      g.fillCircle(b.x, b.y, b.r);
      g.strokeCircle(b.x, b.y, b.r);
      this.drawIcon(g, name, b);
    }
    if (this.joyId !== null) {
      g.fillStyle(0x1a1420, 0.45);
      g.lineStyle(2, 0xffd27a, 0.35);
      g.fillCircle(this.joyBase.x, this.joyBase.y, R_JOY + 6);
      g.strokeCircle(this.joyBase.x, this.joyBase.y, R_JOY + 6);
      g.fillStyle(0xffb35c, 0.85);
      g.fillCircle(this.joyBase.x + this.knob.x, this.joyBase.y + this.knob.y, 20);
    }
  }

  drawIcon(g, name, b) {
    const c = 0xf5ead2;
    if (name === 'light') {
      g.lineStyle(4, c, 0.9);
      g.lineBetween(b.x - 13, b.y + 13, b.x + 11, b.y - 11);
      g.lineStyle(3, c, 0.65);
      g.lineBetween(b.x - 3, b.y - 11, b.x + 7, b.y - 1);
    } else if (name === 'heavy') {
      g.lineStyle(6, c, 0.95);
      g.lineBetween(b.x - 15, b.y + 15, b.x + 13, b.y - 13);
      g.lineStyle(3, c, 0.55);
      g.lineBetween(b.x - 16, b.y - 5, b.x - 5, b.y - 16);
      g.lineBetween(b.x + 5, b.y + 16, b.x + 16, b.y + 5);
    } else {
      g.lineStyle(4, c, 0.9);
      g.lineBetween(b.x - 13, b.y - 10, b.x - 3, b.y);
      g.lineBetween(b.x - 3, b.y, b.x - 13, b.y + 10);
      g.lineBetween(b.x + 2, b.y - 10, b.x + 12, b.y);
      g.lineBetween(b.x + 12, b.y, b.x + 2, b.y + 10);
    }
  }
}