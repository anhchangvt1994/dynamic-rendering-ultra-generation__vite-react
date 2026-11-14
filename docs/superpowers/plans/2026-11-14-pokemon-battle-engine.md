# Pokémon Battle — Plan A: dữ liệu, engine, lớp ô sân, AI

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một engine battle Gen 9 thuần, tái lập theo seed, có lớp ô sân 3×5, chế độ 1v1/2v2/2v1, bộ dữ liệu tĩnh, adapter đội hình/NPC, AI độ khó cao và ước lượng tỉ lệ thắng — tất cả kiểm thử được bằng `node --test`, chưa có UI.

**Architecture:** Cổng duy nhất `step(state, commands) → { state, events }`; lệnh/sự kiện là JSON thuần. Dữ liệu chiêu/loài là file ESM tĩnh sinh bởi script. Lớp ô sân chỉ thêm modifier cố định (4096) ở bước accuracy và bước "other"; công thức gốc không đổi. AI mô phỏng bằng chính engine.

**Tech Stack:** `.mjs` thuần, `node --test`, PRNG `src/pages/MapPage/rng.mjs` (`hashSeed`, `makeRng`), dữ liệu PokéAPI cache `.superpowers/pokeapi-build/` + Pokémon Showdown (MIT) pinned commit `7e74376`.

**Spec:** `docs/superpowers/specs/2026-11-14-pokemon-battle-design.md` · Nghiên cứu luật: `docs/superpowers/research/2026-11-14-battle-mechanics.md` (mọi hằng số/giá trị tham chiếu lấy ở đây).

**Plan B (viết sau khi Plan A xong):** UI trận + mockup duyệt, VFX (spike pixelfx), địa hình/thời tiết hình ảnh, tích hợp `/ban-do`, Worker cho AI. Plan A không đụng React.

## Global Constraints

- Mọi file mới ở `src/pages/BattlePage/{data,engine,ai}/`; script ở `scripts/pokemon-battle/`.
- Engine **không** dùng `Math.random`, `Date`, DOM, React; mọi ngẫu nhiên qua `makeRng(seed)` nằm trong state (`state.rng` là số nguyên có thể tuần tự hoá, không phải closure).
- Lệnh/sự kiện/state là JSON thuần (`JSON.parse(JSON.stringify(x))` giữ nguyên nghĩa).
- Số học theo Showdown: `mod4096(v, n) = floor((floor(v*n)+2047)/4096)` với n là tử số /4096; `tr` = `Math.trunc`.
- Gen 9; bỏ 138 chiêu "Past"; ánh xạ id lệch `vice-grip→visegrip`.
- Hằng số lớp ô: tiến ô tối đa dmg ×1.15, acc ×1.1; lùi: line acc ×0.95/ô sàn ×0.75, dmg ×0.96/ô sàn ×0.85; homing dmg ×0.97/ô sàn ×0.85; area −5%/ô sàn ×0.75; tổng khoảng cách không quá ×0.64 dmg / ×0.75 acc (từ nghiên cứu §11). Đặt thành `engine/constants.mjs`, không rải số rời.
- Năng lượng: chiêu tốn `clamp(ceil(100/PPgốc), 5, 40)`, hồi +20/lượt, tối đa 100; không đủ → Struggle.
- Chỉ commit khi người dùng cho phép; không bao giờ commit `server/dist`; không push. Các bước "Commit" dưới đây là điểm dừng cần xác nhận.
- Lệnh kiểm thử toàn bộ: `node --test src/pages/BattlePage/data/*.test.mjs src/pages/BattlePage/engine/*.test.mjs src/pages/BattlePage/ai/*.test.mjs`.

## Review Focus

1. Hai Pokémon cùng Speed/priority: thứ tự do seed quyết, **cùng seed ⇒ cùng thứ tự** trên mọi lần chạy.
2. Con duy nhất bên còn lại gục giữa pha chiêu (2v1/2v2): chiêu của con kia và residual vẫn xử lý đúng, không crash, không hành động của người đã gục.
3. Chiêu line với mục tiêu rời làn nhưng có đồng minh/đối thủ khác trong làn: trúng con khác, không trượt oan.
4. Năng lượng không đủ cho mọi chiêu → Struggle; Struggle không tốn năng lượng, không vòng lặp vô hạn khi cả hai bên hết.
5. Trận không kết thúc (cả hai chỉ hồi máu/protect): giới hạn lượt cứng (`MAX_TURNS=200`) → hoà, AI không treo.

---

### Task 1: Dữ liệu tĩnh (chiêu, loài, bảng hệ)

