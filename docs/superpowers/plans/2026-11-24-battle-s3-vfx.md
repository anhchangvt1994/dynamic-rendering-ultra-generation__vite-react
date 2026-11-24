# Battle S3: Hiệu ứng chiêu thức, chỉ số, trạng thái, sân (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay bộ hiệu ứng chấm sáng hiện tại bằng renderer GPU có chất liệu theo hệ, công thức dữ liệu cho 797 chiêu, hiệu ứng ba pha (bắt đầu, duy trì, kết thúc) cho chỉ số, trạng thái, hồi máu và sân đấu, kèm FX Lab, chất lượng tự điều chỉnh và fallback CSS.

**Architecture:**
- Engine thêm các sự kiện chỉ để báo cáo: `volatileEnd`, `boost` cho Swap/Split/Haze, `fieldEnd`.
- `fx/choreo.mjs` dựng beat như hiện tại, có thêm trường mới.
- Lớp **dữ liệu thuần** (`fx/recipes/`, `fx/materials.mjs`, `fx/persistent.mjs`) biến beat thành *job vẽ*. Toàn bộ test bằng `node --test`.
- Lớp **GPU** (`fx/gpu/`) gồm:
  - một WebGL context, một `Stage` vẽ hai pass (dưới và trên) rồi chép sang hai canvas 2D kẹp quanh lớp sprite DOM;
  - các primitive instanced;
  - bloom tự viết.
- React chỉ gắn canvas và đẩy CSS variables lên sprite trong vòng rAF.

**Tech Stack:**
- `three@0.187.0` (đã có, không thêm phụ thuộc runtime).
- `sharp` (đã có, chỉ dùng lúc build atlas).
- `node --test`.
- Puppeteer, cùng QA `.superpowers/qa/battle-check.mjs`.
- `ffmpeg` (máy dev) để quay video cổng mỹ thuật.

**Spec:** `docs/superpowers/specs/2026-11-24-battle-s3-vfx-design.md` (§ trong plan trỏ về spec này).

## Global Constraints

- Engine không đổi luật. Chỉ thêm sự kiện báo cáo, có test.
- **Một WebGL context** cho cả trận. Hai pass (dưới/trên) chép sang 2 canvas 2D. Mức Thấp gộp còn một canvas trên, bỏ decal (spec §10.1).
- **Ngân sách hiệu năng:**
  - 60fps khi phát lượt trên điện thoại tầm trung;
  - JS mỗi khung ≤ 4ms;
  - cảnh ≤ 12 draw call, hậu kỳ ≤ 8 pass ở mức Cao;
  - ≤ 4000 hạt sống;
  - DPR tối đa 2;
  - texture tổng ≤ 48MB, atlas ≤ 1,5MB;
  - JS thêm của trang battle ≤ 120KB gzip.
- **Ba mức chất lượng:**

  | Mức | Hậu kỳ | Hạt | Decal | Hiệu ứng duy trì |
  |---|---|---|---|---|
  | Cao | Có | 100% | Có | Có |
  | Vừa | Không bloom | 60% | Có | Có |
  | Thấp | Không | 30% | Không | Chỉ biểu tượng |

  Hạ mức khi khung hình trung bình 2s vượt 20ms. Nâng mức khi dưới 12ms trong 10s. Mức ép tay lưu `localStorage` key `pokedex:fx-quality`.
- **Nhịp chiêu:**

  | Pha | Thời lượng |
  |---|---|
  | Gồng | 0,15–0,25s (hạng S tối đa 0,45s) |
  | Bung | 0,1s |
  | Bay | 0,2–0,5s |
  | Va chạm | 0,25–0,5s |
  | Dư âm | 0,3–0,8s, không chặn nhịp |

- **Khựng hình và camera:**
  - Khựng: chí mạng 140ms, siêu hiệu quả 100ms.
  - Rung tối đa 6px theo % HP mất.
  - Zoom ≤ 4%, chỉ hạng S, không zoom khi màn ≤ 480px rộng.
  - Slow-mo chỉ khi chí mạng (120ms) và đòn hạ gục cuối trận.
- **An toàn ánh sáng:** loé toàn màn hình ≤ 3 lần/giây, không loé trắng toàn màn hình.
- **`timeScale`:**
  - ×1, ×2: phát đủ.
  - ×4: bỏ pha gồng, chỉ giữ va chạm và số.
- **Reduced-motion:**
  - Bỏ rung, zoom, slow-mo, loé.
  - Giữ va chạm tĩnh 200ms, số chỉ hiện (không bay), decal, màu và biểu tượng trạng thái tĩnh.
- **Hiệu ứng duy trì:**
  - Tối đa 2 trạng thái mỗi Pokémon, ưu tiên: đóng băng > ngủ > tê liệt > bỏng > độc > rối loạn > khác.
  - Tối đa 3 biểu tượng chỉ số, phần dư gộp "+n".
- **Decal:** tối đa 1 mỗi ô, decal mới thay decal cũ, sống đến hết lượt kế tiếp rồi mờ dần.
- **Số nổi:**
  - Cỡ chữ theo % HP: < 10% nhỏ, 10–40% vừa, > 40% to.
  - Sống 0,9s. Chồng nhiều số thì xếp tầng.
  - Số là DOM overlay.
- **Hai nguồn thời gian:**
  - Hiệu ứng chiêu và số theo `player.time()`.
  - Hiệu ứng duy trì theo `performance.now()`.
