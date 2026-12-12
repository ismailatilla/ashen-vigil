// Procedural pixel-art texture factory (DESIGN.md §5 — no external assets).
// Everything is drawn on CanvasTextures at boot; deterministic speckles via rng().
import { CSS } from '../core/constants.js';

function tex(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h);
  draw(t.getContext(), w, h);
  t.refresh();
}

const px = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const alphaPx = (ctx, x, y, w, h, c, a) => { ctx.globalAlpha = a; px(ctx, x, y, w, h, c); ctx.globalAlpha = 1; };

// deterministic pseudo-random (same floor speckles every load)
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function buildTextures(scene) {
  // --- floor: 32×32 flagstone
  tex(scene, 'floor', 32, 32, (ctx) => {
    px(ctx, 0, 0, 32, 32, CSS.ashDark);
    px(ctx, 0, 0, 32, 1, CSS.night);
    px(ctx, 0, 0, 1, 32, CSS.night);
    alphaPx(ctx, 16, 0, 1, 32, CSS.night, 0.5);
    alphaPx(ctx, 0, 16, 32, 1, CSS.night, 0.5);
    const r = rng(7);
    for (let i = 0; i < 30; i++) {
      const x = 1 + Math.floor(r() * 30), y = 1 + Math.floor(r() * 30);
      alphaPx(ctx, x, y, 1, 1, r() > 0.5 ? CSS.ash : CSS.night, 0.35 + r() * 0.3);
    }
    ctx.strokeStyle = CSS.night; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.moveTo(5, 27); ctx.lineTo(12, 20); ctx.lineTo(11, 12); ctx.stroke();
    ctx.globalAlpha = 1;
  });

  // --- wall: 32×32 stone block
  tex(scene, 'wall', 32, 32, (ctx) => {
    px(ctx, 0, 0, 32, 32, CSS.wall);
    px(ctx, 1, 1, 30, 13, CSS.ashDark);
    px(ctx, 1, 17, 13, 13, CSS.ashDark);
    px(ctx, 17, 17, 14, 13, CSS.ashDark);
    px(ctx, 0, 0, 32, 1, CSS.bevel);
    px(ctx, 1, 1, 1, 13, '#262634');
    px(ctx, 17, 17, 1, 13, '#262634');
    const r = rng(21);
    for (let i = 0; i < 14; i++) {
      alphaPx(ctx, 1 + Math.floor(r() * 30), 1 + Math.floor(r() * 30), 1, 1, CSS.night, 0.3);
    }
  });

  // --- pillar: 32×64
  tex(scene, 'pillar', 32, 64, (ctx) => {
    px(ctx, 0, 0, 32, 64, CSS.wall);
    px(ctx, 4, 6, 24, 52, CSS.ashDark);      // shaft
    px(ctx, 4, 6, 3, 52, '#262634');         // light edge
    px(ctx, 25, 6, 3, 52, CSS.night);        // shadow edge
    px(ctx, 0, 0, 32, 6, CSS.ashDark);       // capital
    px(ctx, 0, 0, 32, 1, CSS.bevel);
    alphaPx(ctx, 2, 5, 28, 1, CSS.bone, 0.22);
    px(ctx, 0, 58, 32, 6, CSS.ashDark);      // base
    px(ctx, 0, 58, 32, 1, CSS.bevel);
    alphaPx(ctx, 4, 14, 24, 1, CSS.bone, 0.12);
    alphaPx(ctx, 4, 42, 24, 1, CSS.bone, 0.10);
  });

  // --- brazier: 16×16
  tex(scene, 'brazier', 16, 16, (ctx) => {
    px(ctx, 6, 12, 4, 3, CSS.wall);
    px(ctx, 4, 15, 8, 1, CSS.night);
    px(ctx, 2, 4, 12, 5, '#20202e');         // bowl
    px(ctx, 3, 3, 10, 2, CSS.emberDim);      // coals
    px(ctx, 5, 2, 2, 2, CSS.ember);
    px(ctx, 9, 2, 2, 1, CSS.gold);
    alphaPx(ctx, 2, 4, 12, 1, CSS.gold, 0.25);
  });

  // --- practice dummy: 16×22
  tex(scene, 'dummy', 16, 22, (ctx) => {
    px(ctx, 7, 10, 2, 11, '#241c14');        // pole
    px(ctx, 4, 20, 8, 2, CSS.wall);          // base
    px(ctx, 1, 4, 14, 2, '#241c14');         // crossbar arms
    px(ctx, 3, 2, 10, 9, CSS.ash);           // bundled torso
    px(ctx, 3, 2, 10, 1, CSS.ashLight);
    alphaPx(ctx, 3, 5, 10, 1, CSS.bone, 0.5);   // straps
    alphaPx(ctx, 3, 8, 10, 1, CSS.bone, 0.3);
    px(ctx, 6, 5, 4, 4, CSS.gold);           // target ring
    px(ctx, 7, 6, 2, 2, CSS.emberDim);
  });

  // --- Vigil body: 12×16 (3/4 top-down hooded warden, gold eyes)
  const vigilFrame = (ctx, o) => {
    // robe
    px(ctx, 2, 6 + o, 8, 8, CSS.ash);
    px(ctx, 1, 8 + o, 10, 4, CSS.ash);
    px(ctx, 9, 6 + o, 2, 8, CSS.ashDark);        // right shadow
    px(ctx, 1, 8 + o, 1, 4, '#45454f');          // left light edge
    alphaPx(ctx, 2, 10 + o, 8, 1, CSS.emberDim, 0.6);  // ember belt
    // hem
    px(ctx, 2, 14 + o, 8, 2, CSS.ashDark);
    alphaPx(ctx, 2, 15 + o, 8, 1, CSS.bone, 0.4);
    // hood
    px(ctx, 4, 0 + o, 4, 1, CSS.ashDark);
    px(ctx, 3, 1 + o, 6, 1, CSS.ashDark);
    px(ctx, 2, 2 + o, 8, 3, CSS.ashDark);
    px(ctx, 3, 5 + o, 6, 1, CSS.ashDark);
    alphaPx(ctx, 3, 1 + o, 6, 1, '#4a4a55', 0.5);      // hood highlight
    px(ctx, 4, 3 + o, 4, 2, '#101018');                // face shadow
    alphaPx(ctx, 4, 3 + o, 1, 1, CSS.gold, 0.9);       // eyes
    alphaPx(ctx, 7, 3 + o, 1, 1, CSS.gold, 0.9);
  };
  tex(scene, 'vigil0', 12, 16, (ctx) => vigilFrame(ctx, 0));
  tex(scene, 'vigil1', 12, 16, (ctx) => vigilFrame(ctx, 1));

  // --- blade: 3×14 (vertical, tip up)
  tex(scene, 'blade', 3, 14, (ctx) => {
    px(ctx, 0, 2, 1, 9, CSS.emberDim);
    px(ctx, 1, 2, 1, 9, CSS.ember);
    px(ctx, 2, 2, 1, 9, '#7a3a12');
    px(ctx, 1, 0, 1, 2, CSS.gold);
    alphaPx(ctx, 0, 2, 1, 9, CSS.gold, 0.25);
    px(ctx, 0, 11, 3, 1, CSS.ashDark);
    px(ctx, 1, 12, 1, 2, '#241c14');
  });

  // --- lantern: 6×8
  tex(scene, 'lantern', 6, 8, (ctx) => {
    px(ctx, 2, 0, 2, 1, CSS.ashDark);
    px(ctx, 1, 1, 4, 1, '#20202e');
    px(ctx, 0, 2, 6, 4, '#20202e');
    px(ctx, 1, 3, 4, 2, CSS.gold);
    px(ctx, 2, 3, 2, 1, '#fff3d6');
    px(ctx, 1, 6, 4, 1, '#20202e');
    alphaPx(ctx, 0, 2, 1, 4, CSS.gold, 0.3);
  });

  // --- slash arc: 256×256, band -55°..+55°, 0° = +x (right)
  tex(scene, 'slash', 256, 256, (ctx) => {
    ctx.translate(128, 128);
    const D = Math.PI / 180;
    ctx.strokeStyle = 'rgba(255,122,41,0.45)'; ctx.lineWidth = 30;
    ctx.beginPath(); ctx.arc(0, 0, 96, -55 * D, 55 * D); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,122,0.85)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(0, 0, 100, -44 * D, 44 * D); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,243,214,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 103, -30 * D, 30 * D); ctx.stroke();
  });

  // --- warm glow: 128×128 (additive)
  tex(scene, 'glow', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,150,60,0.55)');
    g.addColorStop(0.5, 'rgba(255,122,41,0.22)');
    g.addColorStop(1, 'rgba(255,122,41,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });

  // --- pale glow: 128×128 (additive) — shield auras (tinting 'glow' blue goes muddy)
  tex(scene, 'glowPale', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(190,215,240,0.5)');
    g.addColorStop(0.5, 'rgba(150,185,225,0.2)');
    g.addColorStop(1, 'rgba(150,185,225,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });

  // --- particles
  tex(scene, 'spark', 4, 4, (ctx) => { px(ctx, 0, 0, 4, 4, CSS.ember); px(ctx, 1, 1, 2, 2, '#ffe9c9'); });
  tex(scene, 'dust', 3, 3, (ctx) => { px(ctx, 0, 0, 3, 3, CSS.ashLight); });

  // --- M2a: enemies & props ---
  // Ashen Husk: 12×14 hunched ash-revenant, dim ember eyes
  tex(scene, 'husk', 12, 14, (ctx) => {
    px(ctx, 2, 4, 8, 8, CSS.ash);             // hunched torso
    px(ctx, 1, 6, 10, 5, CSS.ashDark);
    px(ctx, 3, 3, 6, 2, '#45454f');           // back highlight
    alphaPx(ctx, 4, 6, 1, 5, CSS.night, 0.5); // ash cracks
    alphaPx(ctx, 7, 5, 1, 6, CSS.night, 0.4);
    px(ctx, 4, 4, 1, 1, CSS.emberDim);        // ember eyes
    px(ctx, 7, 4, 1, 1, CSS.emberDim);
    px(ctx, 1, 9, 2, 4, CSS.ashDark);         // dragging arms
    px(ctx, 9, 9, 2, 4, CSS.ashDark);
    alphaPx(ctx, 2, 12, 8, 2, CSS.night, 0.6);
  });

  // Choir Acolyte: 12×16 robed singer, bone mask, void trim
  tex(scene, 'acolyte', 12, 16, (ctx) => {
    px(ctx, 2, 5, 8, 9, CSS.voidP);           // robe
    px(ctx, 1, 8, 10, 6, CSS.voidP);
    px(ctx, 9, 5, 2, 9, '#1e1229');           // shadow side
    alphaPx(ctx, 2, 9, 8, 1, '#3d2a52', 0.8);
    alphaPx(ctx, 2, 12, 8, 1, '#3d2a52', 0.6);
    px(ctx, 3, 1, 6, 5, CSS.bone);            // pale mask
    px(ctx, 4, 2, 1, 2, CSS.night);           // eye slits
    px(ctx, 7, 2, 1, 2, CSS.night);
    alphaPx(ctx, 3, 5, 6, 1, '#b8ae9c', 0.8);
    px(ctx, 2, 0, 8, 2, '#1e1229');           // hood
    alphaPx(ctx, 3, 1, 6, 1, CSS.voidP, 0.9);
    px(ctx, 0, 6, 2, 2, CSS.bone);            // raised singing hands
    px(ctx, 10, 6, 2, 2, CSS.bone);
    alphaPx(ctx, 2, 14, 8, 2, CSS.night, 0.5);
  });

  // hymn projectile: 8×8 additive orb
  tex(scene, 'proj', 8, 8, (ctx) => {
    const g = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,243,214,1)');
    g.addColorStop(0.4, 'rgba(255,210,122,0.9)');
    g.addColorStop(1, 'rgba(255,210,122,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 8);
  });

  // door: 32×56 arch, dark seam
  tex(scene, 'door', 32, 56, (ctx) => {
    px(ctx, 0, 0, 32, 56, CSS.wall);
    px(ctx, 4, 8, 24, 48, '#101018');         // opening
    px(ctx, 4, 8, 24, 2, CSS.ashDark);
    alphaPx(ctx, 6, 10, 20, 44, CSS.night, 0.8);
    px(ctx, 0, 0, 32, 8, CSS.ashDark);        // frame stones
    px(ctx, 0, 0, 32, 1, CSS.bevel);
    px(ctx, 2, 8, 2, 48, CSS.ashDark);
    px(ctx, 28, 8, 2, 48, CSS.ashDark);
    alphaPx(ctx, 10, 20, 12, 20, CSS.gold, 0.10);
  });

  // lamp oil: 8×10 flask, ember glow
  tex(scene, 'oil', 8, 10, (ctx) => {
    px(ctx, 3, 0, 2, 2, CSS.ashDark);         // cork
    px(ctx, 2, 2, 4, 1, '#20202e');
    px(ctx, 1, 3, 6, 6, '#2a2438');           // glass
    px(ctx, 2, 5, 4, 3, CSS.ember);           // oil inside
    px(ctx, 2, 4, 2, 1, CSS.gold);
    alphaPx(ctx, 1, 3, 6, 6, CSS.gold, 0.15);
  });

  // --- M2b: Grave Tender, Pale Warden, Ember Tithe altar ---
  // Grave Tender: 12×16 hooded sexton — bone apron, ember lantern, coal eyes
  tex(scene, 'tender', 12, 16, (ctx) => {
    px(ctx, 2, 5, 8, 9, '#2e2836');             // long coat
    px(ctx, 1, 7, 10, 6, '#2e2836');
    px(ctx, 9, 5, 2, 9, '#211c28');             // shadow side
    alphaPx(ctx, 4, 7, 4, 6, CSS.bone, 0.7);    // bone apron
    alphaPx(ctx, 4, 9, 4, 1, '#b8ae9c', 0.8);
    px(ctx, 2, 1, 8, 4, '#211c28');             // deep hood
    px(ctx, 3, 2, 6, 3, '#211c28');
    px(ctx, 4, 3, 4, 2, '#0c0c12');             // face shadow
    alphaPx(ctx, 4, 3, 1, 1, CSS.ember, 0.95);  // coal eyes
    alphaPx(ctx, 7, 3, 1, 1, CSS.ember, 0.95);
    px(ctx, 0, 9, 2, 2, CSS.bone);              // lantern hand
    px(ctx, 0, 11, 2, 3, CSS.emberDim);         // lantern flame body
    px(ctx, 10, 8, 2, 6, '#211c28');            // grave-tool arm
    alphaPx(ctx, 2, 13, 8, 2, CSS.night, 0.55);
  });

  // Pale Warden: 14×18 broad elite — bone helm, pale bulwark slab
  tex(scene, 'warden', 14, 18, (ctx) => {
    px(ctx, 3, 6, 8, 10, '#3a3a46');            // heavy plate
    px(ctx, 2, 8, 10, 7, '#32323e');
    px(ctx, 10, 6, 2, 10, '#26262f');           // shadow side
    px(ctx, 3, 6, 8, 1, CSS.ashLight);          // shoulder highlight
    px(ctx, 4, 1, 6, 5, '#c9c2b2');             // bone helm
    px(ctx, 5, 3, 1, 2, CSS.night);             // eye slits
    px(ctx, 8, 3, 1, 2, CSS.night);
    alphaPx(ctx, 4, 1, 6, 1, CSS.bone, 0.9);
    px(ctx, 0, 5, 3, 11, '#8f9bab');            // shield slab
    px(ctx, 0, 5, 1, 11, '#b8c4d4');            // shield edge highlight
    alphaPx(ctx, 1, 8, 2, 5, CSS.bone, 0.5);    // shield emblem
    px(ctx, 4, 16, 6, 2, '#26262f');            // boots
    alphaPx(ctx, 3, 14, 8, 2, CSS.night, 0.5);
  });

  // Ember Tithe altar: 20×24 plinth, offering slab, ember bowl
  tex(scene, 'altar', 20, 24, (ctx) => {
    px(ctx, 2, 18, 16, 4, '#26262f');           // base
    px(ctx, 4, 8, 12, 10, CSS.wall);            // column
    px(ctx, 4, 8, 2, 10, '#3a3a46');            // light edge
    px(ctx, 14, 8, 2, 10, CSS.night);           // shadow edge
    px(ctx, 2, 4, 16, 4, '#32323e');            // offering slab
    px(ctx, 2, 4, 16, 1, CSS.bevel);
    px(ctx, 6, 2, 8, 3, '#20202e');             // bowl
    px(ctx, 7, 1, 6, 2, CSS.emberDim);          // coals
    px(ctx, 8, 0, 2, 2, CSS.ember);             // flame
    px(ctx, 10, 0, 2, 1, CSS.gold);
    alphaPx(ctx, 5, 6, 10, 1, CSS.gold, 0.3);
    alphaPx(ctx, 4, 12, 12, 1, CSS.emberDim, 0.35);   // rune seam
  });
}