**Files:**
- Create: `scripts/pokemon-battle/build-battle-data.mjs`, `scripts/pokemon-battle/classify.mjs`, `scripts/pokemon-battle/classify.test.mjs`
- Create (generated): `src/pages/BattlePage/data/battle-data.mjs`, `src/pages/BattlePage/data/typechart.mjs`
- Test: `src/pages/BattlePage/data/battle-data.test.mjs`

**Interfaces:**
- Produces: `MOVES: Record<id, Move>` với `Move = { id, name, type, cls:'physical'|'special'|'status', power, acc /*number|true*/, pp, priority, target, flags:string[], secondary:{chance,status?,boosts?,flinch?}|null, crit:number, multihit:[min,max]|null, recoil:[n,d]|null, drain:[n,d]|null, heal:[n,d]|null, spatial:'line'|'melee'|'homing'|'area'|'long'|'none' }`; `SPECIES: Record<dexId, {types:string[], weight:number, legendary:boolean}>`; `TYPE_CHART: Record<atkType, Record<defType, 0|0.5|1|2>>`; `TYPES: string[]` (18).
- Produces: `classifySpatial(move): Move['spatial']` trong `classify.mjs` (precedence: area → homing → melee → long → line; status/self/field → none).
- Consumes: cache `.superpowers/pokeapi-build/move/*.json`; Showdown `moves.ts` tại commit `7e74376`.

- [ ] **Step 1: Viết test `classify.test.mjs`** — `classifySpatial`: `{target:'allAdjacentFoes'}`→`area`; `{acc:true,target:'normal'}`→`homing`; `{flags:['contact'],target:'normal'}`→`melee`; `{target:'any'}`→`long`; `{target:'normal',flags:[]}`→`line`; `{cls:'status'}`→`none`.
- [ ] **Step 2: Chạy, thấy FAIL** — `node --test scripts/pokemon-battle/classify.test.mjs` → `classifySpatial is not defined`.
- [ ] **Step 3: Viết `classify.mjs`** theo precedence ở trên.
- [ ] **Step 4: Chạy, PASS.**
- [ ] **Step 5: Viết `battle-data.test.mjs`** (chạy trên file sinh): `Object.keys(MOVES).length` trong 650..700 (797 trừ Past); `MOVES.flamethrower` = type fire, special, power 90, acc 100, spatial `line`; `MOVES['extreme-speed'].priority===2`; `MOVES.earthquake.spatial==='area'`; `MOVES.swift.spatial==='homing'`; `MOVES.tackle.spatial==='melee'`; `MOVES['vice-grip']` tồn tại; `TYPE_CHART.electric.ground===0`, `TYPE_CHART.fire.grass===2`, `TYPE_CHART.water.dragon===0.5`; `SPECIES[6].types` = `['fire','flying']`; `SPECIES[150].legendary===false`, `SPECIES[150]` mythical flag = `legendary:true` (Mewtwo là legendary: dùng `is_legendary||is_mythical` từ `pokemon-species`); số loài = 1025; thống kê spatial khớp nghiên cứu ±5 (area≈62, homing≈17, melee≈240, line+long≈211).
- [ ] **Step 6: Chạy, FAIL** (file chưa tồn tại).
- [ ] **Step 7: Viết `build-battle-data.mjs`** — đọc cache PokéAPI cho priority/target/meta; tải `moves.ts` Showdown ở commit `7e74376` về `.superpowers/showdown/moves.ts` (nếu chưa có; dùng `fetch` trong script Node vì curl bị hook chặn) rồi trích `flags`, `target`, `secondary`, `critRatio`, `multihit`, `recoil`, `drain`, `isNonstandard`; loại `isNonstandard==='Past'`; ghi `battle-data.mjs` (header "Generated — do not edit") và `typechart.mjs` (từ bảng §9 nghiên cứu, viết tay một lần). Ghi `NOTICE` ngắn về nguồn Showdown (MIT) trong header file sinh.
- [ ] **Step 8: Chạy script rồi test** — `node scripts/pokemon-battle/build-battle-data.mjs && node --test src/pages/BattlePage/data/battle-data.test.mjs`. Expected: PASS.
- [ ] **Step 9: Commit** (khi được phép) — `git add scripts/pokemon-battle src/pages/BattlePage/data`.

---

### Task 2: Số học lõi và công thức sát thương

**Files:**
- Create: `src/pages/BattlePage/engine/math.mjs`, `engine/damage.mjs`, `engine/constants.mjs`
- Test: `engine/math.test.mjs`, `engine/damage.test.mjs`