- **Nguồn:** nguồn chung chung (`{kind:'move', id:'boost'}`, hoặc id không phải chiêu, ability, item, trạng thái, sân, thời tiết cụ thể) bị coi là thiếu nguồn.
- **Kích thước màn hình kiểm tra:** 320×640, 390×844, 768×1024, 1280×800, 1440×900. CLS 0. Không cuộn ngang. Lớp hiệu ứng `pointer-events: none`.
- **Bản quyền:** không dùng tài sản của Game Freak hoặc Nintendo. Mọi texture sinh thủ tục.
- Hằng số và tên sự kiện dùng chung phải export thành constant. Chữ tiếng Việt, tên chiêu giữ tiếng Anh.
- **Commit:** chỉ commit khi người dùng cho phép. Không commit `server/dist`. Không push.
- **Lệnh kiểm thử toàn bộ:**
  - `cd src/pages/BattlePage && node --test data/*.test.mjs engine/*.test.mjs ai/*.test.mjs ui/*.test.mjs fx/*.test.mjs fx/**/*.test.mjs session/*.test.mjs *.test.mjs`
  - `npx tsc --noEmit -p .` ở thư mục gốc.
  - `S2CHECK=1 node .superpowers/qa/battle-check.mjs`.

## Review Focus

1. **Bỏ qua lượt giữa chừng:** mọi hạt, vệt, số, camera dở dang biến mất ngay. Decal và hiệu ứng duy trì nhảy tới trạng thái cuối, không lưu lại hiệu ứng mồ côi. → Task 6.
2. **Mất WebGL context giữa trận** (`webglcontextlost`): trận chạy tiếp bằng fallback CSS. Khi context phục hồi thì renderer dựng lại, không rò rỉ. → Task 14.
3. **Pokémon gục hoặc bị thay khi đang có hiệu ứng duy trì và decal:** hiệu ứng duy trì của nó tắt. Con vào thay không thừa hưởng. → Task 10.
4. **Rời trang khi đang phát lượt:** không còn rAF, geometry, texture, listener nào sống (test đếm `renderer.info` trong Lab). → Task 3.
5. **2v2 với 4 Pokémon cùng có trạng thái, chỉ số và sân dày đặc:** giữ ngân sách hạt và draw call, hiệu ứng duy trì không che thanh HP. → Task 15.

---

## Giai đoạn 1: Nền tảng tới cổng mỹ thuật

### Task 1: Engine — sự kiện báo cáo và sửa nguồn chung

**Files:**
- Modify:
  - `src/pages/BattlePage/engine/effects.mjs`
  - `engine/special-status.mjs`: Power/Guard/Heart/Speed Swap, Power/Guard Split, Topsy-Turvy, Haze, Psych Up.
  - `engine/move.mjs`: Psych Up `boost` trong `copyBoosts`.
  - `engine/residual.mjs`
  - `engine/lingering.mjs`
  - `engine/items.mjs`
  - `engine/field.mjs`
  - `fx/choreo.mjs`: thêm `volatileEnd`, `fieldEnd` vào `HANDLED`.
- Create: `engine/volatileEnd.test.mjs`
- Modify test: `engine/source.test.mjs`

**Interfaces:**
- Produces:
  - Hằng số `VOLATILE_TRACKED`, export từ `engine/effects.mjs`, gồm: `confusion, trap, leechseed, taunt, encore, disable, torment, healblock, embargo, substitute, aquaring, ingrain, nightmare, curse, perishsong, yawn, magnetrise, telekinesis, focusenergy, flinch`.
  - `endVolatile(c, name, events, source?)`, export từ `effects.mjs`:
    - xoá `c.volatile[key]`;
    - phát `{ t: 'volatileEnd', uid, name, source }`.
    - Mọi chỗ đang `delete c.volatile.X` mà X có trong `VOLATILE_TRACKED` phải gọi hàm này.
    - Các sự kiện `cure` hiện có cho `confusion`, `flinch`, `substitute` được giữ nguyên **và** phát thêm `volatileEnd`.
  - `{ t: 'fieldEnd', name, side? }` đi kèm (không thay thế) mọi `field on:false`, `weatherEnd`, `terrainEnd`. `name` lấy theo key của `fieldEffects` (S2).
  - Swap, Split, Topsy-Turvy, Haze phát một `boost` cho mỗi chỉ số đổi trên mỗi Pokémon, có `factor` và `source: {kind:'move', id}`.
  - `isSpecificSource(src): boolean`, export từ `engine/source.mjs`.

- [ ] **Step 1: Viết test thất bại** (`engine/volatileEnd.test.mjs`)

```js
test('every tracked volatile ends with a volatileEnd event', () => { /* với mỗi name trong VOLATILE_TRACKED có cách đặt được: đặt bằng chiêu/hook, chạy tới khi hết; assert has(ev,'volatileEnd',{uid,name}) */ })
test('Taunt, Encore and Disable expiring emit volatileEnd', () => {})
test('Power Swap, Heart Swap, Topsy-Turvy and Haze emit one boost per changed stat with factor and source', () => {})
test('weather, terrain, trick room, screens, tailwind and hazards removed by Defog/Rapid Spin all emit fieldEnd', () => {})
```

Trong `source.test.mjs` thêm: `'no event uses a generic source'`, chạy cùng vòng quét 797 chiêu hiện có, assert `isSpecificSource(e.source)` cho mọi `heal`, `damage` (gián tiếp), `boost`, `status`, `cure`, `volatileEnd`.

- [ ] **Step 2: Chạy, xác nhận fail**

Run: `node --test src/pages/BattlePage/engine/volatileEnd.test.mjs src/pages/BattlePage/engine/source.test.mjs`
Expected: FAIL (`endVolatile` chưa có; quét nguồn liệt kê `swords-dance`/`psych-up` có `{kind:'move',id:'boost'}`)

