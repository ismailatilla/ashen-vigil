// Ashen Vigil — shared constants: view, palette, tuning.
// All M1 feel values live here (DESIGN.md §6). Difficulty: Hades-forgiving (§9.3).

export const VIEW = { w: 960, h: 540 };

// numeric palette (scene/gameobject colors)
export const PALETTE = {
  night:    0x060309,
  dusk:     0x191026,
  ashDark:  0x2a2a32,
  ash:      0x3a3a42,
  ashLight: 0x4a4a55,
  bone:     0xe8e0d0,
  gold:     0xffd27a,
  ember:    0xff7a29,
  emberDim: 0xb3521c,
  voidP:    0x2a1a3a,
};

// css palette (canvas texture drawing)
export const CSS = {
  night: '#060309', dusk: '#191026', ashDark: '#2a2a32', ash: '#3a3a42',
  ashLight: '#4a4a55', bone: '#e8e0d0', gold: '#ffd27a', ember: '#ff7a29',
  emberDim: '#b3521c', voidP: '#2a1a3a', wall: '#141420', bevel: '#20202e',
};

export const TUNE = {
  // movement
  moveSpeed: 220,          // px/s
  // dodge — forgiving: long i-frames, short CD (DESIGN.md §9.3)
  dodgeSpeed: 350,
  dodgeTime: 0.30,         // s
  dodgeIFrames: 0.26,      // s
  dodgeCD: 0.70,           // s
  // light combo — 3 hits
  lightTimes:  [0.24, 0.24, 0.34],  // swing durations (s)
  lightDmg:    [10, 10, 16],
  lightRange:  [48, 48, 56],        // px from player center
  lightCone:   [110, 110, 130],     // degrees
  lightLunge:  [48, 48, 76],        // px of forward lunge per hit
  lightHitAt:  0.09,                // hit moment inside a swing (s)
  chainWindow: 0.50,                // buffer window after a swing ends (s)
  // heavy
  heavyWindup: 0.26,
  heavyRecover: 0.30,
  heavyDmg: 24,
  heavyRange: 68,
  heavyCone: 130,
  // lamp / light
  lampMax: 100,
  lightRadius: 240,       // px at full lamp (brightness pass: was 170)
  darkAlpha: 0.62,        // ambient dusk, not near-black (was 0.90)
  brazierRadius: 88,      // corner pools readable (was 54)
  // hitstop (ms)
  stopLight: 60,
  stopHeavy: 95,
  // --- M2a: run + enemies (DESIGN.md §3, §4.3) ---
  runRooms: 12,
  husk:    { hp: 24, speed: 74, dmg: 8, touchR: 20, touchCD: 0.9, kbRes: 0.35 },
  acolyte: { hp: 18, speed: 92, dmg: 10, keepDist: 200, fireCD: 2.3,
             projSpeed: 155, panicDist: 115, panicTime: 1.5, projLife: 3.4 },
  oilHeal: 12,           // lamp oil pickup: heals lamp
  oilDropChance: 0.22,   // enemy oil drop chance (generous, §9.3)
  mercyIFrames: 500,     // ms grace after a hit lands (Hades-forgiving)
};