**Interfaces:**
- Produces `math.mjs`: `mod4096(value:number, num:number): number`; `chain(nums:number[]): number` (nhân tử số 4096 rồi làm tròn một lần); `stageMult(stage:number): number` (Atk/Def/SpA/SpD/Spe); `accStageMult(stage:number): number`; `applyStage(stat:number, stage:number): number`.
- Produces `damage.mjs`: `baseDamage(level:number, power:number, atk:number, def:number): number`; `typeEffectiveness(moveType:string, defTypes:string[]): number` (0, .25, .5, 1, 2, 4); `computeDamage({level, power, atk, def, rand/*0..15*/, crit:boolean, stab:number/*4096-num*/, effectiveness:number, burn:boolean, spread:boolean, weather:number, other:number[]}): number`.
- Produces `constants.mjs`: các hằng ở Global Constraints.
- Consumes: `TYPE_CHART` (Task 1).

- [ ] **Step 1: Test `math.test.mjs`** — `mod4096(41,6144)===61`; `mod4096(41,8192)===82`; `chain([6144,6144])` ≈ ×2.25 (`===mod4096(1*4096... )` dùng giá trị 9216/4096); `applyStage(100,1)===150`, `applyStage(100,-1)===66`, `applyStage(100,6)===400`, `applyStage(100,-6)===25`; `accStageMult(0)===1`, `accStageMult(6)===3`, `accStageMult(-6)` ≈ 1/3.
- [ ] **Step 2: Test `damage.test.mjs`** — `baseDamage(50,90,100,100)===41`; `computeDamage` cùng đầu vào với `rand:0`, không modifier khác → 41; thêm `stab:6144`→61; STAB + `effectiveness:2`→122; `crit:true` (không STAB)→`tr(41*1.5)=61`; `rand:15`→`tr(41*85/100)=34`; `burn:true` vật lý →`tr(41/2)`=20 (STAB không); kết quả tối thiểu 1 khi `effectiveness>0`; `effectiveness:0`→0; `typeEffectiveness('electric',['water','flying'])===4`, `('ground',['flying'])===0`, `('fire',['water','rock'])===0.25`.
- [ ] **Step 3: Chạy, FAIL** (`node --test engine/math.test.mjs engine/damage.test.mjs`).
- [ ] **Step 4: Cài `math.mjs`, `constants.mjs`** theo nghiên cứu §1, §4.
- [ ] **Step 5: Cài `damage.mjs`** theo thứ tự modifier nghiên cứu §1 (spread → weather → crit → random → STAB → type → burn → other → min 1).
- [ ] **Step 6: Chạy, PASS.**
- [ ] **Step 7: Commit** (khi được phép).

---

### Task 3: State, PRNG, thứ tự lượt

**Files:**
- Create: `engine/state.mjs`, `engine/rng.mjs`, `engine/order.mjs`
- Test: `engine/state.test.mjs`, `engine/order.test.mjs`

**Interfaces:**
- Produces `rng.mjs`: `createRng(seed:number): {s:number}`; `nextFloat(rng): number` (mutates `rng.s`, mulberry32 tương thích `MapPage/rng.mjs`); `nextInt(rng, n): number`; `chance(rng, num, den): boolean`; `shuffle(rng, arr): arr`.
- Produces `state.mjs`: `Combatant = { uid, side:0|1, species:number, level:number, types:string[], stats:{hp,atk,def,spa,spd,spe}, hp, maxHp, moves:{id,energyCost}[], ability:string|null, item:string|null, status:null|'brn'|'par'|'psn'|'tox'|'slp'|'frz', statusTurns:number, volatile:{confusion?,flinch?,protect?,leechSeed?,trap?,...}, boosts:{atk,def,spa,spd,spe,acc,eva}, energy:number, pos:{lane:0..2,col:0..4}, fainted:boolean }`; `createBattle({seed, mode:'1v1'|'2v2'|'2v1', sides:[Side,Side], terrain:string, weather?:string}): BattleState` (`Side = {name, team:Combatant[]}`); `activeOf(state, side): Combatant[]`; `state.field = {weather,weatherTurns,terrain,terrainTurns,trickRoom,tailwind:[n,n],screens:[...],hazards:[...]}`; `state.rng`, `state.turn`, `state.log` (không dùng, sự kiện trả qua `step`).
- Produces `order.mjs`: `effectiveSpeed(state, c): number`; `orderActions(state, actions): actions` sắp theo lớp (move-pos trước move-attack) → priority → speed (Trick Room đảo) → shuffle hoà bằng `state.rng`.
- Consumes: `applyStage`, `mod4096` (Task 2).

