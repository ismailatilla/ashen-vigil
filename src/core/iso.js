import Phaser from 'phaser';
import { VIEW } from './constants.js';

// ============================================================
// Isometric projection layer (branch iso-3d).
// The SIMULATION (physics, AI, collision, combat math) stays in
// top-down world coordinates — untouched. ONLY rendering projects
// world → screen (2:1 iso). Logic sprites are invisible; each
// carries a `view` image mirrored every frame (position, depth,
// texture, alpha, tint) by syncIsoView / syncVisuals.
// ============================================================

export const ISO = {
  S: 0.62,        // world → screen scale (960×540 arena → 930×465 diamond)
  VIEW_K: 1.55,   // sprite scale compensation so characters read vs tiles
  LIGHT_K: 1.35,  // lamp radius compensation (screen-space light hole)
  DEPTH_K: 0.6,   // (x+y) → depth mapping; keeps entities under darkness (1000)
  OX: 349.8,      // screen offsets centering the arena diamond in the view
  OY: 37.5,
};

export function isoProject(wx, wy) {
  return {
    x: (wx - wy) * ISO.S + ISO.OX,
    y: (wx + wy) * ISO.S * 0.5 + ISO.OY,
  };
}

// world-space heading → screen-space rotation (blade/slash orientation)
export function isoScreenAngle(a) {
  const wx = Math.cos(a), wy = Math.sin(a);
  return Math.atan2((wx + wy) * 0.5, wx - wy);
}

export function isoDepth(wx, wy) { return (wx + wy) * ISO.DEPTH_K; }

// Extruded iso block (top face + east + south sides), cached by size.
// Place the image at isoProject(nwX, nwY) — the NW footprint corner —
// with the returned origin.
export function blockTexture(scene, key, w, h, H, topC, sideE, sideS) {
  const S = ISO.S;
  const tw = Math.ceil((w + h) * S);
  const th = Math.ceil(H + (w + h) * S * 0.5);
  const origin = { key, originX: h / (w + h), originY: H / th };
  if (scene.textures.exists(key)) return origin;

  // footprint corners relative to NW corner A=(0,0)
  const A = { x: 0, y: 0 };
  const B = { x: w * S, y: w * S * 0.5 };                    // NE (wx+w, wy)
  const C = { x: (w - h) * S, y: (w + h) * S * 0.5 };        // SE (wx+w, wy+h)
  const D = { x: -h * S, y: h * S * 0.5 };                   // SW (wx, wy+h)
  const minX = D.x, minY = A.y - H;
  const tx = (p) => p.x - minX, ty = (p) => p.y - minY;

  const g = scene.add.graphics();
  // top face (raised by H)
  g.fillStyle(topC, 1);
  g.fillPoints([
    { x: tx(A), y: ty(A) - H }, { x: tx(B), y: ty(B) - H },
    { x: tx(C), y: ty(C) - H }, { x: tx(D), y: ty(D) - H },
  ], true);
  // east face (+x edge B→C)
  g.fillStyle(sideE, 1);
  g.fillPoints([
    { x: tx(B), y: ty(B) - H }, { x: tx(C), y: ty(C) - H },
    { x: tx(C), y: ty(C) }, { x: tx(B), y: ty(B) },
  ], true);
  // south face (+y edge D→C)
  g.fillStyle(sideS, 1);
  g.fillPoints([
    { x: tx(D), y: ty(D) - H }, { x: tx(C), y: ty(C) - H },
    { x: tx(C), y: ty(C) }, { x: tx(D), y: ty(D) },
  ], true);
  // top edge highlight
  g.lineStyle(1, 0x5a5a66, 0.45);
  g.strokePoints([
    { x: tx(A), y: ty(A) - H }, { x: tx(B), y: ty(B) - H },
    { x: tx(C), y: ty(C) - H }, { x: tx(D), y: ty(D) - H },
  ], true);
  g.generateTexture(key, tw, th);
  g.destroy();
  return origin;
}

// One-time iso assets: diamond floor + grounding shadow blob.
export function buildIsoAssets(scene) {
  if (!scene.textures.exists('isoFloor')) buildFloor(scene);
  if (!scene.textures.exists('shadow')) {
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(12, 6, 22, 10);
    g.generateTexture('shadow', 24, 12);
    g.destroy();
  }
}

// Floor: the arena diamond with an iso grid (constant world-x / world-y
// lines project to the two diagonal families). Image anchor: (15, 37.5).
function buildFloor(scene) {
  const S = ISO.S;
  const tw = Math.ceil((VIEW.w + VIEW.h) * S);          // 930
  const th = Math.ceil((VIEW.w + VIEW.h) * S * 0.5);   // 465
  const AX = isoProject(0, VIEW.h).x;                  // 15
  const AY = isoProject(0, 0).y;                      // 37.5
  const P = (wx, wy) => {
    const p = isoProject(wx, wy);
    return { x: p.x - AX, y: p.y - AY };
  };
  const c00 = P(0, 0), c90 = P(VIEW.w, 0), c95 = P(VIEW.w, VIEW.h), c05 = P(0, VIEW.h);

  const g = scene.add.graphics();
  g.fillStyle(0x1a1a24, 1);
  g.fillPoints([c00, c90, c95, c05], true);
  g.lineStyle(1, 0x26262f, 0.6);
  for (let gx = 64; gx < VIEW.w; gx += 64) {
    const a = P(gx, 0), b = P(gx, VIEW.h);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  for (let gy = 64; gy < VIEW.h; gy += 64) {
    const a = P(0, gy), b = P(VIEW.w, gy);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  g.lineStyle(2, 0x34343f, 0.9);
  g.strokePoints([c00, c90, c95, c05], true);
  g.generateTexture('isoFloor', tw, th);
  g.destroy();
}