- [ ] **Step 3: Cài đặt.** Nguồn của `applyBoosts` lấy theo thứ tự: tham số `source`, rồi `currentSource()`; bỏ fallback `src('move','boost')`.

- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ, xác nhận pass**

- [ ] **Step 5: Commit** `feat(battle): S3 report volatile/field ends and stat swaps`

---

### Task 2: Chất liệu, chỉ số, hằng số nhịp (dữ liệu thuần)

**Files:**
- Create: `fx/materials.mjs`, `fx/stats.mjs`, `fx/timing.mjs`, và test của từng file.

**Interfaces:**
- Produces:
  - `MATERIALS[type]` cho 18 hệ: `{ color, accent, particle, trail, decal, motion, glow }`. Giá trị theo bảng spec §5.1.
    - `particle ∈ PARTICLE_KINDS`, `trail ∈ TRAIL_KINDS`, `decal ∈ DECAL_KINDS | null`, `motion ∈ MOTIONS`.
    - Các danh sách kind là constant export.
  - `materialFor(type, arena): Material`: điều chỉnh độ sáng/bão hoà theo `arena.surface` (night, cave, water) để tương phản với nền ≥ 3:1. Dùng hàm `contrast(a, b)` có sẵn trong file.
  - `STAT_STYLE[stat] = { color, icon }` cho `atk, def, spa, spd, spe, acc, eva`, theo spec §5.4.
  - `TIMING = { anticipation: [0.15, 0.25], heroAnticipation: 0.45, release: 0.1, travel: [0.2, 0.5], impact: [0.25, 0.5], after: [0.3, 0.8], critStop: 0.14, superStop: 0.1, critSlowmo: 0.12, maxShakePx: 6, maxZoom: 0.04, zoomMinWidth: 481, flashPerSecond: 3 }`.
  - `shakeFor(pctLost): number`, tuyến tính tới `maxShakePx` ở 50% HP.
  - `numberSize(pct): 'sm'|'md'|'lg'`.

- [ ] **Step 1: Viết test thất bại**

```js
test('18 types, every field set, no two types share more than one of particle/trail/decal/motion', () => {})
test('materialFor keeps ≥3:1 contrast against every arena background', () => { /* duyệt ARENAS × 18 hệ */ })
test('seven stats each have a distinct color and icon', () => {})
test('numberSize: 9% sm, 10% md, 40% md, 41% lg; shakeFor(50) === 6, shakeFor(0) === 0', () => {})
```

- [ ] **Step 2: Chạy, xác nhận fail** (`Cannot find module`)
- [ ] **Step 3: Cài đặt**
- [ ] **Step 4: Chạy, xác nhận pass**
- [ ] **Step 5: Commit**

---

### Task 3: Stage GPU — một context, hai pass, hai canvas, vòng đời

**Files:**
- Create:
  - `fx/gpu/stage.mjs`: lớp `Stage` thuần JS, nhận `THREE` qua tham số để test được bằng stub.
  - `fx/gpu/stage.test.mjs`
  - `ui/FxStage.tsx`: gắn hai canvas.
- Modify:
  - `ui/GameSheet.tsx`: thay `<AttackFx>` bằng `<FxStage>`. `FxCanvas` (không khí arena, pixelfx) giữ tới Task 13.
  - `ui/Field.tsx`: chèn canvas dưới vào trong `.bt-field`, nằm trước các `.bt-cell` sprite.
  - `styles.tsx`: `.bt-fx-under` có z-index thấp hơn `.bt-mon`; `.bt-fx-over` cao hơn; cả hai `pointer-events: none`.

**Interfaces:**
- Produces:
  - `createStage({ THREE, gl, under: HTMLCanvasElement, over: HTMLCanvasElement | null, dpr, quality })` → `{ resize(w,h), frame(jobs: DrawJob[], tBeat, tWall), setQuality(q), dispose(), info(): { calls, particles, textures, geometries } }`.
  - `DrawJob = { layer: 'under'|'over', primitive: string, params: object, t0: number, t1: number, clock: 'beat'|'wall' }`.
  - Stage giữ một registry primitive: `registerPrimitive(name, factory)`, với `factory(THREE, stage)` trả về `{ draw(jobs, t), dispose() }`.
  - Mức `low`: `over` nhận cả hai pass, `under` ẩn đi.

- [ ] **Step 1: Viết test thất bại** (stub THREE/WebGL bằng đối tượng đếm lời gọi)

```js
test('one renderer for both layers; under and over are drawn and copied each frame', () => {})
test('low quality draws one pass onto the over canvas and hides the under canvas', () => {})
test('dispose releases every primitive, geometry and texture it created and stops further frames', () => {})
test('jobs on the beat clock and on the wall clock read their own time', () => {})
```

- [ ] **Step 2: Chạy, xác nhận fail**
- [ ] **Step 3: Cài đặt `stage.mjs` và `FxStage.tsx`.**
  - `FxStage` tạo `WebGLRenderer` một lần (`preserveDrawingBuffer: false`, `alpha: true`), dùng `OffscreenCanvas` nếu có.
  - Ghi CSS variables sprite bằng `element.style.setProperty` trong rAF, không dùng React state.
  - Lắng nghe `webglcontextlost`/`restored` (xử lý ở Task 14).
- [ ] **Step 4:** Chạy test + `tsc`. Chạy `S2CHECK=1 node .superpowers/qa/battle-check.mjs` (vẫn 61/61).
- [ ] **Step 5: Commit**