- [ ] **Step 1: Test `state.test.mjs`** — `createBattle` 1v1 sinh 1 active/bên ở vị trí mặc định (lane 1, col 0); 2v2 2 active/bên ở lane 0 và 2; 2v1 hợp lệ khi bên 1 con có `legendary:true`, ném lỗi `mode_invalid` khi không; state qua `JSON.parse(JSON.stringify())` vẫn tạo ra cùng `nextFloat` kế tiếp.
- [ ] **Step 2: Test `order.test.mjs`** — Speed cao đi trước; priority +1 thắng Speed; liệt ×0.5; Choice Scarf ×1.5; Trick Room đảo trong cùng priority nhưng không đảo priority; stage Spe +1 ×1.5; **hoà**: 200 lần với cùng seed ⇒ cùng thứ tự; thay seed ⇒ cả hai thứ tự xuất hiện (Review Focus 1).
- [ ] **Step 3: Chạy, FAIL.**
- [ ] **Step 4: Cài `rng.mjs`, `state.mjs`, `order.mjs`.**
- [ ] **Step 5: Chạy, PASS.**
- [ ] **Step 6: Commit** (khi được phép).

---

### Task 4: Lớp ô sân (di chuyển, loại chiêu, né, khoảng cách)

**Files:**
- Create: `engine/grid.mjs`
- Test: `engine/grid.test.mjs`

**Interfaces:**
- Produces: `legalMoves(state, c): ('stay'|'up'|'down'|'left'|'right')[]` (không ra khỏi 3×5, không vào ô có người; "up" = hướng về lưới giữa, giảm `col`); `applyMove(state, c, dir)`; `distance(a, b): number` = `a.pos.col + b.pos.col + 1 + |a.pos.lane − b.pos.lane|`; `lineTarget(state, attacker, aimedAtUid, laneAtChoice): Combatant|null` (con đầu tiên trên làn đã nhắm, kể cả đồng minh — theo spec, ưu tiên đối thủ); `spatialFactors(move, attacker, target, ctx): {acc:number/*4096*/, dmg:number/*4096*/, dodged:boolean, outOfReach:boolean}`.
- Consumes: `Move.spatial` (Task 1), `constants.mjs` (Task 2), state (Task 3).

- [ ] **Step 1: Test `grid.test.mjs`** — `legalMoves` ở góc không có ô ngoài lưới; ô bị chiếm bị loại; `distance` cùng làn col0/col0 = 1, col2/col1 = 4, lệch 1 làn +1.
- [ ] **Step 2:** line — mục tiêu không đổi làn: `dodged:false`; mục tiêu đổi làn trong lượt này và làn đã nhắm trống: `dodged:true` (miss, không roll); làn đã nhắm có con khác: `lineTarget` trả con đó (Review Focus 3).
- [ ] **Step 3:** hệ số — line xa 3 ô quá tầm: acc ≈ 0.95³ nhưng không dưới 0.75, dmg không dưới 0.85; tiến 1 ô: dmg ≤ 1.15, acc ≤ 1.1; tổng khoảng cách không dưới 0.64/0.75; homing: `dodged:false`, acc 4096; area: lateral không né, ngoài vùng thì miss; melee khoảng cách 3 → `outOfReach:true`; melee ≤ 2 → không phạt; `long` không phạt khoảng cách.
- [ ] **Step 4: Chạy, FAIL.**
- [ ] **Step 5: Cài `grid.mjs`.**
- [ ] **Step 6: Chạy, PASS.**
- [ ] **Step 7: Commit** (khi được phép).

---

### Task 5: Thực thi chiêu (accuracy, crit, damage, phụ, đa đòn, recoil/drain)

**Files:**
- Create: `engine/move.mjs`, `engine/accuracy.mjs`
- Test: `engine/move.test.mjs`, `engine/accuracy.test.mjs`

**Interfaces:**
- Produces `accuracy.mjs`: `hitChance(move, user, target, spatial:{acc}, fieldCtx): number|true` (đã nhân stage acc/eva, Wide Lens/Compound Eyes/Sand Veil… khi Task 8–9 có); `critStage(move, user): number`; `rollCrit(rng, stage): boolean` (chance 1/24, 1/8, 1/2, 1).
- Produces `move.mjs`: `useMove(state, user, moveId, targetUid|null, events): void` — xử lý: kiểm tra năng lượng (không đủ → Struggle), trạng thái ngăn hành động (slp/frz/par 25%/confusion 33%/flinch), accuracy, crit, damage bằng `computeDamage`, secondary effect theo `chance`, multi-hit `[2,2,2,3,3,3,4,5]`, recoil `max(1, round(dealt·n/d))`, drain, sát thương cố định (`level`, số), OHKO (`30+lvl−lvl`), Protect (stall 1/3), `miss`/`immune` events.
- Produces event types (JSON): `{t:'move',uid,move}`, `{t:'miss',uid,reason:'accuracy'|'dodged'|'outOfReach'|'protect'}`, `{t:'damage',uid,amount,crit,effectiveness}`, `{t:'status',uid,status}`, `{t:'boost',uid,stat,stages}`, `{t:'heal',uid,amount}`, `{t:'faint',uid}`, `{t:'energy',uid,value}`.
- Consumes: Tasks 1–4.

