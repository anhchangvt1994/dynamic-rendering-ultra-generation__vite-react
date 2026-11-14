# Pokémon battle mechanics — primary-source facts for a deterministic JS engine

Date: 2026-11-14 · Target: Gen 9 rules · Purpose: pure `.mjs` engine shared by client and server.

## 0. Sources and method

- **Pokémon Showdown (PS)** source pinned to commit `7e74376` (master, 2026-11-13). Every number below marked `[PS …]` was read in the actual code, not recalled. Line numbers are for that commit.
- **Bulbapedia** pages are listed as the human-readable cross-reference only. Cloudflare returned HTTP 403 to scripted fetches on 2026-11-14, so Bulbapedia text was **not** re-read this session. Where a number is Bulbapedia-only it is marked `(BP, unverified)`. The PS numbers are the authority; they match Bulbapedia on every point I could compare from memory.
- **PokéAPI** structure is read from our own cache `.superpowers/pokeapi-build/move/*.json` (797 files fetched from `https://pokeapi.co/api/v2/move/`), docs: https://pokeapi.co/docs/v2#moves
- PS `chainModify([n,4096])` is a fixed-point multiplier; it equals the decimal in brackets below.

Base URL `SD` = `https://github.com/smogon/pokemon-showdown/blob/7e743761cd13cdb361fc0f58eb5a866284894f5b`

Link key (used as `[tag]`):

| tag | URL |
|---|---|
| BA getDamage | SD/sim/battle-actions.ts#L1643 |
| BA modifyDamage | SD/sim/battle-actions.ts#L1782 |
| BA accuracy | SD/sim/battle-actions.ts#L758 |
| BA multihit | SD/sim/battle-actions.ts#L934 |
| BA recoil | SD/sim/battle-actions.ts#L1440 |
| B.modify / randomizer | SD/sim/battle.ts#L2348 / SD/sim/battle.ts#L2407 |
| B.comparePriority / speedSort | SD/sim/battle.ts#L409 / SD/sim/battle.ts#L434 |
| P.getActionSpeed / getStat / isGrounded | SD/sim/pokemon.ts#L662 / #L617 / #L2170 |
| COND | SD/data/conditions.ts (brn L2, par L20, slp L47, frz L83, psn L123, tox L138, confusion L162, flinch L198, partiallytrapped L222, stall L443, raindance L480, sunnyday L550, sandstorm L632, hail L670, snowscape L700) |
| MOVES | SD/data/moves.ts (electricterrain L4500, grassyterrain L7676, mistyterrain L12153, psychicterrain L14092, protect L13958, leechseed L10204, tailwind L18871, trickroom L19936, spikes L17496, stealthrock L17810, reflect L14839) |
| ITEMS | SD/data/items.ts (looked up by id) |
| ABIL | SD/data/abilities.ts (looked up by id) |
| TYPES | SD/data/typechart.ts |
| BP | https://bulbapedia.bulbagarden.net/wiki/Damage · /Critical_hit · /Stat_modifier · /Status_condition · /Priority · /Accuracy · /Multi-strike_move · /Weather · /Terrain |

## 1. Damage formula

`[BA getDamage] [BA modifyDamage] [B.modify / randomizer]` — BP: https://bulbapedia.bulbagarden.net/wiki/Damage

```
base   = floor( floor( floor(2*L/5 + 2) * Power * A / D ) / 50 )      // each step truncated
dmg    = base + 2
```

A, D = attacker's Atk/SpA and defender's Def/SpD (category of the move), already stage-multiplied and run through item/ability stat modifiers. L = attacker level. Fixed damage / OHKO / `damage:'level'` return before this.

Modifier order inside `modifyDamage` (each `modify()` = `floor((floor(v*m4096) + 2047)/4096)`, i.e. round half down; plain `tr` = truncate):

| # | Step | Value | Notes |
|---|---|---|---|
| 1 | Spread (multi-target, doubles) | ×0.75 | `modify`. Free-for-all 0.5. Singles: none |
| 2 | Parental Bond 2nd hit | ×0.25 (Gen 7+) | |
| 3 | Weather | Sun: Fire ×1.5, Water ×0.5; Rain: Water ×1.5, Fire ×0.5 | `WeatherModifyDamage` |
| 4 | Critical | `tr(dmg × 1.5)` | Gen 6+; crit multiplier is truncation, not `modify` |
| 5 | Random | `tr(tr(dmg × (100 − rand[0..15])) / 100)` | uniform 85–100 %, 16 values |
| 6 | STAB | ×1.5 (`modify`), Adaptability ×2, Tera same-type ×2 | not for type `???` (Struggle) |
| 7 | Type effectiveness | per type step: ×2 (`dmg*=2`) or `tr(dmg/2)`; immune → 0 earlier | dual types applied as two steps, `typeMod` clamped −6..6 |
| 8 | Burn | ×0.5 if user burnt, Physical, no Guts; Facade exempt (Gen 6+) | |
| 9 | Final `ModifyDamage` event | Life Orb 5324/4096 (≈1.3), Expert Belt 4915/4096 (1.2) on SE, Multiscale 0.5 at full HP, Filter/Solid Rock 0.75 on SE, Tinted Lens ×2 on resisted, Sniper ×1.5 on crit, screens 0.5 (singles) / 2732/4096 (doubles), Metronome item | |
| 10 | Floor | `if dmg == 0 → 1`, then `tr(dmg, 16)` (16-bit wrap) | min damage 1 for non-immune hits |