---

### Task 4: Atlas texture thủ tục

**Files:**
- Create:
  - `scripts/pokemon-battle/build-fx-atlas.mjs`: dùng `sharp`, sinh noise và hình dạng.
  - `src/assets/static/fx/atlas.webp`, `src/assets/static/fx/atlas.json`
  - `fx/gpu/atlas.mjs`, `fx/gpu/atlas.test.mjs`

**Interfaces:**
- Produces:
  - `atlas.json = { size, frames: { [name]: { x, y, w, h, cols?, rows?, count? } } }`.
  - Frame bắt buộc:
    - hạt: `flame`, `ember`, `smoke`, `splash`, `droplet`, `bubble`, `leaf`, `petal`, `shard`, `spark`, `dust`, `feather`, `star`, `glint`, `skull`, `rune`;
    - flipbook: `fire-loop` (4×4), `smoke-puff` (4×4), `explode` (4×4), `water-burst` (4×4);
    - decal: `scorch`, `frost`, `crack`, `puddle`, `web`, `grass`, `rune-floor`;
    - biểu tượng 7 chỉ số; biểu tượng chevron;
    - biểu tượng trạng thái `zzz`, `bolt`, `bubble-p`, `chain`, `spiral`.
  - `loadAtlas(THREE, url) → Promise<{ texture, uv(name, frame?) }>`.
  - `scripts/pokemon-battle/build-fx-atlas.mjs` chạy lại được, kết quả tất định theo seed.

- [ ] **Step 1: Viết test thất bại:** `'atlas.json lists every required frame inside the image bounds'`, `'atlas.webp ≤ 1.5 MB'`, `'two builds with the same seed are byte-identical'`.
- [ ] **Step 2: Chạy, xác nhận fail**
- [ ] **Step 3: Cài đặt script, chạy `node scripts/pokemon-battle/build-fx-atlas.mjs`.** Mở ảnh `atlas.webp` để soát hình bằng mắt.
- [ ] **Step 4: Chạy, xác nhận pass**
- [ ] **Step 5: Commit**

---

### Task 5: Primitive GPU và bloom

**Files:**
- Create: `fx/gpu/particles.mjs`, `ribbon.mjs`, `beam.mjs`, `bolt.mjs`, `shards.mjs`, `flipbook.mjs`, `glyph.mjs`, `decal.mjs`, `post.mjs` (bloom 4 mip + méo + composite), và `fx/gpu/primitives.test.mjs`.
- Move: shader hạt và volume từ `ui/AttackFx.tsx` + `fx/volumes.mjs` sang `particles.mjs`. Xoá `ui/AttackFx.tsx` khi không còn ai gọi.

**Interfaces:**
- Consumes: `Stage.registerPrimitive` (Task 3), `loadAtlas` (Task 4).
- Produces (mỗi primitive nhận `params` dạng plain object; phần hình học là hàm thuần export để test):

  | Primitive | Hàm hình học thuần | Params |
  |---|---|---|
  | `particles` | — | `{ count, frame, color, accent, from, to, spread, speed, gravity, drag, size:[a,b], life:[a,b], stretch, additive, seed }` |
  | `ribbon` | `ribbonPoints(path, t, width)` | `{ path: 'line'\|'arc'\|'spiral'\|'wave', from, to, width, frame, color, scroll }` |
  | `beam` | — | `{ from, to, core, shell, color, noise, width }` |
  | `bolt` | `boltSegments(from, to, seed, depth)` → segment list, có phân nhánh | `{ from, to, branches, color, flicker, seed }` |
  | `shards` | — | `{ kind: 'ice'\|'rock'\|'metal'\|'glass', count, at, burst, gravity, seed }` (mesh instanced) |
  | `flipbook` | — | `{ frame, at, size, fps, color }` |
  | `glyph` | — | `{ frame, at, radius, spin, color, rings }` |
  | `decal` | — | `{ frame, cell, color, age }` (sống theo đồng hồ wall) |
  | `post` | — | `{ bloom: { threshold, strength }, shock: [{ at, r, t }], heat: [{ at, r }] }` |

- [ ] **Step 1: Viết test thất bại** (hàm thuần + đếm draw call qua stub)

```js
test('boltSegments: connected from start to end, branches stay within 30% of the main length, same seed same bolt', () => {})
test('ribbonPoints: width tapers to 0 at the tail; arc stays within the from-to bounding box plus 40%', () => {})
test('each primitive draws in one call however many jobs it holds', () => {})
test('the post chain uses ≤ 8 passes at high, 0 bloom passes at medium, no passes at low', () => {})
```

- [ ] **Step 2: Chạy, xác nhận fail**
- [ ] **Step 3: Cài đặt.** Bloom tự viết theo kiểu dual-filter: 4 lần downsample, 4 lần upsample; pass cuối gộp với méo và composite.
- [ ] **Step 4: Chạy test + `tsc`**
- [ ] **Step 5: Commit**

---

### Task 6: Công thức chiêu và trình dịch beat thành job

**Files:**
- Create:
  - `fx/recipes/schema.mjs`, `fx/recipes/archetypes.mjs`, `fx/recipes/index.mjs`, `fx/recipes/recipes.test.mjs`
  - `fx/compile.mjs`, `fx/compile.test.mjs`
- Modify:
  - `fx/choreo.mjs`: beat va chạm thêm `pct` (% HP mất của mục tiêu), `hit` / `hits` (đa đòn), `pierce`, `shield`, `superEffective`, `resisted`, `immune`, `cell` (ô mục tiêu), `tiles` (các ô bị chiêu vùng).
  - `fx/player.mjs`: thêm `timeScale`. Khi ×4 thì `reducedBeats`-like lọc bỏ `cast`.