- [ ] **Step 1: Test `accuracy.test.mjs`** — acc 100 stage 0 → 100; user acc +1 → 133; target eva +1 → 75; `acc:true` → luôn trúng; crit odds theo stage (kiểm tra bằng 24 000 mẫu: ≈1/24 ±10%).
- [ ] **Step 2: Test `move.test.mjs`** — (dựng helper `fixture()` tạo 1v1 với seed cố định) Flamethrower lên Grass: sát thương > cùng chiêu lên Neutral; STAB tính; Fire lên Water bị 0.5; chiêu hệ Ground lên Flying → `immune`/0; liệt: 25% fully paralysed (kiểm tra thống kê); ngủ 1–3 lượt rồi dậy; đóng băng 20% rã; confusion tự đánh; flinch; Protect liên tiếp 100%→1/3; multi-hit phân phối 2:3:4:5 ≈ 37.5/37.5/12.5/12.5; recoil Double-Edge = round(dmg/3); drain Giga Drain heal round(dmg/2); Seismic Toss = level; Fissure hụt khi level thấp hơn; hết năng lượng → Struggle (Review Focus 4); chiêu melee ngoài tầm → event `miss outOfReach`, **không** trừ năng lượng.
- [ ] **Step 3: Chạy, FAIL.**
- [ ] **Step 4: Cài `accuracy.mjs`, `move.mjs`** theo nghiên cứu §1, §3, §5, §8.
- [ ] **Step 5: Chạy, PASS.**
- [ ] **Step 6: Commit** (khi được phép).

---

### Task 6: Thời tiết, địa hình, residual, hazard/màn chắn

**Files:**
- Create: `engine/field.mjs`, `engine/residual.mjs`
- Test: `engine/field.test.mjs`, `engine/residual.test.mjs`

**Interfaces:**
- Produces `field.mjs`: `setWeather(state, w, turns, events)`; `setTerrain(state, t, turns, events)`; `weatherDamageMod(state, moveType): number/*4096*/`; `terrainPowerMod(state, user, moveType): number`; `isGrounded(state, c): boolean`; `statusImmune(state, c, status): boolean` (Electric Terrain chống ngủ, Misty chống mọi status); `defaultFieldForTerrain(terrainKind): {weather?,terrain?}` (cỏ→none; nước→rain; sa mạc→sand; tuyết→snow; núi lửa→sun; hang/thành phố/gym→none).
- Produces `residual.mjs`: `endOfTurn(state, events)` theo thứ tự: weather → grassy heal → Leftovers → Leech Seed → poison/toxic → burn → trap → Tailwind/Trick Room/terrain countdown → Speed Boost/Orb; đếm lượt hết hạn (weather/terrain 5, rock/Extender 8).
- Consumes: Tasks 1–5.

- [ ] **Step 1: Test `field.test.mjs`** — Sun: Fire ×1.5, Water ×0.5; Rain ngược; Sandstorm chip 1/16 trừ Rock/Ground/Steel; Snow không chip, Ice Def ×1.5; Electric Terrain Electric ×1.3 (grounded) và chặn ngủ; Grassy heal 1/16 và Earthquake ×0.5; Misty chặn status & Dragon ×0.5; Psychic chặn priority>0 nhắm vào grounded; hết hạn đúng ở lượt 5 (và 8 với vật phẩm); Flying/Levitate không grounded.
- [ ] **Step 2: Test `residual.test.mjs`** — brn 1/16; psn 1/8; toxic 1/16·n tăng dần, reset khi đổi con; Leech Seed hút 1/8 và hồi cho chủ; Leftovers +1/16; trap 1/8 trong 5–6 lượt; Stealth Rock/Spikes chỉ áp lúc vào sân (hazard khi con kế vào); thứ tự sự kiện đúng thứ tự trong nghiên cứu §5.
- [ ] **Step 3: Chạy, FAIL.**
- [ ] **Step 4: Cài `field.mjs`, `residual.mjs`.**
- [ ] **Step 5: Chạy, PASS.**
- [ ] **Step 6: Commit** (khi được phép).

---

### Task 7: Item và ability ưu tiên (hook)

**Files:**
- Create: `engine/hooks.mjs`, `engine/items.mjs`, `engine/abilities.mjs`
- Test: `engine/items.test.mjs`, `engine/abilities.test.mjs`

