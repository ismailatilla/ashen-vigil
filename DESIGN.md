# ASHEN VIGIL — Tasarım Dokümanı

**v0.6 · 2026-12-12 · Durum: M2b ship — Grave Tender + Pale Warden + Ember Tithes + denge; sıradaki M3 (Eclipse Tide + boss), M1+M1.1+M2a onaylı, kararlar kilitli (yaşayan spec)**
**Repo:** github.com/ismailatilla/ashen-vigil · **Lisans:** MIT · **Stack:** Phaser 3 + Vite
**Deneysel branch `iso-3d` (v0.4.0-iso):** izometrik 2.5D görünüme geçiş — simülasyon (fizik/AI/çarpışma) top-down dünya koordinatlarında kalır, yalnızca render world→screen projekte eder (2:1 izo). Logic sprite'lar görünmez; her varlığın `view` imgesi her kare aynalanır. Karar bekliyor: main'e merge mi, branch'te mi kalacak.

> "Güneş, bir tutulmanın ortasında öldü. Son bekçi, son koru taşıyor."

---

## 1. Vizyon

- **Tür:** Top-down action roguelite (odbased, tepe görünüşü)
- **Ton:** Melankolik dark fantasy — alacakaranlık, kül, sönmiş güneş, kilise sessizliği
- **Referans his:** Ashes of the Eclipse Blade (tema/athanos) · Hades (run ritmi + relic sinerjisi) · Dead Cells (dövüş akıcılığı)
- **Temel fantezi:** Elindeki kor sönene kadar krallığın kül katmanlarına in; her run ya dünyayı bir adım aydınlatır ya da sessizliğe bir adım daha bırakır.
- **Farklaştırıcı mekanik:** **Ember Lamp** — fener aynı anda *can*, *görüş yarıçapı* ve *sunak para* birimi. Hasar aldıkça kararır; karanlık hem ceza hem kaynaktır (gizli odalar, daha iyi yağma, ama daha güçlü düşmanlar).

### Neden bu oyun, şimdi
Ashes of the Eclipse Blade 4 bölümlük efsanesini kapattı (v1.6.0, canlı). Bu proje aynı temada **bağımsız** bir dünya: Vaelor yok, Kael yok; sadece tutulma, kül ve sessizlik. Üstelik tek dosya şartı yok — çok dosyalık, engine'li, ölçeklenebilir bir yapı.

---

## 2. Evren & Hikaye

**Vespera** — güneş Pirami (katedralin kalbinde yanan dünya ateşi) bir gece **Umbral Choir** (Gölge Koro) tarafından susturuldu. Krallık sonsuz alacakaranlıkta dondu; kuleler kül doldu, çanlar sustu.