**Interfaces:**
- Consumes: `MATERIALS`, `TIMING` (Task 2), `DrawJob` (Task 3).
- Produces:
  - `Recipe = { id, tier: 'S'|'A'|'B', archetype, material, timing: { anticipation, travel, impact }, tracks: Track[], camera?: { zoom?, shake?, slowmo? }, decal?: string, tileFx?: 'telegraph'|null }`.
  - `Track = { phase: 'cast'|'travel'|'impact'|'after', primitive, at: number /* 0..1 trong pha */, dur: number, params: object }`.
  - `ARCHETYPES`: đúng 24 tên, theo spec §5.3:

    ```
    projectile, beam, lightning, barrage, lob, homing,
    rush, slash, bite, punch, slam,
    burst, quake, sweep, rain, storm,
    drain, swap,
    power-up, dance, shield, heal, terrain, weather
    ```

    `archetypeRecipe(name, material, move) → Recipe`.
  - `recipeFor(moveId) → Recipe`: tra hạng S trước (`fx/recipes/hero/*.mjs`), sau đó sinh từ kiểu đòn.
  - `compile(beats, ctx: { positions, locate, arena, quality, reduced, timeScale, width }) → { jobs: DrawJob[], camera: CameraTrack[], numbers: FloatingNumber[], spriteFx: SpriteFxTrack[] }`.
    - `CameraTrack = { t0, t1, shake?, zoom?, slowmo?, flash?: { at, color, area } }`.
    - `FloatingNumber = { t0, uid, text, tone, size, source? }`.
    - `SpriteFxTrack = { uid, t0, t1, tint?, scale?, offset?, afterimage? }`.
  - Áp các luật trong Global Constraints: reduced-motion, giới hạn loé, `timeScale` ×4, zoom chỉ hạng S và chỉ khi `width ≥ 481`.

- [ ] **Step 1: Viết test thất bại**

```js
test('every one of the 797 moves resolves to a recipe whose primitives are registered', () => {})
test('signatures stay unique: no two moves share archetype+material+param signature', () => {})
test('a melee move uses rush/slash/bite/punch/slam; a line move travels along its lane; an area move telegraphs its tiles first', () => {})
test('a dodged shot flies past the empty cell and leaves an afterimage at the old cell', () => {})
test('a pierced shot shrinks by the pierce share and reaches the one behind', () => {})
test('a crit gets 140 ms stop, 120 ms slow-mo and an impact frame; super-effective 100 ms stop and a type-coloured border', () => {})
test('reduced motion: no shake, zoom, slowmo or flash; impacts last 200 ms; numbers do not move', () => {})
test('no more than 3 full-screen flashes in any 1-second window over a 4-Pokémon turn', () => {})
test('timeScale 4 drops anticipation; timeScale 2 keeps every phase', () => {})
test('skipping to the end leaves no beat-clock job alive; decals and persistents jump to their end state', () => {}) // Review Focus 1
```

- [ ] **Step 2: Chạy, xác nhận fail**
- [ ] **Step 3: Cài đặt.** `recipeFor` tái dùng luật từ khoá và hệ của `fx/moveVisuals.mjs` để chọn kiểu đòn. Giữ `buildCatalog` để test chữ ký.
- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ**
- [ ] **Step 5: Commit**

---

### Task 7: Chỉ số, hồi máu, số nổi (dữ liệu và vẽ)

**Files:**
- Create: `fx/statFx.mjs`, `fx/statFx.test.mjs`, `ui/FloatingNumbers.tsx`
- Modify:
  - `fx/compile.mjs`: beat `boost`, `heal`, `tick` (sát thương gián tiếp) được dịch thành job qua `statFx`.
  - `ui/FxStage.tsx`: gắn `FloatingNumbers`.

**Interfaces:**
- Consumes: `STAT_STYLE`, `numberSize` (Task 2), `sourceLabel` (`fx/sourceLabel.mjs`).
- Produces:
  - `boostJobs(beat) → DrawJob[]`:
    - tăng: chevron bay lên, số chevron bằng `min(3, |stages|)`, đóng dấu biểu tượng, loé màu chỉ số;
    - giảm: chevron gãy rơi, khử màu ngắn, biểu tượng nứt.
  - `swapJobs(beatsOfSameAct) → DrawJob[]`: biểu tượng bay từ con này sang con kia cho các boost cùng `source` swap; tan thành khói cho Haze, Clear Smog.
  - `healJobs(beat)`: hạt theo nguồn, bảng:

    | Nguồn | Hạt |
    |---|---|
    | `grassy` | `leaf` |
    | `aquaring` | `droplet` |
    | `wish` | `star` |
    | `leftovers` | `crumb` |
    | `*berry` | `berry` |
    | `drain` | ribbon từ mục tiêu về |
    | mặc định | `glint` |

    Sau đó HP tween 300ms.
  - `tickJobs(beat)`: hiệu ứng nhỏ theo nguồn (`stealthrock` đá, `sand` cát, `recoil` giật ngược, `brn` lửa, `psn` bong bóng).
  - `numbersOf(beats) → FloatingNumber[]`:
    - sát thương gián tiếp: nhãn nguồn, cỡ nhỏ hơn 1 bậc;
    - chồng số trên cùng uid trong 0,3s: xếp tầng 18px.
  - `<FloatingNumbers numbers clock reduced />`: DOM, `aria-hidden`; đọc màn hình đã có nhật ký trận.