**Interfaces:**
- Produces `hooks.mjs`: `runHook(state, name, ctx): ctx` với tên hook cố định: `onSwitchIn`, `modifySpeed`, `modifyAtk/Def/SpA/SpD`, `modifyBasePower`, `modifyDamage`, `modifyAccuracy`, `modifyCritStage`, `onDamagingHit`, `onResidual`, `onFaint`, `onTryHit` (miễn nhiễm hệ), `onBeforeMove`, `modifyPriority`. Mỗi item/ability đăng ký bằng `{ id, hooks: {name: fn} }` trong `ITEMS`, `ABILITIES`; id lạ ⇒ no-op + sự kiện `{t:'unsupported',id}`.
- Produces `items.mjs`: tối thiểu 30 item — Leftovers, Life Orb, Choice Band/Specs/Scarf, Focus Sash, Sitrus, Oran, Assault Vest, Eviolite, Rocky Helmet, Expert Belt, Black Sludge, Flame/Toxic Orb, Weakness Policy, Light Clay, Shell Bell, Focus Band, Lum + 5 berry trị status, Quick Claw, Scope Lens/Razor Claw, Wide/Zoom Lens, Muscle Band/Wise Glasses, type-boost 18 hệ (một mục tham số), Air Balloon, Big Root, Damp/Heat/Smooth/Icy Rock + Terrain Extender, Salac/pinch berry, Bright Powder.
- Produces `abilities.mjs`: tối thiểu 40 ability — Intimidate, Levitate, Huge/Pure Power, Guts, Technician, Adaptability, Multiscale, Sturdy, Speed Boost, Moxie, Magic Guard, Poison Heal, Drought/Drizzle/Sand Stream/Snow Warning, 4 Surge, Swift Swim/Chlorophyll/Sand Rush/Slush Rush, Blaze/Torrent/Overgrow/Swarm, Thick Fat, Marvel Scale, Flash Fire, Water/Volt Absorb, Storm Drain/Lightning Rod, Sap Sipper/Motor Drive, Solid Rock/Filter, Tinted Lens, Sheer Force, Iron Fist/Strong Jaw/Tough Claws, Compound Eyes, Hustle, Sand Veil/Snow Cloak, Rough Skin, Static/Flame Body, Serene Grace, Prankster, Unaware, Defiant/Competitive, Own Tempo/Inner Focus, Limber/Immunity/Insomnia, Rock Head, Mold Breaker.
- Consumes: Tasks 2–6 (tích hợp bằng cách `move.mjs`/`order.mjs`/`residual.mjs` gọi `runHook`).

- [ ] **Step 1: Test từng nhóm** (`items.test.mjs`): Leftovers hồi 1/16; Life Orb dmg ≈×1.3 + recoil 1/10; Choice Specs SpA ×1.5 và khoá chiêu; Focus Sash giữ 1 HP khi full HP rồi bị tiêu thụ; Sitrus ≤½ HP hồi 1/4 một lần; Expert Belt ×1.2 khi hiệu quả; Scarf Speed ×1.5; Rocky Helmet 1/6 máu kẻ đánh chạm; Weakness Policy +2 Atk/SpA; type-boost ×1.2 đúng hệ; Light Clay 8 lượt. (`abilities.test.mjs`): Intimidate −1 Atk địch khi vào; Levitate miễn Ground; Huge Power Atk ×2; Technician ×1.5 khi power ≤60; Adaptability STAB ×2; Multiscale ×0.5 khi full HP; Sturdy sống 1 HP; Drought set sun 5 lượt; Swift Swim Speed ×2 trong mưa; Blaze ×1.5 ≤⅓ HP; Flash Fire miễn Fire rồi buff; Prankster priority +1 cho status; Mold Breaker bỏ qua ability `breakable`; id lạ → sự kiện `unsupported`, không ném lỗi.
- [ ] **Step 2: Chạy, FAIL.**
- [ ] **Step 3: Cài `hooks.mjs`, `items.mjs`, `abilities.mjs`**, rồi nối `runHook` vào `move.mjs`, `order.mjs`, `residual.mjs`, `field.mjs`.
- [ ] **Step 4: Chạy toàn bộ test engine** — PASS (không phá Task 2–6).
- [ ] **Step 5: Commit** (khi được phép).

---

### Task 8: Vòng lượt, chế độ trận, thay con, cổng `step`

**Files:**
- Create: `engine/index.mjs` (xuất `createBattle`, `step`, `legalCommands`, `result`), `engine/turn.mjs`
- Test: `engine/turn.test.mjs`, `engine/determinism.test.mjs`

**Interfaces:**
- Produces: `Command = {uid, move?: 'stay'|'up'|'down'|'left'|'right', use?: {move:string, target:string|null}}` (cả `move` và `use` có thể có; `use` bỏ trống = không đánh); `legalCommands(state, uid): {moves:[...], uses:[...]}`; `step(state, commands: Command[]): {state, events}` — nhận lệnh của mọi con còn sống (AI/người chơi/server cùng đường), xử lý: `sort` hai lớp (pha di chuyển → pha chiêu), từng hành động, kiểm tra faint giữa chừng, residual, đếm hạt giống, `turn++`; `result(state): null|{winner:0|1|'draw', turns}` (`MAX_TURNS=200` → hoà); khi con gục: sự kiện `{t:'needReplacement', side}` và `step` kế nhận `{replace:{side, uid}}`; thay con tự động nếu chỉ còn 1 lựa chọn.
- Consumes: Tasks 1–7.

