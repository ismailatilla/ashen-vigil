# 🕯️ Ashen Vigil

> Top-down action roguelite in a kingdom sealed mid-eclipse.
> Carry the last ember down the ash strata — or let the world stay hushed.

**Status:** M2b shipped — run loop with Grave Tender (telegraphed charge), Pale Warden (shielded elite — only heavy strikes break the bulwark), Ember Tithe altars (offer lamp % → heal or zeal) and the dark double-edge (low lamp = harder-hitting foes). On top of M1 chamber feel + M1.1 mobile + M2a run loop. Design locked — see [DESIGN.md](DESIGN.md) (§9 decisions: concept A, new world Vespera, Hades-forgiving difficulty, EN text, 15-25 min runs).

- **Tech:** Phaser 3 + Vite · plain ES modules · procedural pixel art · Web Audio synth · zero-cost stack (MIT)
- **Play:** https://ismailatilla.github.io/ashen-vigil/
- **Design document:** [DESIGN.md](DESIGN.md) — the living spec; open questions at the bottom

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # → docs/  (GitHub Pages serves main/docs)
```

## Controls (planned)

- **Keyboard:** WASD/arrows move · J or mouse = light attack · K = heavy · Space = dodge · Esc = pause
- **Touch (mobile):** left half = floating virtual joystick · right side = LIGHT / HEAVY / DODGE buttons · ⛶ (top-right) = fullscreen · play in landscape

## Sibling project

Thematic cousin, different world: [Ashes of the Eclipse Blade](https://github.com/ismailatilla/ashes-of-the-eclipse-blade) — the 4-chapter side-scrolling action platformer this game's mood is drawn from.

License: MIT — see [LICENSE](LICENSE).