- [ ] **Step 1: Viết test thất bại**

```js
test('a +2 attack boost gives 2 rising chevrons in the attack colour and a stamped sword icon', () => {})
test('a −1 defence drop gives a falling broken chevron and a crack', () => {})
test('Power Swap: icons fly from one Pokémon to the other; Haze: icons vanish in smoke', () => {})
test('Grassy Terrain heal uses leaves, Aqua Ring droplets, Leftovers crumbs; HP tweens over 300 ms', () => {})
test('three numbers on one Pokémon within 0.3 s are stacked 18 px apart, never overlapping', () => {})
test('indirect damage numbers are one size smaller and carry the source label', () => {})
```

- [ ] **Step 2–4:** fail → cài đặt → pass, kèm `tsc`.
- [ ] **Step 5: Commit**

---

### Task 8: Hiệu ứng duy trì — trạng thái, vòng chỉ số, sân (dữ liệu)

**Files:**
- Create: `fx/persistent.mjs`, `fx/persistent.test.mjs`

**Interfaces:**
- Consumes:
  - sự kiện từ Task 1 (`volatileEnd`, `fieldEnd`, `status`, `cure`, `boost`, `field`, `weather`, `terrain`, `faint`, `switchIn`);
  - `display` snapshot hiện có.
- Produces:
  - `persistentState(display, field) → { mons: { [uid]: { statuses: string[] /* đã lọc tối đa 2 theo ưu tiên */, stats: { stat, stages }[] /* tối đa 3 + more */, more: number } }, field: FieldFx[] }`.
  - `transitions(beats) → { t, uid?, field?, kind: 'start'|'trigger'|'end', what }[]`: các thời điểm bắt đầu, kích hoạt, kết thúc phát theo beat.
  - `persistentJobs(state, transitions, quality, reduced) → DrawJob[]` với `clock: 'wall'`, theo bảng spec §5.6 và §5.8.
    - Mỗi `what` có `start`, `loop`, `end`.
    - Mức Thấp hoặc reduced-motion: `loop` chỉ còn tô màu tĩnh và biểu tượng.

- [ ] **Step 1: Viết test thất bại**

```js
test('every major status, every VOLATILE_TRACKED name, every field effect has start, loop and end', () => {})
test('at most 2 statuses per Pokémon, by the priority freeze > sleep > paralysis > burn > poison > confusion > other', () => {})
test('at most 3 stat icons; the rest is counted in more', () => {})
test('a fainted or switched-out Pokémon keeps none of its persistents; the newcomer starts clean', () => {}) // Review Focus 3
test('at ±6 the stat ring gets the crown / chain variant', () => {})
test('reduced motion and low quality turn loops into static tint + icon', () => {})
```

- [ ] **Step 2–4:** fail → cài đặt → pass.
- [ ] **Step 5: Commit**

---

### Task 9: FX Lab tối thiểu (để quay video cổng)

**Files:**
- Create:
  - `src/pages/BattlePage/lab/FxLab.tsx`, `lab/scenarios.mjs`, `lab/scenarios.test.mjs`
  - `.superpowers/qa/fx-lab-record.mjs`: puppeteer chụp từng khung → `ffmpeg` ghép MP4.
- Modify: `src/app/router/index.tsx`: route `doi-khang/fx-lab`, chỉ đăng ký khi `import.meta.env.DEV`.

**Interfaces:**
- Consumes: `compile`, `Stage`, `persistentJobs`, `FloatingNumbers`.
- Produces:
  - `scenario(kind: 'move'|'status'|'stat'|'heal'|'field', id, opts: { mode, outcome: 'hit'|'miss'|'dodge'|'crit'|'super'|'pierce'|'protect'|'immune', side: 0|1 }) → { state, events }`.
    - Dựng trận thật bằng engine (`duel` + ép kết quả bằng seed tìm sẵn), để Lab phát đúng beat như trong trận thật.
  - Lab điều khiển qua query string: `?kind=&id=&outcome=&side=&t=&speed=&quality=&reduced=`.
    - `t` đặt đồng hồ tĩnh để chụp từng khung.
  - Script quay: `node .superpowers/qa/fx-lab-record.mjs <kind> <id> [outcome]` → `.superpowers/qa/fx/<id>-<w>.mp4` ở 320×640 và 1280×800, 60fps.

- [ ] **Step 1: Viết test thất bại:** `'scenario produces the requested outcome for each of the 8 gate moves'`, `'scenario covers every status/stat/field id used by the gate'`.
- [ ] **Step 2–4:** fail → cài đặt → pass. Mở `/doi-khang/fx-lab?kind=move&id=flamethrower` bằng tay, xác nhận phát được.
- [ ] **Step 5: Commit**

---

### Task 10: Công thức cổng mỹ thuật và quay video

**Files:**
- Create:
  - `fx/recipes/hero/flamethrower.mjs`, `thunderbolt.mjs`, `surf.mjs`, `earthquake.mjs`, `psychic.mjs`, `shadow-ball.mjs`, `close-combat.mjs`, `ice-beam.mjs`
  - `fx/recipes/hero/hero.test.mjs`
- Modify: `fx/persistent.mjs` (chi tiết `brn`, `frz`, `par`, `rain`, `grassy`); `fx/statFx.mjs`