- [ ] **Step 1: Test `turn.test.mjs`** — 1v1 chạy xong trận với lệnh cố định, `result` đúng; 2v2: 4 con hành động, thứ tự đúng; 2v1: bên 1 con (legendary) đối đầu 2 con; con gục giữa pha chiêu: con còn lại vẫn hành động, không có hành động của con gục (Review Focus 2); `needReplacement` khi còn con dự bị; lệnh bất hợp lệ (ô bị chiếm, chiêu không có) → ném lỗi `bad_command` (server dùng được cho PvP); hai bên chỉ protect/hồi → `MAX_TURNS` → `draw` (Review Focus 5).
- [ ] **Step 2: Test `determinism.test.mjs`** — cùng `(seed, đội, chuỗi lệnh)` chạy 20 lần cho cùng `events`; `JSON.parse(JSON.stringify(state))` giữa chừng rồi tiếp tục cho cùng kết quả; mỗi `event` serialise được; không có tham chiếu `Math.random`/`Date` trong `engine/*.mjs` (kiểm tra bằng đọc file nguồn trong test).
- [ ] **Step 3: Chạy, FAIL.**
- [ ] **Step 4: Cài `turn.mjs`, `index.mjs`.**
- [ ] **Step 5: Chạy, PASS.**
- [ ] **Step 6: Commit** (khi được phép).

---

### Task 9: Adapter đội hình (người chơi, NPC, gym canon, hoang)

**Files:**
- Create: `src/pages/BattlePage/engine/teamAdapter.mjs`, `src/pages/BattlePage/engine/npcTeams.mjs`, `src/pages/BattlePage/data/gymTeams.mjs`
- Test: `engine/teamAdapter.test.mjs`, `engine/npcTeams.test.mjs`

**Interfaces:**
- Produces: `combatantFromBuild(build: PokemonBuildJson, species:number, ctx:{uid:string, side:0|1}): Combatant` — `build` là kết quả `pokemon_build()` (level, nature, ability{name}, stats[6], moves[4]); dùng `SPECIES[species].types`; item = null; năng lượng 100; moves chỉ gồm chiêu có trong `MOVES` (id lạ bị loại, còn ≥1 chiêu hợp lệ hoặc Struggle).
- Produces: `canBattle(team: (uuid|null)[]): boolean` (≥1 phần tử khác null) và `battleBlockReason(team): string|null` (tiếng Việt).
- Produces: `generateNpcTeam({seed, species:number[], playerLevel:number, count:1..6}): Combatant[]` — cấp = playerLevel ±3 (kẹp 5..100), nature/IV theo seed, 4 chiêu chọn thông minh (ưu tiên STAB mạnh, phủ hệ, 1 chiêu status hữu ích nếu có), ability và item NPC theo bảng ưu tiên; chỉ dùng chiêu `MOVES` hỗ trợ.
- Produces `gymTeams.mjs`: `GYM_TEAMS: Record<gymId, {name, species:{id,level,moves:string[]}[]}>` — 8 gym Kanto canon làm mẫu (Brock: Geodude Lv12 + Onix Lv14, Misty: Staryu Lv18 + Starmie Lv21, Lt. Surge: Voltorb Lv21 + Pikachu Lv18 + Raichu Lv24, Erika: Victreebel Lv29 + Tangela Lv24 + Vileplume Lv29, Koga: Koffing Lv37 ×2 + Muk Lv39 + Weezing Lv43, Sabrina: Kadabra Lv38 + Mr. Mime Lv37 + Venomoth Lv38 + Alakazam Lv43, Blaine: Growlithe Lv42 + Ponyta Lv40 + Rapidash Lv42 + Arcanine Lv47, Giovanni: Rhyhorn Lv45 + Dugtrio Lv42 + Nidoqueen Lv44 + Nidoking Lv45 + Rhydon Lv50); các vùng khác thêm sau bằng cùng khuôn (không thuộc phạm vi plan này).
- Consumes: `src/pages/MapPage/mapData.mjs`/`npc.mjs` (đọc kiểu dữ liệu NPC/gym hiện có để khớp id; không sửa), Tasks 1–8.

