// Seeded run generation (DESIGN.md §3: 12–15 room graph; M2a = linear chain
// of single-screen arenas). Deterministic per seed — reproducible runs.
// M2b: composition adds Grave Tenders (from room 5) and Pale Wardens (from
// room 7 — elites), plus Ember Tithe altar rooms (deterministic indices):
// enemy-free breather rooms where a % of the lamp can be offered at the altar.

export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// pillar layouts as [centerX, centerY, w, h] inside the arena (walls are 32px)
const LAYOUTS = [
  [],                                                        // open
  [[480, 270, 32, 64]],                                     // center monolith
  [[300, 200, 32, 64], [660, 200, 32, 64], [300, 360, 32, 64], [660, 360, 32, 64]],
  [[240, 270, 96, 32], [720, 270, 96, 32]],                // side stubs
  [[400, 160, 160, 32], [400, 400, 160, 32]],              // top/bottom bars
  [[360, 270, 32, 96], [600, 270, 32, 96]],                // gate pillars
  [[200, 160, 32, 64], [760, 400, 32, 64], [480, 280, 32, 64]], // scattered
];

// Ember Tithe rooms (0-based). Skipped automatically on shorter runs.
const TITHE_ROOMS = [3, 7, 10];

export function generateRun(seed, roomCount = 12) {
  const rng = makeRng(seed);
  const rooms = [];
  for (let i = 0; i < roomCount; i++) {
    // --- tithe room: open layout, altar center, no enemies, oil flanks
    if (TITHE_ROOMS.includes(i)) {
      rooms.push({
        layout: [],
        enemies: [],
        oil: [[360, 330], [600, 330]],
        type: 'tithe',
        altar: [480, 262],
      });
      continue;
    }

    const layout = LAYOUTS[Math.floor(rng() * LAYOUTS.length)];

    // composition scales with depth, capped (Hades-forgiving: density, not spikes)
    const husks = i === 0 ? 2 : Math.min(2 + Math.floor(i / 3), 5);
    const acolytes = i < 2 ? 0 : Math.min(1 + Math.floor((i - 2) / 4), 3);
    const tenders = i < 4 ? 0 : Math.min(1 + Math.floor((i - 4) / 4), 2);
    const wardens = i < 6 ? 0 : Math.min(1 + Math.floor((i - 6) / 5), 2);

    const enemies = [];
    const place = (type) => {
      for (let tries = 0; tries < 24; tries++) {
        const x = 140 + rng() * 680;      // keep clear of the left entry
        const y = 120 + rng() * 300;
        let ok = true;
        for (const [px, py, pw, ph] of layout) {
          if (Math.abs(x - px) < pw / 2 + 26 && Math.abs(y - py) < ph / 2 + 26) { ok = false; break; }
        }
        if (ok) {
          for (const e of enemies) {
            if (Math.hypot(e.x - x, e.y - y) < 56) { ok = false; break; }
          }
        }
        if (ok) { enemies.push({ type, x: Math.round(x), y: Math.round(y) }); return; }
      }
      enemies.push({ type, x: 500 + Math.round(rng() * 200), y: 150 + Math.round(rng() * 240) });
    };
    for (let h = 0; h < husks; h++) place('husk');
    for (let a = 0; a < acolytes; a++) place('acolyte');
    for (let t = 0; t < tenders; t++) place('tender');
    for (let w = 0; w < wardens; w++) place('warden');

    // pre-placed lamp oil in ~45% of rooms (rest comes from drops)
    const oil = [];
    if (rng() < 0.45) oil.push([200 + Math.round(rng() * 560), 140 + Math.round(rng() * 280)]);

    rooms.push({ layout, enemies, oil, type: 'combat' });
  }
  return rooms;
}