**Interfaces:**
- Consumes: mọi thứ ở Task 2–9.
- Produces:
  - 8 công thức hạng S theo nhịp và chất liệu spec §5.1:
    - Flamethrower: dòng lửa ribbon + flipbook `fire-loop` dọc làn, tàn lửa, decal `scorch`, méo nhiệt.
    - Thunderbolt: tia sét phân nhánh từ trên xuống, chạy theo đường lưới tới mục tiêu, decal cháy sém.
    - Surf: sóng ribbon quét cả sân đối thủ (telegraph ô), bọt, decal `puddle`.
    - Earthquake: rung đất telegraph toàn sân, ô nứt (decal `crack`), đá văng (shards `rock`), rung 6px.
    - Psychic: vòng rune quanh mục tiêu, gợn méo không gian, mục tiêu bị nhấc nhẹ rồi thả.
    - Shadow Ball: quả cầu khói tím xoáy có mắt mờ, đạn đuổi, nổ thành khói bay ngược.
    - Close Combat: lao cận chiến với afterimage, chuỗi 4 đấm nhỏ + 1 đòn chốt, sóng chấn.
    - Ice Beam: tia lõi trắng vỏ xanh, mục tiêu phủ sương, mảnh băng, decal `frost`.
  - Hiệu ứng chỉ số đầy đủ (tăng, giảm, duy trì cho 7 chỉ số), hồi máu, `brn`/`frz`/`par` (bắt đầu, duy trì, kết thúc), `rain`/`grassy` (bắt đầu, duy trì, kết thúc), tất cả ở chất lượng cuối cùng.

- [ ] **Step 1: Viết test thất bại:** `'each gate recipe is tier S, uses its material, hits its timing windows and stays within the particle budget'`.
- [ ] **Step 2–4:** fail → cài đặt → pass.
- [ ] **Step 5: Quay video**:

```bash
for m in flamethrower thunderbolt surf earthquake psychic shadow-ball close-combat ice-beam; do node .superpowers/qa/fx-lab-record.mjs move $m hit; done
node .superpowers/qa/fx-lab-record.mjs move flamethrower crit
node .superpowers/qa/fx-lab-record.mjs stat all; node .superpowers/qa/fx-lab-record.mjs heal grassy
for s in brn frz par; do node .superpowers/qa/fx-lab-record.mjs status $s; done
for f in rain grassy; do node .superpowers/qa/fx-lab-record.mjs field $f; done
```

  Tự xem lại từng video trước khi gửi (chụp 3 khung mỗi video để soát). Gửi người dùng danh sách file `.superpowers/qa/fx/*.mp4`.

- [ ] **Step 6: CỔNG MỸ THUẬT — DỪNG, chờ người dùng duyệt.** Ghi các yêu cầu chỉnh sửa vào ledger, sửa rồi quay lại. Chỉ đi tiếp khi người dùng nói "duyệt". (Đây là điểm dừng bắt buộc của spec §8, không phải check-in.)
- [ ] **Step 7: Commit**

---

## Giai đoạn 2: Sau cổng — hàng loạt, hoàn thiện, QA

### Task 11: 18 chất liệu × 24 kiểu đòn, hạng A và B

**Files:**
- Modify: `fx/recipes/archetypes.mjs`, `fx/recipes/index.mjs`
- Create: `fx/recipes/coverage.test.mjs`; `.superpowers/qa/fx-lab-sweep.mjs` (chụp lưới ảnh: mỗi hệ một trang, mỗi chiêu 3 khung cast/travel/impact)

**Interfaces:**
- Consumes: hướng đã duyệt ở cổng (ledger), `MATERIALS`.
- Produces:
  - Mọi kiểu đòn được tham số hoá đủ 18 chất liệu.
  - Chiêu trạng thái (hạng B) lấy công thức theo `previewMove(...).effects` (S2) cộng `supportImpact` hiện có:

    | Hiệu ứng | Kiểu đòn |
    |---|---|
    | `boost` | `power-up` |
    | `heal` | `heal` |
    | khiên (`protect`/`screens`) | `shield` |
    | `weather` | `weather` |
    | `terrain` | `terrain` |
    | `status` | đạn nhỏ theo hệ |

- [ ] **Step 1: Viết test thất bại**

```js
test('every archetype renders with every material inside the particle and draw-call budgets', () => {})
test('a status move picks the archetype of the effect it really has', () => {})
test('two different types never share the same material set', () => {})
```

- [ ] **Step 2–4:** fail → cài đặt → pass.
- [ ] **Step 5: Soát hình.** Chạy `node .superpowers/qa/fx-lab-sweep.mjs`, mở 18 trang lưới ảnh, ghi và sửa mọi chiêu xấu hoặc trùng nhau.
- [ ] **Step 6: Commit**

---

### Task 12: Hạng S còn lại

**Files:**
- Create:
  - `scripts/pokemon-battle/hero-list.mjs`: in ra danh sách ~100 chiêu. Tiêu chí theo spec §11: chiêu của đội canon, cộng chiêu cờ hiệu mỗi hệ, cộng 30 chiêu xuất hiện nhiều nhất trong bộ chiêu dựng sẵn của loài tiến hoá cuối.
  - `fx/recipes/hero/<id>.mjs` cho từng chiêu.
- Modify: `fx/recipes/hero/hero.test.mjs`

**Interfaces:**
- Produces: `HERO_IDS`, export từ `fx/recipes/hero/index.mjs`. Nạp lười theo các chiêu có trong hai đội, ở màn "Đang chuẩn bị trận đấu…" (`ui/FxStage` gọi `preloadRecipes(moveIds)`).

- [ ] **Step 1: Viết test thất bại:** `'every id in hero-list output has a hero recipe of tier S'`, `'preloadRecipes loads only the hero recipes of the moves present'`.
- [ ] **Step 2–4:** fail → cài đặt → pass. Soát bằng `fx-lab-sweep.mjs --hero`.
- [ ] **Step 5: Commit**