- [ ] **Step 1: Test `teamAdapter.test.mjs`** — `canBattle([])`/`[null]` false, `[uuid]` true; `battleBlockReason([])` trả chuỗi tiếng Việt về đội trống, `null` khi hợp lệ; `combatantFromBuild` khớp `stats`; chiêu không có trong `MOVES` bị bỏ.
- [ ] **Step 2: Test `npcTeams.test.mjs`** — cùng seed ⇒ cùng đội; cấp trong ±3 và 5..100; mọi chiêu đều thuộc `MOVES`; mỗi con có ≥1 chiêu gây sát thương nếu loài học được; `GYM_TEAMS` mọi chiêu/loài hợp lệ.
- [ ] **Step 3: Chạy, FAIL.**
- [ ] **Step 4: Cài `teamAdapter.mjs`, `npcTeams.mjs`, `gymTeams.mjs`.**
- [ ] **Step 5: Chạy, PASS.**
- [ ] **Step 6: Commit** (khi được phép).

---

### Task 10: AI độ khó cao và ước lượng tỉ lệ thắng

**Files:**
- Create: `src/pages/BattlePage/ai/search.mjs`, `ai/winrate.mjs`, `ai/policy.mjs`
- Test: `ai/search.test.mjs`, `ai/winrate.test.mjs`

**Interfaces:**
- Produces `policy.mjs`: `heuristicCommand(state, uid): Command` (chiêu có kỳ vọng sát thương cao nhất, né nếu bị đe doạ line, tiến/lùi theo loại chiêu) — dùng làm chính sách rollout nhanh.
- Produces `search.mjs`: `chooseCommands(state, side, {budgetMs:number, depth:1|2, seed:number}): Command[]` — liệt kê hành động hợp lệ (ô × chiêu), mô phỏng bằng `step` với nhiều mẫu seed, mô hình đối thủ phản ứng tốt nhất (minimax nông) pha nhiễu nhỏ; dừng khi hết `budgetMs` và trả kết quả tốt nhất tới lúc đó (không bao giờ trả lệnh bất hợp lệ); `difficulty:'hard'` = depth 2.
- Produces `winrate.mjs`: `estimateWinrate(state, {games:number, seed:number}): {p0:number, p1:number, draws:number}` — chạy `games` ván rollout bằng `heuristicCommand` cho cả hai bên (seed riêng, không đụng `state.rng`).
- Consumes: Tasks 8–9. Không phụ thuộc DOM/Worker (Plan B bọc vào Worker).

- [ ] **Step 1: Test `search.test.mjs`** — AI không bao giờ trả lệnh mà `legalCommands` từ chối (200 trạng thái ngẫu nhiên); với lợi thế loại rõ ràng (Water vs Fire, cùng cấp) AI thắng ≥90% trên 50 trận trước đối thủ chọn ngẫu nhiên hợp lệ; AI hard thắng ≥ 60% trước AI `heuristicCommand` trên 40 trận; `budgetMs:50` thực sự trả về trong ≤ 150 ms (Review Focus 5: không treo); cùng seed ⇒ cùng lệnh.
- [ ] **Step 2: Test `winrate.test.mjs`** — chênh lệch rõ (Mewtwo Lv70 vs Rattata Lv5) `p0 ≥ 0.98`; đối xứng (hai bên giống hệt) `|p0−p1| < 0.12` với 200 ván; tổng `p0+p1+draws` ≈ 1; không đổi `state` đầu vào (deep-equal trước/sau); cùng seed ⇒ cùng kết quả.
- [ ] **Step 3: Chạy, FAIL.**
- [ ] **Step 4: Cài `policy.mjs`, `search.mjs`, `winrate.mjs`.**
- [ ] **Step 5: Chạy, PASS.**
- [ ] **Step 6: Commit** (khi được phép).

---

### Task 11: Rà soát cuối và mô phỏng cân bằng

**Files:**
- Create: `scripts/pokemon-battle/balance.mjs`
- Modify: `docs/superpowers/specs/2026-11-14-pokemon-battle-design.md` (ghi hằng số đã chỉnh nếu đổi)

**Interfaces:**
- Produces: script `node scripts/pokemon-battle/balance.mjs` in tỉ lệ thắng theo cấu hình sân (tiến/lùi/né) cho 500 cặp ngẫu nhiên, để kiểm tra không cấu hình nào áp đảo.
- Consumes: toàn bộ Plan A.

- [ ] **Step 1: Chạy toàn bộ test** — lệnh ở Global Constraints. Expected: tất cả PASS, 0 fail.
- [ ] **Step 2: Chạy `balance.mjs`**: đứng yên vs luôn lùi vs luôn tiến vs luôn né không lệch quá 65/35; nếu lệch, chỉnh `constants.mjs` (và spec), chạy lại test.
- [ ] **Step 3: Rà soát cả nhánh** theo skill (reviewer độc lập trên model mạnh nhất, đưa package + plan + spec + các `Ruling:`); sửa Critical/Important bằng TDD; Minor ghi vào ledger.
- [ ] **Step 4: Báo kết quả** và hỏi người dùng có commit không (không commit `server/dist`, không push). Sau đó viết Plan B.