- Crit: ignores attacker's negative Atk/SpA stages and defender's positive Def/SpD stages, and ignores Reflect/Light Clay/Aurora Veil (`!crit` check in reflect) `[MOVES reflect] [BA getDamage]`.
- Power modifiers (Technician 1.5 if BP ≤ 60, Iron Fist/Reckless/pixilate-family 4915/4096, Tough Claws/Sheer Force/Analytic/Punk Rock 5325/4096, terrains 5325/4096, Muscle Band/Wise Glasses 4505/4096, type-boost items 4915/4096) multiply **Power** via the `BasePower` event (chained into one fixed-point multiplier), before the base formula. Atk/Def/SpA/SpD modifiers (Choice items 1.5, Huge Power ×2, Guts 1.5, Assault Vest SpD 1.5, Eviolite 1.5, Fur Coat Def ×2) multiply the **stat**. `[BA getDamage] [ABIL] [ITEMS]`
- BP says the same order: Targets, Parental Bond, Weather, Glaive Rush, Critical, random, STAB, Type, Burn, other, Z-Move, Tera Shield (BP, unverified: https://bulbapedia.bulbagarden.net/wiki/Damage).

Implementation tip: keep one helper `mod4096(value, num)` = `Math.floor((Math.floor(value*Math.floor(num*4096)) + 2047) / 4096)` and a `chain()` that multiplies fixed-point numerators then rounds once.

## 2. Turn order

`[B.comparePriority / speedSort] [P.getActionSpeed] [P.getStat]`

Sort key, descending, evaluated at the start of each turn (after choices): **action order class** (switch/item before move) → **move priority** → **effective Speed** → sub-order → effect-order. Ties in speed (and everything before) are broken by a random shuffle of the tied group (`prng.shuffle`), so the engine needs a seeded PRNG.

| Piece | Rule | Source |
|---|---|---|
| Effective Speed | `floor(stat * stageMult)` (stage table below) → chain of ability/item/side modifiers → `trunc(speed, 13)` (mod 8192) | P.getStat, P.getActionSpeed |
| Paralysis | `floor(spe * 50/100)` (×0.5, Gen 7+), skipped by Quick Feet | COND par |
| Trick Room | `speed = 10000 − speed` (reverses order inside a priority bracket; priority unaffected) | P.getActionSpeed, MOVES trickroom: priority −7, 5 turns (7 Persistent) |
| Tailwind | ×2 for own side, 4 turns (6 with Persistent) | MOVES tailwind |
| Choice Scarf | ×1.5 | ITEMS choicescarf |
| Ability speed mods | Swift Swim / Chlorophyll / Sand Rush / Slush Rush / Surge Surfer / Unburden: ×2 in condition | ABIL |
| Quick Claw | 20 % chance to move first in own priority bracket (fractional priority, `priority <= 0`) | ITEMS quickclaw |
| Prankster | status moves priority +1 | ABIL prankster |
| Priority values in Gen 9 (live moves) | +5 Helping Hand · +4 Protect/Detect/Endure/spiky shield family · +3 Fake Out, Quick/Wide Guard · +2 Extreme Speed, Follow Me, Feint · +1 Quick Attack, Aqua Jet, Mach Punch, Bullet Punch, Ice Shard, Shadow Sneak, Sucker Punch, Accelerock, Jet Punch, Thunderclap, Vacuum Wave, Water Shuriken, Baby-Doll Eyes · −3 Focus Punch, Beak Blast · −4 Avalanche · −5 Counter, Mirror Coat · −6 Roar, Whirlwind, Dragon Tail, Circle Throw, Teleport · −7 Trick Room | parsed from SD/data/moves.ts |
| Stage table (speed and other 4 stats) | stage s≥0: ×(2+s)/2 → 1, 1.5, 2, 2.5, 3, 3.5, 4; s<0: ÷(2+|s|)/2 → floor(stat / mult) | P.getStat `boostTable` |

Prioritised moves: 643 of 685 live moves are priority 0; the rest are listed above.

## 3. Accuracy, evasion, crits

`[BA accuracy]` BP: https://bulbapedia.bulbagarden.net/wiki/Accuracy

```
acc = move.accuracy                       // 'true' = never misses
acc = modify(acc, abilityItemModsOnTarget)   // Sand Veil/Snow Cloak 3277/4096 (0.8), Bright Powder / Lax Incense 3686/4096 (0.9)
stage = clamp(userAccStage − targetEvaStage, −6, 6)    // ignoreAccuracy / ignoreEvasion drop the term
if stage > 0: acc = trunc(acc*(3+stage)/3)  else if stage < 0: acc = trunc(acc*3/(3−stage))
acc = modify(acc, userMods)               // Compound Eyes 5325/4096 (1.3), Wide Lens 4505/4096 (1.1), Zoom Lens 4915/4096 if target already moved, Hustle (physical) 3277/4096
hit = alwaysHit || rng.chance(acc, 100)
```

Accuracy/evasion stage multiplier = (3+s)/3 up to +6 = ×3, (3)/(3+|s|) down to −6 = ×1/3 (stage 0 = ×1) `[BA accuracy]`.
OHKO moves bypass stages: `acc = 30 (+ attackerLevel − targetLevel)`, fail if user level < target level, Sheer Cold 20 for non-Ice users, Ice-types immune to Sheer Cold `[BA accuracy]`. Weather accuracy: Thunder/Hurricane 100 in Rain, 50 in Sun; Blizzard never misses in Snow/Hail `[MOVES thunder]`.

**Crit stage → odds (Gen 9)** `[BA getDamage]` (`critMult = [0,24,8,2,1]`, chance = 1/value):

| Stage | 0 | 1 | 2 | 3+ |
|---|---|---|---|---|
| Chance | 1/24 (4.17 %) | 1/8 (12.5 %) | 1/2 (50 %) | 1 (100 %) |

Stage sources: move `critRatio` (23 moves, e.g. Slash/Stone Edge ratio 2 → +1), Focus Energy (+2), Scope Lens / Razor Claw (+1), Super Luck (+1); `willCrit` moves always crit (Frost Breath, Storm Throw, Surging Strikes, Wicked Blow…). Stage clamped 0..4. `[BA getDamage] [ITEMS scopelens]` (BP: https://bulbapedia.bulbagarden.net/wiki/Critical_hit)

## 4. Stat stages

`[P.getStat]` — range −6..+6 for Atk, Def, SpA, SpD, Spe (table in §2); Accuracy/Evasion use the (3+s)/3 table (§3). HP-independent. Stat stages are applied **before** item/ability modifiers. BP: https://bulbapedia.bulbagarden.net/wiki/Stat_modifier

| Stage | −6 | −5 | −4 | −3 | −2 | −1 | 0 | +1 | +2 | +3 | +4 | +5 | +6 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Atk/Def/SpA/SpD/Spe | ¼ | 2/7 | ⅓ | ⅖ | ½ | ⅔ | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 |
| Acc (and Eva inverse) | ⅓ | 3/8 | 3/7 | ½ | ⅗ | ¾ | 1 | 4/3 | 5/3 | 2 | 7/3 | 8/3 | 3 |

Implementation: floor after multiplication (`Math.floor(stat*mult)`, negative: `Math.floor(stat/mult)`).

## 5. Status conditions and volatiles

All from SD/data/conditions.ts unless noted. `[COND]`

| Condition | Exact effect | Duration | Immunity |
|---|---|---|---|
| Burn (brn) | residual order 10: `maxHP/16`; physical damage ×0.5 (Guts, Facade exempt) | until cured | Fire |
| Paralysis (par) | Speed ×0.5; 25 % (`chance(1,4)`) full paralysis each move attempt | until cured | Electric (and Ground for Thunder Wave) |
| Poison (psn) | residual order 9: `maxHP/8` | until cured | Poison, Steel |
| Toxic (tox) | residual: `max(1, floor(maxHP/16)) × n`, n = 1,2,…,15; n resets on switch-in | until cured | Poison, Steel |
| Sleep (slp) | `time = random(2,5)` = 2..4 (exclusive upper bound); each move attempt `time−−` (Early Bird ×2); at ≤0 wakes and acts → 1–3 lost turns. Can only use `sleepUsable` moves (Sleep Talk, Snore) | 1–3 turns | Insomnia/Vital Spirit, Electric Terrain (grounded), Misty Terrain |
| Freeze (frz) | each move attempt 20 % thaw (`chance(1,5)`); `defrost` moves always thaw; Fire hit on holder thaws it | until thaw | Ice, Sun, Magma Armor |
| Confusion | `time = random(2,6)` = 2..5; each move attempt `time−−`; at 0 snaps out and acts; otherwise 33 % hits self: 40 BP typeless physical, no crit, no random-stab, then move fails | 1–4 confused attempts | Own Tempo, Misty Terrain |
| Flinch | `duration 1`; skips the move; only effective if flinched before holder moves | 1 turn | Inner Focus |
| Leech Seed | residual order 8: `maxHP/8` drained from target, healed to seeder | until switch | Grass type (MOVES leechseed, accuracy 90) |
| Partial trap (Bind, Wrap, Fire Spin…) | residual order 13: `maxHP/8` (Binding Band 1/6); duration 5 (`random(5,7)` = 5..6; Grip Claw 8); blocks switching | 5–6 turns | Ghost (escape) |
| Protect | priority +4, `stall` counter: first use 100 %, then 1/3, 1/9 … up to 1/729; any non-stall move resets; blocks moves with `protect` flag (531 of 685 live moves) | 1 turn | — |
| Substitute | costs `maxHP/4`, sub HP = `floor(maxHP/4)` | until broken | — |
| Reflect / Light Clay | physical ×0.5 (singles) for 5 turns, 8 with Light Clay | 5/8 | ignored by crit |
| Residual ordering | Weather 1 → Grassy Terrain 5/2 → Leftovers/Black Sludge 5/4 → Leech Seed 8 → Poison/Toxic 9 → Burn 10 → Partial trap 13 → Tailwind end 26 → Trick Room/terrain end 27 → Speed Boost 28/2, Flame/Toxic Orb 28/3 | | |
| Entry hazards | Stealth Rock `maxHP × 2^typeMod / 8`; Spikes layers 1/2/3 = 1/8, 1/6, 1/4 (grounded); Toxic Spikes 1 layer psn, 2 layers tox (grounded; Poison absorbs) | until removed | Heavy-Duty Boots | `[MOVES stealthrock][MOVES spikes]` |

Other effects: a Pokémon can have one major status at a time (slp/frz/par/brn/psn/tox); volatiles stack. BP: https://bulbapedia.bulbagarden.net/wiki/Status_condition

## 6. Weather and terrain

`[COND]` weather blocks (L480–L720) and `[MOVES]` terrain blocks. All weathers 5 turns; 8 with the matching rock (Damp/Heat/Smooth/Icy Rock). Terrains 5 turns; 8 with Terrain Extender. Ability-set weather also lasts 5 turns in Gen 6+.

| Field | Effect |
|---|---|
| Sun | Fire ×1.5, Water ×0.5 (damage step 3); cannot be frozen; Solar Beam no charge; Thunder 50 % acc; Chlorophyll ×2 Speed |
| Rain | Water ×1.5, Fire ×0.5; Thunder/Hurricane never miss; Solar Beam half power; Swift Swim ×2 Speed |
| Sandstorm | `maxHP/16` per turn to all but Rock/Ground/Steel (typechart immunity `sandstorm`); Rock-types SpD ×1.5; Sand Rush ×2 Speed |
| Hail | `maxHP/16` per turn to all but Ice (legacy; Gen 9 uses Snow) |
| Snowscape (Gen 9) | no damage; Ice-types Def ×1.5; Blizzard never misses; Slush Rush ×2 Speed |
| Electric Terrain | grounded user Electric ×1.3 (5325/4096); grounded Pokémon cannot fall asleep (incl. Yawn) |
| Grassy Terrain | grounded user Grass ×1.3; grounded heal `maxHP/16` each turn (order 5/2); Earthquake/Bulldoze/Magnitude ×0.5 vs grounded target |
| Misty Terrain | grounded Pokémon immune to major status and confusion; Dragon moves ×0.5 vs grounded target |
| Psychic Terrain | grounded user Psychic ×1.3; grounded targets immune to priority > 0 moves (not self-target) |

"Grounded" = not Flying type, not Levitate, not Air Balloon/Magnet Rise/Telekinesis; Gravity, Ingrain, Smack Down, Iron Ball force grounded `[P.isGrounded]`. Primal weathers (Desolate Land, Primordial Sea, Delta Stream) are separate and can be skipped. BP: https://bulbapedia.bulbagarden.net/wiki/Weather · /Terrain

## 7. Ranked shortlist: items (~40) and abilities (~60)

Ranking = frequency in competitive play x how much the effect changes a 1v1 grid fight x implementation cost. Multipliers are PS fixed-point values `[ITEMS] [ABIL]`; "chain" = multiplied into the same event.

### Items

| # | Item | Exact effect |
|---|---|---|
| 1 | Leftovers | +`maxHP/16` each turn (residual 5/4) |
| 2 | Life Orb | final damage ×5324/4096 (≈1.3); recoil `maxHP/10` after a damaging move |
| 3 | Choice Band | Atk ×1.5, locked into first move |
| 4 | Choice Specs | SpA ×1.5, locked |
| 5 | Choice Scarf | Speed ×1.5, locked |
| 6 | Focus Sash | at full HP, a hit that would KO leaves 1 HP; consumed |
| 7 | Sitrus Berry | at ≤ ½ HP heal `maxHP/4`; consumed |
| 8 | Assault Vest | SpD ×1.5; cannot select status moves |
| 9 | Eviolite | Def and SpD ×1.5 if the holder can still evolve |
| 10 | Rocky Helmet | contact attacker takes `maxHP/6` (of attacker) |
| 11 | Expert Belt | super-effective damage ×4915/4096 (1.2) |
| 12 | Heavy-Duty Boots | ignores entry hazards |
| 13 | Black Sludge | Poison-type: +`maxHP/16`; else −`maxHP/8` |
| 14 | Flame Orb / Toxic Orb | holder becomes burnt / badly poisoned at end of turn (Guts/Poison Heal synergy) |
| 15 | Weakness Policy | hit by super-effective: +2 Atk and +2 SpA; consumed |
| 16 | Light Clay | Reflect / Light Screen / Aurora Veil last 8 turns instead of 5 `[MOVES reflect]` |
| 17 | Shell Bell | heal `1/8` of damage dealt |
| 18 | Focus Band | 10 % chance to survive a KO hit with 1 HP |
| 19 | Leppa Berry | restores 10 PP to a move at 0 PP; consumed |
| 20 | Lum Berry | cures any status and confusion once |
| 21 | Chesto / Rawst / Cheri / Pecha / Aspear / Persim Berry | cure sleep / burn / paralysis / poison / freeze / confusion once |
| 22 | Oran Berry | at ≤ ½ HP heal 10 HP |
| 23 | Quick Claw | 20 % to move first in own priority bracket |
| 24 | Scope Lens / Razor Claw | crit stage +1 |
| 25 | Wide Lens | accuracy ×4505/4096 (1.1) |
| 26 | Zoom Lens | accuracy ×4915/4096 (1.2) if target already moved |
| 27 | Muscle Band / Wise Glasses | Physical / Special power ×4505/4096 (1.1) |
| 28 | Type-boost items (Charcoal, Mystic Water, Magnet, Miracle Seed, Never-Melt Ice, Black Belt, Poison Barb, Soft Sand, Sharp Beak, Twisted Spoon, Silver Powder, Hard Stone, Spell Tag, Dragon Fang, Black Glasses, Metal Coat, Silk Scarf, Plates) | matching-type move power ×4915/4096 (1.2) |
| 29 | Air Balloon | grounded-immunity (Ground moves miss) until hit; pops |
| 30 | Big Root | drain/Leech Seed healing ×5324/4096 |
| 31 | Damp / Heat / Smooth / Icy Rock, Terrain Extender | weather/terrain 8 turns |
| 32 | Metronome (item) | damage multiplier grows with consecutive uses of the same move (table `dmgMod` in ITEMS metronome, up to ×2) |
| 33 | Red Card / Eject Button | force switch attacker / holder (needs switching; low priority for a no-switch grid) |
| 34 | Salac / Petaya / Liechi-family pinch berries | ≤ ¼ HP: +1 Spe / SpA / Atk (Salac shown in PS: `boost({spe:1})`) |
| 35 | Bright Powder / Lax Incense | opponent accuracy ×3686/4096 (0.9) |
| 36 | Loaded Dice | multi-hit moves roll 4–5 hits |
| 37 | Kings Rock | 10 % flinch on damaging move |
| 38 | Safety Goggles | immune to powder moves and weather chip |
| 39 | Utility Umbrella | holder ignores Sun/Rain damage and accuracy effects |
| 40 | Mental Herb | removes taunt/encore/etc once |

### Abilities (stat/damage/trigger first, field/utility last)

| # | Ability | Exact effect |
|---|---|---|
| 1 | Intimidate | on entry: all adjacent foes Atk −1 (skips Substitute) |
| 2 | Levitate | immune to Ground moves; counts as not grounded |
| 3 | Huge Power / Pure Power | Atk ×2 |
| 4 | Guts | Atk ×1.5 while statused; burn halving ignored |
| 5 | Technician | power ×1.5 for moves ≤ 60 BP |
| 6 | Adaptability | STAB ×2 instead of 1.5 |
| 7 | Multiscale | damage taken ×0.5 at full HP |
| 8 | Sturdy | at full HP survive a KO hit with 1 HP; immune to OHKO moves |
| 9 | Speed Boost | +1 Spe each turn (order 28/2) |
| 10 | Moxie | +1 Atk after a KO |
| 11 | Regenerator | on switch-out heal `maxHP/3` (grid: on retreat) |
| 12 | Magic Guard | only direct move damage; no weather/status/recoil chip |
| 13 | Poison Heal | poisoned: heal `maxHP/8` instead of damage |
| 14 | Natural Cure | switching out cures status |
| 15 | Drought / Drizzle / Sand Stream / Snow Warning | on entry set Sun / Rain / Sand / Snow (5 turns) |
| 16 | Electric / Psychic / Grassy / Misty Surge | on entry set terrain (5 turns) |
| 17 | Swift Swim / Chlorophyll / Sand Rush / Slush Rush | Speed ×2 in Rain / Sun / Sand / Snow |
| 18 | Surge Surfer, Unburden | Speed ×2 in Electric Terrain / after item consumed |
| 19 | Blaze / Torrent / Overgrow / Swarm | matching-type move Atk/SpA ×1.5 at ≤ ⅓ HP |
| 20 | Thick Fat | Fire and Ice damage ×0.5 |
| 21 | Marvel Scale | Def ×1.5 while statused |
| 22 | Flash Fire | Fire immune; later Fire moves ×1.5 |
| 23 | Water Absorb / Volt Absorb / Dry Skin | heal `maxHP/4` from Water / Electric (Dry Skin also Fire ×1.25, Sun −`maxHP/8`, Rain +`maxHP/8`) |
| 24 | Storm Drain / Lightning Rod | Water / Electric immune, +1 SpA |
| 25 | Sap Sipper / Motor Drive | Grass immune +1 Atk / Electric immune +1 Spe |
| 26 | Solid Rock / Filter / Prism Armor | super-effective damage ×0.75 |
| 27 | Tinted Lens | resisted damage ×2 |
| 28 | Sniper | crit damage ×1.5 extra (stacks on 1.5) |
| 29 | Sheer Force | secondary effects removed, power ×5325/4096 |
| 30 | Iron Fist / Strong Jaw / Mega Launcher / Sharpness / Reckless / Tough Claws / Punk Rock | matching move class power ×1.2 / 1.5 / 1.5 / 1.5 / 1.2 / 1.3 / 1.3 |
| 31 | Pixilate / Aerilate / Refrigerate / Galvanize / Normalize | Normal moves change type and power ×4915/4096 |
| 32 | Analytic | power ×1.3 if moving last |
| 33 | Compound Eyes | accuracy ×1.3 |
| 34 | Hustle | Atk ×1.5, physical accuracy ×0.8 |
| 35 | Sand Veil / Snow Cloak | evasion ×0.8 in Sand / Snow |
| 36 | Rough Skin / Iron Barbs | contact attacker takes `maxHP/8` |
| 37 | Static / Flame Body / Poison Point | 30 % to paralyse / burn / poison contact attacker |
| 38 | Serene Grace | secondary-effect chance ×2 |
| 39 | Skill Link | multi-hit always max hits |
| 40 | Prankster | status moves priority +1 |
| 41 | Defiant / Competitive | on stat drop by foe +2 Atk / SpA |
| 42 | Unaware | ignores foe's stat stages when attacking/defending |
| 43 | Contrary / Simple | stage changes inverted / doubled |
| 44 | Fur Coat, Ice Scales, Fluffy, Water Bubble | Def ×2 / special dmg ×0.5 / contact ×0.5 (Fire ×2) / Water ×2 and burn immune |
| 45 | Steelworker | Steel moves ×1.5 |
| 46 | Magic Bounce | reflects reflectable status moves |
| 47 | Libero / Protean | user type changes to the move type (gives STAB) |
| 48 | Own Tempo / Inner Focus / Oblivious | immune to confusion / flinch / infatuation (+Intimidate) |
| 49 | Limber / Immunity / Insomnia / Water Veil / Magma Armor | immune to par / psn / slp / brn / frz |
| 50 | Shed Skin | 33 % cure each turn (order 5/3) |
| 51 | Trace / Download | copy foe ability / +1 Atk or SpA from foe's lower defense |
| 52 | Rock Head | no recoil |
| 53 | Pressure, Shadow Tag, Arena Trap | extra PP drain / trapping (low priority) |
| 54 | Cloud Nine / Air Lock | weather effects off |
| 55 | Stench | 10 % flinch on hit |
| 56 | Overcoat / Soundproof / Bulletproof | immune to powder moves / `sound` flag / `bullet` flag moves |
| 57 | Mold Breaker / Teravolt / Turboblaze | attacker ignores target abilities flagged `breakable` |
| 58 | Early Bird | sleep counts down twice |
| 59 | Quick Feet | ×1.5 Speed while statused, ignores paralysis drop |
| 60 | Persistent / Parental Bond / Gale Wings | Trick Room 7 and Tailwind 6 turns `[MOVES]` / second hit ×0.25 `[BA modifyDamage]` / Flying moves priority +1 at full HP |

Abilities with `flags.breakable` (Levitate, Sturdy, Multiscale, Thick Fat, Flash Fire, absorb abilities…) are ignored by Mold Breaker-family attackers `[ABIL]`.

## 8. PP / energy, move categories, multi-hit, recoil, drain, fixed damage, OHKO, Protect

| Topic | Rule | Source |
|---|---|---|
| PP | each move has `pp`; max PP = base × (1 + 0.2 × PP Ups up to 3) = ×1.6 max (Max-PP item ×8/5); using a move costs 1 (Pressure: 2). All moves at 0 PP → Struggle (typeless Physical 50 BP, accuracy always hits, recoil ¼ maxHP) | MOVES struggle (`pp:1,noPPBoosts`, `struggleRecoil`) |
| Categories | Physical (Atk vs Def), Special (SpA vs SpD), Status (no damage). Category is per move since Gen 4. Our `damage_class` column holds it | getCategory |
| Multi-hit | `multihit:[2,5]` → `sample([2,2,2,3,3,3,4,5])` = 2 hits 37.5 %, 3 hits 37.5 %, 4 hits 12.5 %, 5 hits 12.5 %; Skill Link 5; Loaded Dice 4–5. Fixed `multihit:2` (Double Kick, Bonemerang) and `3` with `multiaccuracy` (Triple Axel: accuracy rechecked per hit, power 20/40/60). Each hit rolls its own random factor and crit. 30 of our 532 damaging moves are multi-hit | BA multihit, MOVES |
| Recoil | `recoil:[n,d]` → `max(1, round(damageDealt × n/d))`: Double-Edge, Flare Blitz, Volt Tackle, Brave Bird 33/100 (1/3), Wood Hammer/Head Smash 1/3–1/2; Struggle ¼ maxHP; Rock Head negates (not Struggle) | BA recoil |
| Drain | `drain:[1,2]` → `round(damage × 1/2)` healed (Giga Drain, Drain Punch, Mega Drain); Draining Kiss/Oblivion Wing 3/4; Big Root ×1.3 | moves.ts |
| Fixed damage | `damage:'level'` → user level (Seismic Toss, Night Shade); `damage:n` (Dragon Rage 40, Sonic Boom 20); half current HP (Super Fang, Nature's Madness); Endeavor, Counter/Mirror Coat (×2 last damage), Psywave variable. They ignore stats, weather, STAB and crits but **respect type immunity** (`runImmunity` first) | BA getDamage |
| OHKO | Fissure, Guillotine, Horn Drill, Sheer Cold: accuracy 30 + (levelUser − levelTarget), fail if user level < target; return `maxhp` | BA accuracy, MOVES |
| Protect | priority +4; succeeds 1, then 1/3, 1/9 … (counter ×3, max 729); reset when a non-stall move is used or protect fails; negates moves with `flags.protect` (531 of 685 live moves); Feint, Phantom Force etc. bypass; King's Shield/Baneful Bunker/Spiky Shield/Burning Bulwark/Silk Trap/Obstruct add contact penalties | MOVES protect, COND stall |
| Charge / recharge | `charge` flag (9 moves): turn 1 charge, turn 2 hit (semi-invulnerable variants: Fly, Dig, Dive, Bounce, Phantom Force); `recharge` flag (8 moves, Hyper Beam…): skip next turn | MOVES flags |

## 9. The 18-type chart (Gen 9, no Stellar)

`[TYPES]` — rows = attacking type, columns = defending type. `2` = super effective, `½` = resisted, `0` = immune, `.` = neutral. Multiply per defending type.

| atk \ def | Nor | Fir | Wat | Ele | Gra | Ice | Fig | Poi | Gro | Fly | Psy | Bug | Roc | Gho | Dra | Dar | Ste | Fai |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Nor** | . | . | . | . | . | . | . | . | . | . | . | . | ½ | 0 | . | . | ½ | . |
| **Fir** | . | ½ | ½ | . | 2 | 2 | . | . | . | . | . | 2 | ½ | . | ½ | . | 2 | . |
| **Wat** | . | 2 | ½ | . | ½ | . | . | . | 2 | . | . | . | 2 | . | ½ | . | . | . |
| **Ele** | . | . | 2 | ½ | ½ | . | . | . | 0 | 2 | . | . | . | . | ½ | . | . | . |
| **Gra** | . | ½ | 2 | . | ½ | . | . | ½ | 2 | ½ | . | ½ | 2 | . | ½ | . | ½ | . |
| **Ice** | . | ½ | ½ | . | 2 | ½ | . | . | 2 | 2 | . | . | . | . | 2 | . | ½ | . |
| **Fig** | 2 | . | . | . | . | 2 | . | ½ | . | ½ | ½ | ½ | 2 | 0 | . | 2 | 2 | ½ |
| **Poi** | . | . | . | . | 2 | . | . | ½ | ½ | . | . | . | ½ | ½ | . | . | 0 | 2 |
| **Gro** | . | 2 | . | 2 | ½ | . | . | 2 | . | 0 | . | ½ | 2 | . | . | . | 2 | . |
| **Fly** | . | . | . | ½ | 2 | . | 2 | . | . | . | . | 2 | ½ | . | . | . | ½ | . |
| **Psy** | . | . | . | . | . | . | 2 | 2 | . | . | ½ | . | . | . | . | 0 | ½ | . |
| **Bug** | . | ½ | . | . | 2 | . | ½ | ½ | . | ½ | 2 | . | . | ½ | . | 2 | ½ | ½ |
| **Roc** | . | 2 | . | . | . | 2 | ½ | . | ½ | 2 | . | 2 | . | . | . | . | ½ | . |
| **Gho** | 0 | . | . | . | . | . | . | . | . | . | 2 | . | . | 2 | . | ½ | . | . |
| **Dra** | . | . | . | . | . | . | . | . | . | . | . | . | . | . | 2 | . | ½ | 0 |
| **Dar** | . | . | . | . | . | . | ½ | . | . | . | 2 | . | . | 2 | . | ½ | . | ½ |
| **Ste** | . | ½ | ½ | ½ | . | 2 | . | . | . | . | . | . | 2 | . | . | . | ½ | 2 |
| **Fai** | . | ½ | . | . | . | . | 2 | ½ | . | . | . | . | . | . | 2 | 2 | ½ | . |

Immunities by type: Normal→Ghost, Fighting→Ghost, Ghost→Normal, Ground→Flying, Electric→Ground, Psychic→Dark, Poison→Steel, Dragon→Fairy. Status/weather immunities: Fire (burn), Electric (par), Poison/Steel (psn/tox), Ice (frz, hail), Rock/Ground/Steel (sand). Extra: powder moves vs Grass, Prankster vs Dark (Gen 7+).

## 10. Data we have vs gaps

Read from `supabase/migrations/20261118000000_pokemon_build_ref.sql`, `…_pokemon_build_math.sql`, `…_pokemon_moveset.sql`, `…_pokemon_evolution_data.sql`, `supabase/seed/pokemon_build_v1.sql`, `scripts/pokemon-build/build-seed.mjs`, `docs/superpowers/specs/2026-11-08-pokemon-build-design.md`.

### What exists

| Table / source | Fields | Rows |
|---|---|---|
| `pokemon_species_base` | species 1..1025, base hp/atk/def/spa/spd/spe, growth, gender_rate, `abilities` jsonb `[{name, hidden, slot}]` | 1025 |
| `pokemon_moves_ref` | `move` (kebab id), `type`, `power`, `accuracy`, `pp`, `damage_class` (physical/special/status) | 797 moves |
| `pokemon_learnset` | species, move, method (level-up / machine / egg / tutor), level | 101 966 rows |
| `pokemon_machines` | quiz item id → move (about 13 TM/HM) | few |
| `pokemon_moveset` | per individual, slot 0..3 → move (default = 4 latest level-up moves) | per user |
| `pokemon_growth` + `pokemon_build(individual)` RPC | IVs, bonus_exp, level (cap 50+10×stars), nature, ability, gender, shiny, size, EV, **final stats[6]**, moves[4] | derived server-side |
| `pokemon_evolutions` | trigger, min_level, item, happiness, known move, etc. | for evolve feature |
| Client `src/components/pokemon-page/type-index.mjs` + `type-data.mjs` | species primary/secondary type (2 chars per dex id), 18 type colours and Vietnamese names | **not in Postgres** |
| Local PokéAPI cache `.superpowers/pokeapi-build/move/*.json` | full `/move` payloads incl. `priority`, `target`, `effect_chance`, `meta` (ailment, ailment_chance, flinch_chance, stat_chance, crit_rate, drain, healing, min/max hits, min/max turns, category), `stat_changes` | 797 files (not shipped to engine) |

The engine can already compute real Gen 9 stats (spec formula) and knows the move's type, power, accuracy, PP, category.

### What the engine needs that is missing

| Need | Status | Where to get it |
|---|---|---|
| Move `priority` | **missing** in `pokemon_moves_ref` (54 of our moves have non-zero priority) | PokéAPI `priority` (in local cache) |
| Move `target` (single / all adjacent foes / all adjacent / self / field) | **missing** | PokéAPI `target.name` (565 `selected-pokemon`, 92 `user`, 55 `all-opponents`, 20 `all-other-pokemon`, 20 `entire-field`, 11 `users-field`, 4 `opponents-field`…) or PS `target` |
| Secondary-effect chance and kind (burn/par/flinch/stat drop %) | **missing** | PokéAPI `meta.ailment`, `meta.ailment_chance`, `meta.flinch_chance`, `meta.stat_chance`, `stat_changes`, `effect_chance`; PS `secondary` also has self-boosts (175 of our moves have a secondary) |
| Status-move effects (inflict status, stat boosts, heal, weather, terrain, hazards, screens, protect) | **missing** (264 of 797 are `status`; only the 6 columns exist) | PokéAPI `meta.category` gives a coarse class (`ailment` 31, `net-good-stats` 67, `field-effect` 15, `whole-field-effect` 17, `heal` 14, `unique` 102, …) but not exact numbers; PS `moves.ts` has the executable truth |
| Crit ratio, multi-hit range, recoil/drain fraction, healing fraction, min/max turns | **missing** | PokéAPI `meta.crit_rate`, `min_hits`, `max_hits`, `drain` (negative = recoil), `healing`, `min_turns`; counts in our set: crit 23, multihit 30, recoil 11, drain 12, OHKO 4 |
| Move flags (contact, bullet, sound, wind, pulse, punch, slicing, distance, protect, defrost, charge, recharge…) | **missing and not in PokéAPI `/move`** | PS `moves.ts` `flags` only (contact 252 of our damaging moves) |
| Special-case logic (Counter, Fake Out first-turn, Fling, Weather Ball, Facade, Knock Off, hidden-power-style...) | missing | not data; hand-written per move (~100–150 worth doing) |
| Gen filter | 138 of our 797 moves are `isNonstandard` ("Past") in current PS Gen 9 data; `vice-grip` has PS id `visegrip` (id-mapping gap) | decide whether engine allows them; PokéAPI keeps them with old Gen values |
| 77 of 797 cached moves have no `meta` (newer moves) | gap | fall back to PS data |
| Species **types** server-side | **only in client files**, not in the DB | derive from `type-index.mjs` or add `type1/type2` column from PokéAPI `/pokemon` (already fetched by `build-seed.mjs`) |
| Weight, height | missing (Low Kick, Heavy Slam, Grass Knot) | PokéAPI `/pokemon` |
| Abilities | only **names** per species (`name`, `hidden`, `slot`); **no ability table, no effect data** | PS `abilities.ts` is code, not data; engine must implement each as hooks (shortlist §7) |
| Held items | **no held-item table**; `quiz_items` (Rare Candy, TMs, bottle caps…) are consumables for build; individual has no `held_item` | new table + column; item effects hand-coded (shortlist §7) |
| Natures | derived in SQL (`% 25`, 25-nature table) and embedded in `stats[]` | already usable |
| Battle state: current HP, status, PP per move, boosts, volatiles | none persisted (correct: battle-local) | engine state |
| PP Ups | not modelled; `pp` column is base PP | engine can use base PP or a flat energy pool |

Practical plan: write `scripts/pokemon-battle/build-battle-data.mjs` that reads the local PokéAPI cache and the PS `moves.ts` snapshot and emits a **static JSON/.mjs data file** (`moves`, `types`, `species types`), shipped to client and server as ESM beside the engine, instead of adding Postgres columns. Server stays the authority by importing the same file; Postgres keeps `pokemon_build()` for stats/moves.

## 11. Mapping the rules onto the 3×5-per-side grid

Assumption: each side is 3 lanes (rows) × 5 columns (depth); column 0 is the cell nearest the opponent's side, so the cross-net distance between two Pokémon = `colA + colB + 1` cells (same lane) plus `|laneA − laneB|` lateral cells. Keep the **official damage formula unchanged** and add the grid as a few extra fixed-point modifiers at the existing seams (accuracy step §3 and "other" step 9 §1) so the core stays verifiable.

### Move classes from official data

Classification rule (precedence top to bottom), computed from PS `target` and `flags`, applied to our 532 damaging moves:

| Class | Rule | Count (our DB) | Examples | Grid behaviour |
|---|---|---|---|---|
| **area** | `target` ∈ {`allAdjacentFoes`, `allAdjacent`} (44 + 18 = 62; PokéAPI `all-opponents` 55, `all-other-pokemon` 20 include status) | 62 | Earthquake, Surf, Rock Slide, Blizzard, Discharge, Heat Wave, Boomburst | hits every enemy in a pattern (whole front column(s) or 3×3 around target cell); official spread ×0.75 applies when it hits ≥ 2 targets; lateral movement does not dodge, leaving the pattern does |
| **homing** | `accuracy: true` (never miss / `alwaysHit`) and not area | 17 | Swift, Aerial Ace, Aura Sphere, Shadow Punch, Magical Leaf, Shock Wave, Feint Attack, Disarming Voice | tracks target; ignores lateral dodge; only distance damage penalty applies |
| **melee** | `flags.contact` (not area, not homing) | 240 | Tackle, Close Combat, Flare Blitz, Extreme Speed | must be within reach (same/adjacent lane, ≤ 1–2 cells); otherwise the user must move first or the move fails with no PP spent; no range penalty inside reach |
| **line** | single `target` `normal`/`any`/`randomNormal`, non-contact, non-homing | 211 | Flamethrower, Thunderbolt, Ice Beam, Shadow Ball, Hydro Pump, Stone Edge | travels along the user's lane to the first occupied cell; **lateral dodge**: if the intended target left the lane on this turn the shot misses unless another Pokémon is in the lane (then it hits that one); accuracy and damage reduced by distance |
| **long range** | `target: 'any'` (23 moves) or `flags.distance` (22 moves) | subset of line | Air Slash, Aura Sphere, Dark Pulse, Dragon Pulse, Brave Bird, Fly | no damage/accuracy range penalty (official: can target non-adjacent Pokémon in triples) |
| **non-spatial** | `target` self / allySide / foeSide / all / allies; all Status with `self` | 264 status moves | Swords Dance, Recover, Stealth Rock, Trick Room, weather, terrain | no distance modifiers; field effects apply to a whole side or whole grid |
| **sound / wind / bullet / pulse** | flags `sound`(30) `wind`(17) `bullet`(19) `pulse`(7) | subsets | Hyper Voice, Air Cutter, Shadow Ball, Dark Pulse | optional: `sound` ignores Substitute and blocks, `bullet` can be blocked by a "block" cell, `pulse` gets +range; not needed for v1 |

Counts come from `supabase/seed/pokemon_build_v1.sql` move names matched to PS `moves.ts` ids (796 of 797 matched; `vice-grip` has the PS id `visegrip`).

### Distance → damage and accuracy (caps)

Let `d` = Manhattan distance in cells between user and target (same lane, no lateral). Official fixed-point style:

| Class | Optimal range | Per cell beyond | Cap |
|---|---|---|---|
| melee | ≤ 1 | not allowed beyond reach (2) | no modifier inside reach |
| line | 1–3 | accuracy ×0.95 and damage ×0.96 per cell | accuracy floor ×0.75, damage floor ×0.85 (so ranged moves never fall below 0.85) |
| area | all pattern cells | damage −5 % per cell from the aim point | floor ×0.75 (plus official spread 0.75 once ≥ 2 hit) |
| homing | any | damage ×0.97 per cell | floor ×0.85; accuracy unchanged (it never misses) |
| long range | any | no penalty | — |

- Apply the distance **accuracy** factor as a fixed-point `[ACC]` modifier next to Wide Lens/Compound Eyes (§3) and the **damage** factor as one extra entry in the final `ModifyDamage` chain (§1 step 9) so rounding follows the engine's single `modify`.
- Lateral dodge, deterministic: a Pokémon that changes lane during the turn is treated as +1 evasion stage against `line` moves resolved after its move; if it moved before the attacker acts, line shots aimed at the old cell miss (no roll, `miss: 'dodged'`). Homing, area and melee ignore this rule. It uses the official evasion table (§3) so Gen-style `Evasion` items and abilities (Sand Veil etc.) stack naturally.
- Turn order is untouched: priority → Speed (§2). Movement actions need an order class (put them in the "switch" class: before moves) so dodges resolve before attacks; ties still use the seeded shuffle.
- Cap summary: extra distance modifiers never stack more than a combined ×0.64 damage and ×0.75 accuracy; STAB, type, crit and stat stages stay exactly official.

### Open questions for the design

1. Do 3×5 cells belong to each side (6 lanes of depth total) or is it one shared 3×10? Distances above assume the former.
2. Are movement and attack separate actions in one turn, or does a move carry an implicit reposition? This decides the ordering of dodges.
3. Doubles-style spread (0.75) only when ≥ 2 targets are actually hit.
4. Which of the 138 "Past" moves we keep.