---

### Task 13: Trạng thái, sân, bẫy đầy đủ; gỡ pixelfx; thời tiết và không khí arena

**Files:**
- Modify:
  - `fx/persistent.mjs`: mọi mục trong bảng spec §5.6 và §5.8.
  - `ui/Field.tsx`: dải `bt-fieldfx` dùng icon đồ hoạ, vòng đếm lượt, nhấp nháy ở lượt cuối.
  - `ui/GameSheet.tsx`: bỏ `FxCanvas`.
  - Không khí arena chuyển vào `persistentJobs`, kind `ambient`, cường độ thấp hơn thời tiết.
- Delete:
  - `ui/FxCanvas.tsx`, `fx/pixel.mjs`, `fx/registry.mjs`, `fx/vendor/pixelfx/`, `scripts/pokemon-battle/vendor-pixelfx.mjs`, `arena/weatherFx.mjs`;
  - các test chỉ phục vụ những file trên (`fx/vendor.test.mjs`…);
  - `STATUS_FX`, `HEAL_FX`, `BOOST_FX` trong `fx/moveFx.mjs`.
- Test: `fx/persistent.test.mjs`, `ui/fieldLayout.test.mjs`

**Interfaces:**
- Produces: `ambientFor(arena) → FieldFx[]`, thay cho `weatherEffects`.

- [ ] **Step 1: Viết test thất bại**

```js
test('Wrap, Fire Spin, Whirlpool, Sand Tomb, Infestation, Magma Storm each have their own binding look', () => {})
test('Stealth Rock, Spikes ×1–3, Toxic Spikes ×1–2, Sticky Web lie on the foe tiles and vanish when cleared', () => {})
test('nothing imports pixelfx any more', () => { /* grep src/pages/BattlePage */ })
test('the field-effect strip shows a turn ring and pulses on the last turn', () => {})
```

- [ ] **Step 2–4:** fail → cài đặt → pass. Chạy `S2CHECK`.
- [ ] **Step 5: Commit**

---

### Task 14: Chất lượng tự điều chỉnh, mất WebGL, fallback CSS, FX Lab đầy đủ

**Files:**
- Create:
  - `fx/quality.mjs`, `fx/quality.test.mjs`
  - `ui/CssFx.tsx`: fallback, dùng chung `compile()` nhưng chỉ đọc `camera`, `numbers`, `spriteFx`, cộng màu hệ.
- Modify:
  - `ui/FxStage.tsx`: xử lý `webglcontextlost`/`restored`; chuyển sang `CssFx` khi không có WebGL.
  - `lab/FxLab.tsx`: thêm đồng hồ hiệu năng, chọn mức chất lượng, chế độ "duyệt theo hệ", chuyển phía.

**Interfaces:**
- Produces:
  - `createGovernor({ now, onChange }) → { sample(frameMs), level(): 'high'|'medium'|'low', force(level|null) }`.
    - Ngưỡng theo Global Constraints. Ép mức qua `localStorage` key `pokedex:fx-quality`, bọc try/catch.

- [ ] **Step 1: Viết test thất bại**

```js
test('governor drops a level after 2 s averaging > 20 ms and climbs after 10 s under 12 ms', () => {})
test('a forced level sticks; a broken localStorage falls back to auto', () => {})
```

  Thêm vào `battle-check.mjs` kịch bản `FXCHECK`:
  - Chạy với `--disable-webgl`: chơi hết 3 lượt, không lỗi console, có số nổi.
  - Mất context giữa lượt (`WEBGL_lose_context`): trận chạy tiếp; khi restore thì `renderer.info` không tăng dồn. → Review Focus 2.
  - Rời trang giữa lượt rồi quay lại 5 lần: số geometry/texture giữ ổn định. → Review Focus 4.

- [ ] **Step 2–4:** fail → cài đặt → pass.
- [ ] **Step 5: Commit**

---

### Task 15: QA tổng và nghiệm thu

**Files:**
- Create: `.superpowers/qa/fx-perf.mjs` (20 lượt 2v2 với chiêu hạng S, ghi thời gian khung, `renderer.info`, heap)
- Modify: `.superpowers/qa/battle-check.mjs` (kịch bản `FXCHECK` mở rộng)

- [ ] **Step 1: Chạy `fx-perf.mjs`.**
  - Mức Cao: trung vị ≤ 16,7ms, p95 ≤ 25ms.
  - Mức Thấp với CPU throttle ×4 cũng đạt.
  - 50 lượt không tăng geometry/texture/heap.
  - 2v2 có 4 Pokémon đầy trạng thái và sân dày: ≤ 4000 hạt, cảnh ≤ 12 draw call. → Review Focus 5.
- [ ] **Step 2: Chạy `FXCHECK=1` và `S2CHECK=1` ở 5 kích thước màn hình, thường và reduced-motion.**
  - CLS 0, không cuộn ngang.
  - Số nổi và hiệu ứng duy trì không che thanh HP quá 300ms: đo bằng elementFromPoint trên tâm thanh HP mỗi 50ms.
  - Không lỗi console.
- [ ] **Step 3: Kích thước tải.**
  - So bundle trang battle trước/sau: JS thêm ≤ 120KB gzip.
  - `atlas.webp` ≤ 1,5MB.
- [ ] **Step 4: Chạy lệnh kiểm thử toàn bộ + `tsc`. Soát toàn bộ ảnh và video cuối.**
- [ ] **Step 5: Commit**