- **Vigil (Bekçi):** Ateşin son koruyucusu. Elindeki fener, piramin son kıvılcımını taşır. Her run = feneri taşıyıp katmanlara iniş.
- **Ashen Strata (Kül Katmanları):** Katedralin kökleri — baş aşağı bir katedral gibi aşağı inen katmanlar: *Narteks → Haç Odası → Mezarlık → …* (slice'ta sadece ilki).
- **Hushed Bell:** En dipte, piramin karşısında asılı ilk sessiz çan. Oyunun son seçimi burada: **Pirami yeniden yak** (şafak — ama karanlığa alışmış dünya yanar mı?) ya da **çanı sus bırak** (ebedi alacakaranlık, hüzünlü huzur).
- **Lore teslimi:** Run'larda toplanan **Ember Pages** → Archive codex'i (Ashes'teki fragman/codex DNA'sı, bağımsız hikaye).

**Ton notu:** Hikaye ironiyle değil, ağırlıkla anlatılır. Saf kötü bir düşman yok; sadece susmuş bir dünya ve onu yanlış hatırlayanlar.

---

## 3. Core Loop

```
VIGIL HUB (güvenli alan)
  → İniş seç (katman + zorluk modu)
  → RUN: 12–15 odalı seeded oda grafiği
      Savaş odası · Event odası · Sunak (shrine) · Hazine · Elit muhafız
      Her 2–3 odada bir → ECLIPSE TIDE yükselir (dünya kararır, yağma artar)
  → STRATUM GUARDIAN (boss)
  → Zafer: Shard + cinder seçimi + hub'a dön  ·  Ölüm: Shard'larla hub'a dön
  → META: Shrine of Ascensions (kalıcı node) · Armory · Archive
  → Daha derin katman kilidi (Key Fragments) → döngü genişleyerek büyür
```

- Run uzunluğu hedefi: **15–25 dk** (slice).
- Kalıcı para: **Ember Shards** (ölünce korunur). Run içi güç: **Cinders** (run bitince sıfırlanır).

---

## 4. Mekanikler

### 4.1 Ember Lamp (çekirdek sistem)
- Lamba = **can (100 birim)** = **ışık yarıçapı**. Hasar → kararma → görüş daralır.
- **Karanlık double-edged:** ışık yarıçapı < %40 ise düşmanlar +25% hasar verir, AMA gizli duvarlar/odalar görünur ve yağma kalitesi ↑.
- **Ember Tithes (sunaklar):** lamba %'sini kor olarak sun → boost / cinder / şifa. Risk-reward omurgası.
- **Lamp oil:** run içi collectible — hem şifa hem ışık.

### 4.2 Dövüş
- Temel: hafif zincir (3 vuruş), ağır (telegrafli, kırıcı), **dodge roll** (i-frame, kısa CD), special (weapon'a göre).
- Vuruş hissi: hitstop ~60ms, knockback, ember partikülleri, ayarlanabilir ekran sarsıntısı.
- **Weapons (slice'ta 2):**
  - **Ember Blade** — hızlı 3'lü zincir; ağır = hamle atılışı; special = radyal kül kesığı (yağı tutuşturur).
  - **Censer Flail** — yavaş, yükünebilir; ağır = AoE kül patlaması; special = yörüngedeki tütsükovan ~1.5sn mermi saptırır.
- Parry slice'ta YOK — ama **"Riposte" cinder'ı** refleks penceresi ekleyebilir (sinerji kapısı; Ashes'teki parry sevgisine selam).

### 4.3 Düşmanlar (slice: 4 tip + 1 boss)
- **Ashen Husk** — yavaş melee sürüsü; temel baskı.
- **Choir Acolyte** — mesafeden "ilahi" mermi atar; yaklaşınca panikleyip kaçar.
- **Grave Tender** — telegraflı (0.6s) şarj hücumu; dar koridorlarda tuzak sever.
- **Pale Warden** (elite) — kalkanlı; kalkan sadece ağır vuruş veya Riposte cinder'ı ile kırılır (Ashes guard'ının saygı duruşu).
- **The Hushed Saint** (boss) — 2 faz; Tide III'te "Total Eclipse" fazı. Sessizlik temalı: çan dalgaları, alan kapatma, koro fısıltıları.

### 4.4 Cinders (relic'ler)
- Etiketli sinerji sistemi: **Pyre / Gloom / Gale / Bone / Void**.
- Örnek sinerji: Pyre ("ağır vuruşlar yakıcı") + Gloom ("yanan düşman 1.5sn korkar") → güçlü ikili.
- Slice: **20 cinder**, 5 etiket, ~6 çapraz sinerji çifti.
- Kaynaklar: oda temizleme, elit, boss, sunak kumarı, hazine.

### 4.5 Eclipse Tide (run olayı)
- Her 2–3 odada tide yükselir (slice'ta 3 kademe).
- Her kademe: ortam kararıır → düşman HP/hasar ↑, AMA yağma kalitesi ↑ ve gizli oda olasılığı ↑.
- **Tide III — Total Eclipse:** boss/gold elit varyantları güçlenir; gökyüzünde tutulma halkası görünür.
- Ambiyans + palet her kademedede değişir (altın → mor → siyah).

### 4.6 Meta (Vigil Hub)
- **Shrine of Ascensions:** kalıcı node'lar (slice: 8) — lamba kapasitesi, shard kazancı, cinder slotu +1, dodge CD, tithes indirimi…
- **Armory:** weapon unlock (slice: Blade açık, Flail 50 shard).
- **Archive:** Ember Pages codex'i (slice: 8 sayfa) — lore + achievement bağlantısı.
- **Key Fragments:** derin katman kilidi (slice: 1 katman; fragment boss düşer).

---

## 5. Art & Audio

### Görsel
- **Prosedürel pixel art** — harici asset yok (ücretsiz + tutarlı mood; Ashes hattının devamı).
- Tile 32×32; oyuncu ~24×32; düşmanlar tipe göre.
- **Palet:** kül `#3a3a42` · kor `#ff7a29` · tutulma altını `#ffd27a` · boşluk moru `#2a1a3a` · kemik `#e8e0d0` · alacakaranlık `#191026`.
- **Dinamik ışık:** lamba yarıçapına bağlı radyal gradyan maske; additive glow; vinyet. Tide ile palet sıcaklığı düşer.
- Font: Press Start 2P (OFL, ücretsiz — repo'ya gömülü).

### Ses
- **Web Audio synth** — dosyasız; Ashes SFX hattının mirası: kılıç süpürmesi, kor çıtırtısı, çan vuruşları, koro fısıltıları.
- Katman ambiyans: rüzgâr + derin drone + nadir çan; Tide kademelerinde drone pitch'i düşer.
- Boss: sessizlik → tekdüze çan → koro katmanı (faz 2'de).

---

## 6. Tech Mimarisi

- **Phaser 3** (MIT) + **Vite** · düz ES modüller (TS yok — hızlı iterasyon, Ashes tarzı). Node 24 / npm 11 ortamda doğrulandı.
- **Scene akışı:** `Boot → Title → Hub → Run → (GameOver|Victory) → Hub`. HUD, Run içine gömülü UI scene.
- **Kayıt:** localStorage `av_save_v1` — versioned şema + **migration pad** (Ashes dersi: v bump = progress silme; dizileri pad'le, versiyonu yükseltme).
- **Build/deploy:** `npm run build` → `docs/` (base `/ashen-vigil/`) → GitHub Pages `main/docs`. Ücretsiz, CI yok.
- **Input:** klavye (WASD/oklar · J/fare hafif · K ağır · Space dodge · Esc pause) + dokunmatik (sanal joystick + 3 buton) — mobil-first, Ashes gibi.
- **Doğrulama kapıları** (html5-game-dev skill'inden):
  1. `vite build` — syntax gate
  2. Browser load + `window.__err` boş kontrolü
  3. `js()` state probe'ları (move/dodge/hit/lamp değerleri)
  4. Screenshot + vision ile sprite/animasyon denetimi (zoom sheet)
  5. Input testi gerçek `PointerEvent`'lerle, insan cadence'de (0.25–0.55s)
  6. Fizik/reachability probe'ları (dash mesafesi, oda geçişleri)

### Dosya yapısı
```
ashen-vigil/
  DESIGN.md            ← bu doküman (yaşayan spec)
  README.md · LICENSE · package.json · vite.config.js · index.html
  docs/                ← build çıktısı (Pages; ilk deploy'da dolar)
  src/
    main.js            ← Phaser boot + scene registry + __err hook
    core/constants.js  ← VIEW, PALETTE, TUNE (tüm tuning tek dosyada)
    scenes/            ← TitleScene, ChamberScene (test odası → RunScene precursor); M2+: Hub, Run
    entities/          ← player.js (Vigil), dummy.js; M2+: enemies/, M3: boss/
    systems/           ← lamp.js (karanlık + ışık + HUD bar); M2+: rooms/loot, M3: tide, M4: cinders
    art/textures.js    ← prosedürel pixel-art texture factory (harici asset yok)
    data/              ← M2+: cinders/weapons/enemies/rooms/lore/ascensions
    audio/             ← M5: synth.js (SFX), ambient.js
    ui/                ← M2+: hud.js, menus.js; touch.js = M1.1 mobil kontroller (sanal joystick + LIGHT/HEAVY/DODGE)
```

---

## 7. Kapsam — Vertical Slice v0.1

**Dahil:** 1 hub · 1 katman (**The Ashen Nave**, 12–15 seeded oda) · 1 boss (The Hushed Saint, 2 faz) · 2 weapon · 4 düşman tipi · 20 cinder · 8 ascension node · 8 codex sayfası · 10 achievement · tam SFX/ambiyans · touch + klavye · Pages deploy.

**Hariç (slice sonrası):** ek katmanlar/biyomlar · >2 weapon · >20 cinder · tam son seçim sahnesi (slice'ta teaser) · daily run · liderlik tablosu · co-op.

---

## 8. Milestones

Ashes ritmi: her milestone = push + canlı sayfa + kullanıcı playtest'i.

- **M0** ✅ — repo, tasarım dokümanı, title scaffold, Pages canlı (2026-12-12)
- **M1** ✅ (2026-12-12) — hareket + dodge + strike feel, lamba ışığı render. Kapı: "feel" onaylandı.
- **M1.1** ✅ (2026-12-12) — mobil: floating sanal joystick (sol yarı) + LIGHT/HEAVY/DODGE edge-triggered dokunuş butonları (sağ), `input.activePointers: 3` çoklu dokunuş, DOM fullscreen butonu (⛶) + landscape lock denemesi, portrait+coarse pointer'da "rotate device" overlay, `touch-action: none` + safe-area. Sürüm 0.1.1-m1.
- **M2a** ✅ (2026-12-12) — RunScene: seeded oda grafiği (12 oda, tek-ekran arena + kapı geçişi; kompozisyon derinlikle ölçeklenir: 2-5 husk, i≥2'de acolyte), Ashen Husk (yakın dövüş sürüsü, contact CD) + Choir Acolyte (menzil hymn mermisi + panik kaçış), lamba=can (hasar → ışık daralır, odalar arası devredilir), lamp oil pickup + düşürme (%22), GameOver 'THE EMBER FADES' + runComplete 'CLEANSED' → Title. Sürüm 0.2.0-m2a. **Dersler:** Phaser group-vs-sprite overlap callback'i arg1 olarak sprite'ı verir (mermisi değil) → mermi isabeti update'te mesafe kontrolü;RAF safety net (main.js): tek kötü kare döngüyü dondurmasın. **Parlaklık geçişi (0.2.1):** darkAlpha 0.90→0.62, lightRadius 170→240, düşük-lamba tabanı 0.45→0.58, brazierRadius 54→88, Husk kor-göz parıltısı (depth 1002, karanlığın üstünde).
- **M2b** ✅ (2026-12-12) — Grave Tender (stalk → 0.6s altın telegraf + glow halkası, yön kilitli → 340px/s düz şarj, tek isabet 14 hasar, telegraf/şarj sırasında vuruş = stagger, şarj duvara bloklanır) + Pale Warden (elite 2.5×, hafif vuruşlar spark'la savurulur, ağır vuruş kalkanı kırar + 24 hasar, 3s açık pencere, 5s sonra kalkan regen, açıkken +%30 hız, soluk aura) + Ember Tithes (oda 3/7/10: sunak, lamba %25'sini sun → %50 şifa 1.5×iade / %50 ember zeal +30% hasar 18s; düşük lambada ret; tek sefer; E tuşu / sunağa dokun) + §4.1 karanlık çift-kenar (lamba <%40 → düşman hasarı +%25). Kompozisyon: i≥4 tender, i≥6 warden. Sürüm 0.3.0-m2b.
- **deneysel · `iso-3d` branch (v0.4.0-iso)** — 1. Yöntem: 2.5D izometrik projeksiyon. Simülasyon top-down world coords'ta kalır, SADECE render world→screen projekte eder (logic sprite'lar görünmez; her varlığın view-mirror imajı + ekstrüde blok duvarlar + grounding shadow). Kullanıcı onayladı ("bu güzel bu dursun"); branch'te bekliyor, main'e merge edilmedi.
- **deneysel · `true-3d` branch (v0.4.0-true3d)** — 2. Yöntem: GERÇEK 3D (Three.js). **main'e merge edildi (2026-12-12) — Pages'te canlı**; iso-3d branch'i beklemeye devam ediyor. Ortografik izometrik kamera (35.26° elevasyon / 45° azimut), ekstrüde kutu duvarlar + sütunlar (z-buffer gerçek oklüzyon), GERÇEK dinamik ışık: Ember Lamp = point light (yarıçap AND yoğunluk lamba canını takip eder — çekirdek fantezi; decay 1.0 oyunsal fall-off, yakın mesafede blow-out yok), meşale/sunak ateş ışıkları + flicker. Simülasyon, AI, dövüş matematiği ve tüm içerik 2D sürümüyle birebir (world px coords; rooms.js/constants.js aynen). Yeni `src3d/` ağacı (art.js saf-canvas doku fabrikası, entities.js billboard mesh + FSM/AI portları, game.js renderer/oda/HUD/girdi, main.js boot); index.html → `/src3d/main.js`; DOM HUD + floating joystick/dokunuş butonları. Bundle 571 kB (three var, Phaser paketlenmiyor). Smoke yeşil: hareket ekran-uzayına map'li, koni isabeti konum-bağımlı (250px=ıska / 30px=10 hasar), tithe (80→90 şifa), warden hafif-blok/ağır-kır (44→20, shielded false), soğuk aura, kapı→oda 2, ölüm overlay + yeniden başlat, err []. Top-down 0.3.0-m2b main geçmişinde duruyor (67244b4) — geri dönüş mümkün. **0.4.1:** parlaklık geçişi — ambient+hemisferik dolgu ışığı, daha açık zemin dokusu, genişleyen meşale/sunak ışıkları ("çok karanlık" geri bildirimine 3D karşılık; vision: %75-85 arena okunur, "acceptable-moody"). **0.4.2:** düşman parıltı geçişi ("parlamalarını arttır" geri bildirimi) — husk göz parıltısı büyütüldü + gövde aurasi, acolyte kemik-maskesi soğuk parıltı, tender kor-gözleri (stalk'ta sönük, tell/charge'da flare), warden aurasi güçlendi, tüm düşmanlarda çok hafif emissive taban (karanlıkta asla saf siyah okunmasınlar).
- **M3** — Eclipse Tide + boss (The Hushed Saint).
- **M4** — cinder'lar + meta hub + ascensions + save + armory.
- **M5** — ses, art polish, achievement'ler, codex, denge → **v0.1 deploy**.

---

## 9. Kararlar — KİLİTLİ (2026-12-12)

1. **Konsept:** ✅ **A · Ashen Vigil** — top-down action roguelite (B/C/D pivot'ları kapandı).
2. **Evren:** ✅ **Yeni dünya · Vespera** — Ashes/Vaelor'dan bağımsız; tema akrabalığı yeterli.
3. **Zorluk:** ✅ **Hades affedici** — sonuçları: bol i-frame'li dodge (0.26s), cömert chain buffer (0.5s), hızlı düşman respawn'ı, anında ölüm/ceza mekanikleri yok; zorluk düşman yoğunluğundan ve Eclipse Tide'dan gelir.
4. **Oyun içi dil:** ✅ **İngilizce** — tüm in-game metin EN (bu doküman TR kalır).
5. **Run uzunluğu:** ✅ **15–25 dk**.

Doküman yaşayan spec — her milestone'da güncellenir.