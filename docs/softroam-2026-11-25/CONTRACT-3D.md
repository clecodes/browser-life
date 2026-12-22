# Soft Roam 3D, Phase A: the contract

Date: 2026-11-28, brought up to date on 2026-11-29 for the cube worlds. Rule version `R3_RULE_VERSION = 2` (2 since 2026-11-28: short vectors take their length at 64 times the scale, section 1; the version word is part of every digest, so every digest moved with it).
Reference: `packages/softroam3d-ref/src/kernel.ts` (the CPU twin), on top of the shared helpers in `int.ts`, `layout.ts`, `digest.ts` and `render-layout.ts`, with the named worlds in `presets.ts`. Plan: `PLAN-3D-WEBGPU.md`. The rules are Phase A's; the geometry they run on is no longer only Phase A's aquarium (128 x 128 x 32, cap 8192).

**The cube worlds (2026-11-29) did not change the rule version.** A world may now be up to 512 tiles on a side and 512 tall with up to 131,072 cell slots, keep its food and scent on voxels of 2, 4 or 8 tiles (`fieldTiles`, section 2), and hold up to 2^30 matter (section 1). Every world the earlier bounds allowed steps exactly as it did: no pinned digest moved (`test/pins.test.ts`, all of 2-tile worlds), and a config with `fieldTiles: 2` is the same world as one without the key, by digest, params key and snapshot (tested). What is new is reached only by a larger world: the field grid at 4 or 8 tiles, the spring guard for a bond the height of a 512-tile column (section 4.4), the hold on the founders' gap (section 5) and the per-config check on matter (section 1).

This document states the rules precisely enough to port them to WGSL. Where it and the code disagree, the code is the specification and this document is wrong.

## 1. Arithmetic

- All dynamics use 32-bit integers. A product is `Math.imul` (WGSL `*` on `i32`/`u32`), results are brought back with `| 0` or `>>> 0`, and divisions use `idiv` (truncates toward zero; `x / 0 = 0`; `INT_MIN / -1 = INT_MIN`), `udiv` and `umod` (`x / 0 = 0`, `x % 0 = 0`). `>>` on a signed value is arithmetic, as in WGSL.
- Roots: `isqrt32` (16 rounds of the bitwise method). The CPU kernel uses `isqrtFast(n) = floor(sqrt(n))` in doubles, which is bit-identical to `isqrt32` for every u32: the double square root is correctly rounded, and `sqrt((r+1)² - 1)` is at least 2^-17 below `r + 1 <= 2^16`, far beyond the rounding error there. Tested at every `k²` and `k² - 1` up to 2^32 and on 40,000 draws. The WGSL twin runs `isqrt32`.
- Every hash `% n` is `umod`. Hashes are u32. The wear test compares unsigned.
- **Unit vectors** of a world delta or of a per-body sum go through `shiftFor(v)`: the smallest right shift after which every component's magnitude is at most 16382, with no cap on the count. Then `v >> s` (rounding toward minus infinity) is within R3_MAX_DELTA, so `nearSq` never refuses it and a component times 2^14 stays under 2^28. The shared `stretchShift` (`int.ts`) has no cap on its count either since the cube worlds (it used to stop at four shifts, enough for a 128-tile world; a 512-tile column needs six), but it shifts magnitudes down to 16383 and so leaves no room for the rounding of a signed shift; the kernel keeps its own `shiftFor`.
- **Short vectors** (rule version 2). A floored length `l = isqrt(|v|²)` is short of the true length by under one unit, so a direction `v · 16384 / l` is too long by a factor under `1 + 1 / l`: harmless at `l >= 128`, but at (1, 1, 0) it is (16384, 16384, 0). So wherever a direction is formed from a floored length (`R3_SHORT = 128`):
  - `unitQ14(v)`, the Q14 unit of any i32 delta: `s = shiftFor(v)`, `n = |v >> s|²`, `l = isqrt(n)`; false (nothing written) at `l = 0`. At `l >= 128` the unit is `(v >> s) · 16384 / l`, as at rule version 1. At `0 < l < 128` (then `s = 0` and each component is under 128 in magnitude) the length is taken at 64 times the scale, as the contact normal does: `(64 v) · 16384 / isqrt(4096 n)`, with `4096 n < 2^26` and `|64 v| · 2^14 < 2^27`. Every division is `idiv` (toward zero).
  - **Bound:** the unit is never more than 1/128 too long (at `l >= 128` by the floor; in the short tier the scaled root is at least 128 when `n >= 4`, and at n = 1, 2, 3 the excess is exactly 0, 0.57% and 0.77%, checked exhaustively for every short delta) and is under 2 units short (the three truncations). Its direction is within 2^-11 of the true one (a shift costs under `sqrt(3) / 8191`). So (1, 1, 0) gives (11650, 11650, 0), (1, 0, 0) gives (16384, 0, 0) and (3, 4, 0) gives (9830, 13107, 0).
  - The same short tier is used by the spring direction (section 4.4) and by the birth frame's horizontal perpendicular (section 4.5), and `unitQ14` gives the birth frame and the chase unit toward an aim (sections 4.5 and 4.3). The contact normal keeps its own rule (64 times the scale under `d² = 16384`, else 8 times, for `d² < D²`), which agrees with `unitQ14` on every delta under 128.
  - Unchanged on purpose: `unitOf`, the unit of a per-body contact sum (its boxed rule already requires `l >= ceil(count · 256 / 2^s) >= 256` unshifted); the velocity clamp (it rounds its root up and divides only when `|v| > vMax`); the thrust rescale (it divides only when `|u|² > 1024²`, so `l >= 1024`); and the angles `pitchOf(isqrt(dx² + dz²), dy)` of an aim and of a released daughter, which floor a horizontal leg fed into `angle10` rather than divide by it.
  - Every delta at least 128 long (or shifted) gives exactly the result of rule version 1. With the version word left at 1, the new rule left every pin, and every golden end digest but three (the coincident-pair pile and the two fuzz cases), as they were.
  - How often it fires (measured 2026-11-28 on seed 1's 12,000-step default year, the only seed measured): no birth-frame delta was under 128 units (173,032 `unitTo` calls at rule version 1, shortest about 503 units), and no spring length was under 128 (182.5 million calls, shortest 267). But a nearly vertical frame (horizontal part under 128) formed 5 times at rule version 1, and at step 7,090 a cell turned a daughter off one, (-48, 16384, 32), through the perpendicular's short branch: a newborn landed 6 units off, and the run differs from there (census lines equal through step 7,000, different from step 8,000 on).
- Config fractions become integers once, in `roam3dParams`, by `Math.round(x * 2^k)`. `roam3dParams` (and so `validateRoam3dConfig`, the world and `Roam3dGpu.create`) refuses a key the config does not have (`R3_CONFIG_KEYS`, tied to the `Roam3dConfig` type), so a misspelt control is never silently ignored; a known optional key present as `undefined` is the same as absent. The step reads only `Roam3dParams` (section 9). Those are the uniforms the GPU twin uploads.
- Serials (`cid`) stay below 2^31, so `i32` and `u32` comparisons agree. A birth that would pass `R3_CID_MAX` does not happen.
- **Matter bound:** `1 <= matter <= R3_MATTER_MAX = 2^30`. Stores, the reservoir and every field amount are compared as i32 on both twins, so the total must stay under 2^31. Three products take an amount of matter and are formed as u32. Each must fit a u32 (at most 2^32 - 1), which depends on the config, so `roam3dParams` checks all three for each config and refuses the matter otherwise, naming the product and the most it allows:
  - **sink:** `matter · sinkQ10 <= 2^32 - 1` (a water voxel holds at most the matter; section 4.6);
  - **flow:** `matter · flowQ10 <= 2^32 - 1` (a store difference is at most the matter; section 4.5);
  - **a crowded split:** `bite · min(matter, cap · bite) <= 2^32 - 1`. An ask is at most `bite <= 4 birthStore <= 1024`, and the product ask times food is formed only when the food is under the asks of that place, which sum to at most `cap · bite` (section 4.5).

  The check is made once in doubles, where it is exact: every factor is a whole number under 2^31. At the default sink of 1/32 (`sinkQ10 = 32`) the sink product binds first and allows 134,217,727; the default flow of 1/64 (`flowQ10 = 16`) would allow 268,435,455, and the default bite of 3 never binds. The default aquarium uses 600,000 and the two large cubes 9,600,000. The products between 2^31 and 2^32 are read as u32 on both twins (the CPU forms them with `Math.imul` and reads the bit pattern with a mask or an unsigned shift); each is tested on a product between 2^31 and 2^32, the sink one at the most the default config allows (`test/cube.test.ts`).
- **No store goes below zero.** Every transfer out of a store is held to what the store holds as the stage reads it: the move and swim cost is not paid (and the cell does not thrust) when it exceeds the store; upkeep is held to the store; touch takes at most `floor(store / takers)` per taker from a snapshot; flow gives at most `floor(store / giving links)` per link from a snapshot (section 4.5); division gives half. Food leaves a voxel or tile only as eaten (the shares sum to at most the food) or sunk, settled or recycled (each at most what is there). So `die` adds a non-negative store to an unsigned water voxel.

Bounds on individual products are given beside each product in the code. The ones that matter:

| Where | Product | Bound |
|---|---|---|
| pair distance | `dx² + dy² + dz²`, every axis under D = 1024 (rejected first) | < 2^22 |
| any other near test | `nearSq`: any axis over 16383 returns `R3_FAR` | < 2^30 |
| bond/brace spring | delta capped per axis at 4 L = 4096 by `delta * 4096 / max\|delta\|`. A delta of 2^19 on an axis (only `dy`, floor to surface of a 512-tile column) is halved first, so `\|delta\| < 2^19` and the product is under 2^31 (section 4.4); then `(len - rest) * delta` | < 2^26 |
| contact normal | `dx * sc * 16384 / isqrt(d2 * sc²)`, sc = 64 if d2 < 16384 else 8 | < 2^27 |
| projection | `h · unit` with `\|h\| <= 2^14`, unit Q14 | < 2^30 |
| velocity clamp | `\|v\|² <= 3 · 2^28` after halving to 16384 | < 2^30 |
| scent read | `trilerp10` on values `<= R3_SCENT_MAX`; slope `(e - w) * gain * 1024 / (e + w + 1)`, computed only when `\|e - w\| gain < e + w + 1 <= 2^21` | < 2^31 |
| buoyancy | `(home - y) * liftK`, `\|home - y\| <= 2^19` (a 512-tile column), liftK <= 1024 | <= 2^29 |
| neutral height | `udiv(liftSum, size) * spanY`, a mean lift of at most 1024 times `spanY <= 2^19` (the same product places a founder) | <= 2^29 |
| per-body sums | `turnSum`, `liftSum` and the thrust sum T: at most 1024 a cell over at most 2^17 cells | <= 2^27 |
| torus delta | `wrapDelta(a, b, span)`: `a - b + span/2`, exact for any span up to 2^30; the widest ring is 2^19 units | < 2^31 |
| sink, flow, crowded split | an amount of matter times `sinkQ10`, times `flowQ10`, or an ask times a place's food: u32 products, checked per config (matter bound above) | <= 2^32 - 1 |
| contact sums | normals are added at 1/16 (`<= 1024` each) | wrap only past 2^21 pressing contacts on one body (deliberate: the sum is then meaningless but still the same on both twins) |
| recycle | `floor(f * rq / 65536)` as `(f >> 16) rq + ((f & 0xffff) rq >>> 16)`, with `rq <= 65535` and `f <= 2^30`: the high product is under 2^30 and the low one is held as a u32 | < 2^32 |
| founder spacing | `dx² + dz²` with both magnitudes under `gap <= R3_GAP_MAX = 46340` (section 5) | < 2^32 |

## 2. Geometry and state

- Units: R3_U = 1024 to a tile. A cell is a sphere of diameter D = 1024 (radius 512). x and z wrap on `[0, size·U)`. y runs over `[0, height·U]`, held there, and does not wrap.
- **Bounds** (`roam3dDims` in `layout.ts` refuses anything else):
  - `size`, the side of the torus: a power of two from 16 to 512 (`R3_SIZE_MAX`);
  - `height`: a power of two from 8 to 512;
  - `cap`, the cell slots: a power of two from 256 to 131,072 (`R3_CAP_MAX`);
  - `fieldTiles`, optional, the side of a field voxel in tiles: 2, 4 or 8. Absent means 2, and 2 and absent are the same world. Only an absent key takes the default: null, a string or any other number is refused. The size must be at least `8 · fieldTiles` and the height at least `4 · fieldTiles`;
  - at most 2,097,152 field voxels (`R3_FIELD_VOXELS_MAX`, 128 cubed), `fieldCount = (size/T)²(height/T)`. A 512-tile cube has eight times that many 2-tile voxels, so it needs `fieldTiles` 4 or 8.
  - So the widest ring is 2^19 units and the tallest column 2^19 units; the arithmetic bounds in section 1 are stated for those.
- **Four grids** lie over the same volume (from `layout.ts`):
  - floor tiles, `size²`, index `tz·size + tx`;
  - coarse voxels of 2 tiles, `(size/2)(height/2)(size/2)` = `cx·cy·cz`, index `(vy·cz + vz)·cx + vx`. A spatial-hash bucket is a coarse voxel, **in every world**: which cells share a bucket's neighbourhood is part of the rules (bare sides, held lattice places, brace partners, section 4.5), so buckets do not grow with `fieldTiles`;
  - field voxels of `T = fieldTiles` tiles, `(size/T)(height/T)(size/T)` = `fx·fy·fz`, index `(vy·fz + vz)·fx + vx`: the food in the water and the scent. `fieldLog = log2(T)` (1, 2 or 3) and `fieldShift = 10 + fieldLog` is the right shift from units to a field voxel coordinate. At `T = 2` a field voxel is a coarse voxel, index for index. At 4 or 8 it holds 8 or 64 buckets: bucket `(bx, by, bz)` lies in field voxel `(bx >> k, by >> k, bz >> k)`, `k = fieldLog - 1`, and every cell of the voxel lies in exactly one of them;
  - super voxels of 4 tiles, `(size/4)(height/4)(size/4)`, same index order: the occupancy mask sight uses.
- **Named worlds** (`presets.ts`, one list for both twins, the tools and the lab, so a name means the same config and the same founders everywhere):

  | World | size x size x height | cap | fieldTiles | matter | patchFood, patchEvery, startPatches | founders |
  |---|---|---|---|---|---|---|
  | `tank` | 128 x 128 x 32 | 8,192 | absent (2) | 600,000 | 3000, 6, 40 | 160 |
  | `cube128` | 128 x 128 x 128 | 32,768 | absent (2) | 2,400,000 | 3000, 2, 160 | 640 |
  | `cube256` | 256 x 256 x 256 | 131,072 | 4 | 9,600,000 | 12000, 2, 160 | 2,560 |
  | `cube512` | 512 x 512 x 512 | 131,072 | 8 | 9,600,000 | 12000, 2, 160 | 2,560 |

  `tank` is exactly `defaultRoam3dConfig()` with its 160 default founders (tested key for key). The cubes keep every other rule number of the tank; each has a 64 x 64 x 64 field grid. Their amounts keep the tank's ratios (73.24 matter a slot, one founder to 51.2 slots, a fifth of the matter in the patches at step 0). What stands behind them is in section 11: one first trial each, no gate result.
- **Scalars:** `step`, `nextCid`, `reservoir` (and an empty `extra`).
  - `step` is a **u32**. The step ends with `step = (step + 1) mod 2^32`, so 0xffffffff is followed by 0. Nothing in the state can tell step 0 after the wrap from step 0 at the start: both skip the scheduled patch (section 4.6), and the patch phase jumps at the wrap (2^32 mod patchEvery is 4 for 6). `since` is held as the low 32 bits of a step and the seal test is `(step - since) mod 2^32 < seal`, so the seal runs across the wrap (and would re-arm 2^32 steps after a release). No other field holds a step.
- **Fields:** `floorFood` (per floor tile, `size²` entries), `waterFood` (per field voxel, `fieldCount` entries), and `scent` (per field voxel, `<= R3_SCENT_MAX`).
- **Cells:** one `Int32Array` of `cap` entries per field, in `CELL_FIELDS` order. A dead slot is 0 in every field. A live cell's empty link (`mother`, `braceK`) is `-1`.

| Field | Meaning |
|---|---|
| alive, cid, x, y, z, vx, vy, vz, store, kind, mother, root, yaw, pitch | the shared core (`R3_CORE_FIELDS`); v in sixteenths of a unit per substep; root = slot of the lowest cid in the body |
| remX, remY, remZ | sub-unit remainder of motion, -15..15 |
| turnYaw, turnPitch | the body's turn still to make (copied to every cell) |
| gChase, gDrive, gTurn, gLift | genes, each -512..512 |
| plan0..plan7 | the plan, 16 entries of 16 bits, entry 2k in the low half of word k |
| mode, made, orient, gx, gy | plan state: current mode, the mother's mode that made the cell, lattice facing 0..3, lattice place |
| fam, since | founder family; the step the body was released (founders: the step placed) |
| brace0..3, braceRest0..3 | brace partner slot or -1, rest length |

Nothing else carries state from one step to the next. The labels, buckets, per-body sums and the cid order are all rebuilt from these.

**Snapshots.** `snapshot()` copies the state with the geometry (`size`, `height`, `cap`, and `fieldTiles` when it is not 2) and `paramsKey = roam3dParamsKey(params)` (every `Roam3dParams` integer, in order, as `key=value` joined by commas; it includes the seed). `fieldTiles` is geometry and no part of the params, so the snapshot's own key is what ties `waterFood` and `scent` to their grid (the digest covers array lengths, not geometry). A world without `steer` (steerOn 0) leaves that entry out of the key and a world with it writes `steerOn=1`, so a key made before the option existed still restores. A world with `wearShelter` absent (0) leaves that entry out of the key (section 4.8), so its key is the one it had before the option existed. A 2-tile world leaves the key out, so its snapshot has exactly the keys it had before `fieldTiles` existed; a snapshot without the key reads as 2, and nothing else does. `restore(snapshot)` checks everything before the first write and refuses, leaving the world untouched, any state the step cannot hold. The check is one function, `checkRoam3dState`, which `Roam3dGpu.upload` runs too (before its first buffer write), so neither twin is ever handed a state that takes an index out of range. It refuses:
- a geometry (`size`, `height`, `cap`, `fieldTiles`) or params key other than the world's;
- `step` not a whole number from 0 up (it is then taken mod 2^32), `nextCid` not in `[1, R3_CID_MAX + 1]`, `reservoir` not in `[0, matter]`;
- a cell field that is not an `Int32Array` of `cap`, a field that is not a `Uint32Array` of its length (`floorCount` for the floor, `fieldCount` for the water and the scent: the field grid, not the bucket grid), a scent value past R3_SCENT_MAX;
- a dead slot with a nonzero field, `alive` not 0 or 1, live serials that repeat or are not in `[1, nextCid)`;
- a live cell outside the bounds every step keeps:
  - x, z in `[0, spanXZ)`; y in `[0, spanY]`;
  - each of vx, vy, vz within vMax, and `vx² + vy² + vz² <= vMax²` (the speed clamp keeps both);
  - remX, remY, remZ in `[-15, 15]`;
  - yaw in `[0, 1023]`; pitch in `[-220, 220]`; turnYaw, turnPitch within `R3_TURN_MAX = 32000` (the clamp in commands);
  - genes in `[-512, 512]`; store in `[0, matter]`; kind 0..2 (0 without kinds); fam 1..65535;
  - mode and made 0..15; orient 0..3;
  - every plan entry (each 16-bit half of plan0..plan7): bits 14 and 15 clear, act 0..8, kind 0..2 (0 without kinds);
- a mother that is not -1 or a live slot other than the cell;
- a brace that is not -1 with rest 0, or a live slot other than the cell, listed once in the cell's four places, braced back exactly once with the same rest, that rest one of 1024, 1448, 2048;
- a root that is not a live slot that is its own root. Roots are not otherwise checked against the links: the first stage of every step, labelBodies, recomputes every live cell's root on both twins before anything reads it (no pass before `labSet` reads `root`). A stricter rule (root = the lowest cid of the component) would refuse a state the step leaves after a labelling that did not converge, and would refuse hand-built states whose links were added after founding;
- matter that does not add up exactly.
gx, gy (lattice places) and since (a u32 step) take any i32. Every sum and difference of lattice places (the division target, the exposure test, brace matching, a kept daughter's place) is an i32 that wraps, on both twins: the CPU brings each back with `| 0`, as WGSL's i32 arithmetic does (third review, 2026-11-28: at 1f45c7b6 the CPU formed `gx + 1` in doubles, so a body across the i32 seam was judged differently on the twins). `packages/softroam3d-ref/test/review3.test.ts` checks that shifting every lattice place by a constant across the seam changes nothing else in a run, and the native golden runs seam cases and a fuzz of extreme accepted values (lattice places at both i32 ends, cids at the top of their range with `nextCid` reaching 2^31, `since` at both ends, positions on the wrap and at both walls, stores and velocities at their bounds). `Roam3dGpu.upload` also refuses a world whose `step` is not a u32 (the kernel keeps it one; `restore` reduces it). Every bound is one the step keeps from founders, so no state the kernel produces is refused; `test/restore.test.ts` checks the state at every step of six runs (small seeds 1 and 2, HUNT seeds 1 and 7, the control keys, the default aquarium) and asserts the runs met braces, mother links, deaths, braces cut by a death, reused slots, shells and mouths, then refuses one edit per rule (matter kept exact) with the world untouched. A restored world steps exactly as the world the snapshot came from, which is tested.

As defence in depth, `planAt` masks the mode to 4 bits on both twins, and in WGSL `rootOf` masks a root, and `brace()` and `motherOf()` mask a link (keeping -1 for none), into `[0, cap)`. None of them changes a state the check accepts (the golden digests are unchanged); they keep every index a cell field feeds in range on any input. The root and link masks have no CPU counterpart: the CPU relies on the check alone (an out-of-range slot there reads `undefined`, not another field). Indices read from scratch (aim targets, touch picks, brace partners, first daughters) are slots the passes themselves wrote.

The **digest** is `roam3dDigest({step, nextCid, reservoir, extra: []}, CELL_FIELDS, cells, fields)`: every slot of every field, then the three fields.

## 3. Hash channels

Every draw is `roamHash(seed, step, key, ch)` or the symmetric `pairHash(seed, step, cidA, cidB, ch)`.

| ch | Name | Key | Use |
|---|---|---|---|
| 1 | PATCH | 0 | scheduled patch centre, a field voxel: vx = h mod fx, vz = (h >>> 16) mod fz (16 bits of the draw; fz is at most 256) |
| 15 | PATCH_Y | 0 | scheduled patch layer, a field layer: snowLo + h mod (fy - snowLo) |
| 40 | FOUND | k | start patch k centre (step 0) |
| 41 | FOUND_Y | k | start patch k layer |
| 43, 44, 45 | FOUND+3/+4/+5 | try / founder | `foundRoam3d` positions x, z and founder lift (founding only, host-side, not the step) |
| 2 | COST | cid | rounding of the move + swim cost |
| 3 | TURN | root cid | turn event: `(h & 0xffff) < turnQ16` |
| 4 | TURN_YAW | root cid | yaw turn added: `h mod 513 - 256` |
| 10 | TURN_PITCH | root cid | pitch turn added: `h mod 257 - 128` |
| 5 | HEAD | cid | founder heading: yaw = h & 1023, orient = (h >>> 10) & 3 |
| 6 | ORDER | cid | division priority |
| 7 | UPKEEP | cid | rounding of upkeep |
| 8 | WEAR | cid | wear: dies when `h < wearQ32` (u32) |
| 9 | BRACE | pair (daughter, partner) | brace ranking |
| 11 | SETTLE | bottom field voxel index | start tile of the settling remainder, among the T² tiles under the voxel |
| 12 | RECYCLE | tile index | rounding of floor recycling |
| 13 | EAT_WATER | cid | remainder rank in a crowded field voxel |
| 14 | EAT_FLOOR | cid | remainder rank on a crowded tile |
| 16 + g | MUT | mother cid | gene g (0 chase, 1 drive, 2 turn, 3 lift) copy error (16 to 19) |
| 20 | SINK | field voxel index | rounding of the sinking share: one more unit when `(h & 1023) <` its fraction |
| 21 | GROUND | ground number (step slot: the hold, floor(t / groundsHold)) | the field column of a feeding ground for one hold (section 4.9; drawn only with `grounds`) |
| 22 | GROUND_DIR | ground number (step slot 0) | the direction a drifting ground slides, the draw's low two bits: 0 +x, 1 -x, 2 +z, 3 -z (section 4.9; drawn only with `groundsDrift`) |
| 30, 31, 32 | PLAN, PLAN_NEW, PLAN_FIELD | mother cid | plan copy error: whether and which mode; new value; which field |
| 42 | BITE | cid | HUNT: rounding of a lone shell's bite |
| 50 | TOUCH | pair | HUNT: contact ranking |
| 60 | SIGHT | pair (mouth, target) | HUNT: sight tie-break |
| 100 + sub | PAIR | pair | direction of a pair at zero distance in substep `sub` |

A direction from a hash `h` is yaw `h & 1023` and pitch `umod(h >>> 10, 441) - 220`, through the Q14 heading vector (section 4.3).

## 4. The step

```
labelBodies → bodyStats → commands → 4 × (buildHash, mechanicsSubstep)
→ buildHash → eatWater → eatFloor → upkeep → [touch] → flow → die (→ labelBodies)
→ divide → snow → fieldsStep → step = (step + 1) mod 2^32
```

Each stage below reads the state the previous stage left. Within a stage, "from a snapshot" means every read of another cell's value uses the value as the stage started. Every write is either to the cell's own slot or a commutative sum, min or OR keyed on a slot, voxel, tile or root.

### 4.1 buildHash

The live cells are put in buckets (their coarse voxel of 2 tiles, y held inside the column), each bucket a contiguous run. Every bucket is rebuilt from current positions: before each substep and before life. With `sight`, the super-voxel occupancy mask is set as well. On the CPU a run is in ascending cid; on the GPU twin it is in whatever order its threads arrive (section 11). Neither the order the runs lie in nor the order within a run matters: no stage depends on either (every in-bucket choice is by a total order on hash and cid). Buckets stay 2 tiles whatever `fieldTiles` is; only the food and the scent live on the field grid.

**No bucket bound.** A bucket holds every live cell in its voxel, however many: there is no cap and nothing is ever truncated. Every scan below runs over the **full contiguous sorted range** of each bucket it visits. The cost of the pair scan in one bucket is quadratic in its count (8,192 cells in one bucket would be about 33.5 million pair checks a substep); that is a cost, never a change of result. Where a stage keeps only a few of the cells it meets, it keeps a fixed number by a total order: touch keeps the four least by `(pairHash(TOUCH), cid)`, a brace request the four least by `(pairHash(BRACE), partner cid)`, a grant the free places' worth of least `(pairHash(BRACE), daughter cid)`, and sight the one least by `(d², pairHash(SIGHT), cid)`. None of these depends on the order cells are met in.

**Neighbourhoods:** "the 27 buckets" of a position are the 3 x 3 x 3 around its bucket, with x and z wrapping. Layers below the floor or above the surface are **skipped, not clamped**, so no bucket is counted twice; the grid is at least 8 buckets wide (the smallest size is 16 tiles). Reaches: 27 buckets hold every cell within 2 tiles of the position; 5 x 5 x 5 hold every cell within 4 tiles.

### 4.2 labelBodies

A body is a connected group over mother links and braces.

- Labels are slots, with `f[s] = s` at the start.
- Each round reads `f` and writes `g`, initialised as a copy of `f`.
  - For each live u: `g[u] = min(g[u], f[f[u]])` (shortcut).
  - For each link (u, v) of u (its mother and its four braces), with `gu = f[f[u]]` and `gv = f[f[v]]`:
    - `g[gu] = min(g[gu], gv)` and `g[gv] = min(g[gv], gu)` (hook the grandparents);
    - `g[u] = min(g[u], gv)` and `g[v] = min(g[v], gu)` (aggressive hooking).
  - Then `f = g`.
- Each round is a pure function of the round before, so the CPU's result does not depend on the order cells are visited in, converged or not.
- At most `R3_CC_ROUNDS = 24` rounds. The CPU stops early on a round that changes nothing; the rest would change nothing.
- Then `minCid[label] = min cid` over the body, the cell holding it writes `rootOf[label] = slot`, and every cell sets `root = rootOf[f[s]]`.
- **Converged** means `f[f[u]] == f[u]` for every u and every link joins equal labels (`componentsConverged()`). The census counts labellings that end unconverged (`ccUnconverged`, which must stay 0).
- **The GPU twin no longer runs these rounds** (since the cube worlds, 2026-11-29; `passes.ts` is its description). It labels the same components another way: min-label hooking in place with 8-hop pointer jumping per round, under its own round bounds (`SV_ROUNDS_LABEL = 20`, `SV_ROUNDS_DIE = 14`), ending early once a round changes nothing. After deaths it relabels only the bodies a death touched, using a single-workgroup shared-memory fast path (`dieLabelFast`) when at most 1,024 survivors need relabelling and falling back to the 8-hop hooking loop above 1,024. It does not relabel at the top of a step once the roots are valid: the step leaves them canonical (`die` relabels, a kept daughter takes her mother's root, a released one is her own), so the top-of-step labelling would write the roots already there.
- **What the twins' agreement now rests on.** A converged labelling is unique: every live cell's root is the slot of the lowest cid of its component, whatever the method. So the twins agree bit for bit whenever both converge. They no longer agree by construction when one does not. An in-place round depends on the order its threads run in, so an unconverged GPU labelling is not determined, and the earlier guarantee (the same bounded rounds on both twins, so a labelling cut short left them agreeing on the same wrong roots) is gone. Convergence is therefore checked, never assumed:
  - `roam3dLabelFault` (`label-check.ts`) is independent of both labellings: union-find over the live mother links and braces, and every live cell's root must be the slot of the lowest cid of its component. It holds at the end of every step.
  - The golden asserts the CPU's `ccUnconverged` stays 0 and runs `roam3dLabelFault` on the GPU readback after every step, and for the cases built as one connected body (the long chains and the brace case among them) asserts exactly one canonical root right after the first label stage on both twins.
  - `tools/softroam3d.ts cube` runs `roam3dLabelFault` wherever it reads the state (section 10), which with `--gpu` is the only label check a long device run has.
- **Choice of K:** measured rounds to convergence on one chain under seven slot orders (sorted, reversed, interleaved, bit-reversed, two random, lowest slot in the middle):

  | Chain length | Rounds |
  |---|---|
  | 200 | 8–10 |
  | 1024 | 10–12 |
  | 8192 | 13–15 |
  | 32,768 | 15–17 |
  | 131,072 (the largest cap) | 17–19 |

  That is about log2(n) + 2. The last two rows were measured on 2026-11-29 (the same seven orders, every slot of the cap in one chain); the largest cap is no longer extrapolated. K = 24 leaves 5 rounds of margin over its 19. `test/labels.test.ts` holds the 131,072-cell chain to K under all seven orders and checks its roots with `roam3dLabelFault`. Real bodies in the default world are up to about 60 cells early in the year (20 or fewer by its end) and take 3–5 rounds. The table is of the CPU's rounds; the GPU twin's rounds are its own (above).

### 4.3 bodyStats and commands

**bodyStats**, per root, summed over the body's cells:
- `size`;
- `turnSum = Σ (gTurn + 512)`;
- `liftSum = Σ (gLift + 512)`;
- `home = (udiv(liftSum, size) · spanY) >> 10`, the neutral height.

**Heading vector:** for yaw and pitch, `cp = cos10(pitch)`, `h = ((cos10(yaw)·cp) >> 14, sin10(pitch), (sin10(yaw)·cp) >> 14)` in Q14. Yaw 0 is +x and yaw 256 is +z. Pitch lies in ±`R3_PITCH_MAX` = ±220.

**Sealed** (only with `drain`): `(step - since[root]) >>> 0 < seal`.

**Per body (computed by the root):**
- Sealed: the turns are zeroed.
- With an aim (HUNT, section 4.7): from the aiming mouth to its target, `turnYaw = ((angle10(dx, dz) - yaw + 512) & 1023) - 512` and `turnPitch = pitchOf(isqrt(dx² + dz²), dy) - pitch`.
- Otherwise:
  - `turnQ16 = (udiv(turnSum, size) · turnMaxQ16) >>> 10`.
  - When `(hash(TURN) & 0xffff) < turnQ16`, `turnYaw += hash(TURN_YAW) mod 513 - 256` and `turnPitch += hash(TURN_PITCH) mod 257 - 128`, each then held to ±32000.
- Then:
  - The step is each turn held to ±16. `yaw = (yaw + step) & 1023` and `pitch += step`, each turn losing its step.
  - Pitch past ±220 is held there and `turnPitch = 0`.
- Every cell copies the body's yaw, pitch and turns.

`angle10(x, y)` is Soft Roam's `softRoamAngle` in 32-bit form: halve both until within ±16383, rotate into the first quadrant, binary-search the quarter sine table, then settle on the nearer neighbour. `pitchOf(h, v)` is `angle10(h, v)`, taken to (-512, 512] and held to ±220.

**Per cell thrust** `u` (each component about ±1024):
0. With `thrustOn = 0` (`thrust: false`): `u = 0`, and nothing is paid. The rest of this list is skipped.
1. Sealed: `u = h / 16`, which is full thrust along the heading.
2. Otherwise, start with `u = drive · h / 8192`.
   - If chase ≠ 0 and the body has an aim, add `|chase| · unit(target - cell) / 8192`. The unit is `unitQ14(d)` (section 1, short vectors); at zero length it adds nothing.
   - If chase ≠ 0 and there is no aim, read the scent slope. In each axis read `scentAt` one field voxel either side, at ±`2^fieldShift` units (2048 at `fieldTiles` 2, 4096 at 4, 8192 at 8), and take `g = slope1(e, w)`, then add `chase · g / 512`.
   - With `steerOn = 1` (`steer: true`, added 2026-11-29, optional and absent from the default config), the scent chase is shared instead. Before any cell's thrust, every cell that would take the line above (thrust on, not sealed, chase ≠ 0, no aim) adds its own `chase · g / 512` (read at the same ±`2^fieldShift` units, each axis divided separately, as above) to its body's sums `C` and adds 1 to the body's count `n`. That cell then adds `idiv(C, n)` per axis in place of its own term. The sums stay under 2^28 (at most 1024 per term per axis, at most 2^17 cells, the largest cap).
   - If `|u|² > 1024²`, scale u to length 1024.
3. **Cost:** `mag = min(isqrt(|u|²), 1024)` and `owe = (moveCostQ16 · mag) >>> 10`.
   - When the cell thrusts vertically away from home (`uy > 0` and `home - y < -512`, or `uy < 0` and `home - y > 512`), `owe += (swimCostQ16 · min(|uy|, 1024)) >>> 10`.
   - `pay = (owe >>> 16) + [(hash(COST) & 0xffff) < (owe & 0xffff)]`.
   - If `pay > store`, the cell thrusts nothing (u = 0) and pays nothing. Otherwise `store -= pay` and `reservoir += pay`.
4. The body sums its cells' u into `T` and sets `push` when any cell's u is nonzero. `T` is then shifted right by `shiftFor(T)`, so each component is at most 16382; only its direction is read.

**scentAt(p):**
- Corners are field voxel centres. With `FS = fieldShift` (11, 12 or 13) and `F = fieldLog` (1, 2 or 3): `q = p - 2^(FS-1)` (half a voxel back), `i0 = q >> FS`, and the weight is `(q & (2^FS - 1)) >> F`, which is 0..1023 whatever the voxel's size. At `fieldTiles` 2 these are the constants 1024, 11, 2047 and 1.
- x and z wrap on `fx` and `fz`. In y the two corner layers `i0` and `i0 + 1` are each held to `[0, fy - 1]`.
- The read is `trilerp10` with corners named c[z][y][x].

**slope1(e, w):**
- `s = e + w + 1` and `x = (e - w) · gain`.
- 1024 if `x >= s`, -1024 if `x <= -s`, else `idiv(x · 1024, s)`.

### 4.4 mechanicsSubstep (`substeps` times, each after buildHash)

From a snapshot of positions and velocities (all forces are summed before any cell moves):

1. **Springs.** Each mother bond once, from the daughter, at rest length D and stiffness kBond. Each brace once, from its lower-cid end, at its rest length and kBrace.
   - `spring(a, b)`: delta a→b (`wrapDelta` in x and z), capped at 4096 per axis as in section 1; `len = isqrt(nearSq)`.
   - **Halving guard.** With `big` the largest magnitude of the delta's three components: when `big >= 0x80000` (2^19), all three components are first halved (`idiv` by 2) and `big` with them, which keeps the direction. Then the cap's `delta · 4096` stays under 2^31. Only one delta reaches it: `|dy| = 2^19`, a bond from the floor to the surface of a 512-tile column (x and z deltas are at most 2^18 by `wrapDelta`). No world under 512 tall can, so nothing changes below that height. Tested at 128, 256 and 512 tiles, and at 512 through whole steps.
   - `applySpring`: `n = (len - rest) · delta / len`, `f = n · k / 256`; add f to a, subtract it from b.
   - Short (rule version 2, section 1): at `0 < len < 128` the direction's length is taken at 64 times the scale, `n = (len - rest) · (64 delta) / isqrt(4096 |delta|²)`, with `4096 |delta|² < 2^26` and `|len - rest| · |64 delta| <= 2^12 · 2^13`. `len - rest` itself is still the floored length less the rest length.
   - At len = 0, n is `-rest · flip · dir / 16384`, where dir is the PAIR + sub direction and flip = +1 when cid a < cid b.
2. **Pairs.** Every pair of live cells with each axis under D and `d² < D²`, once, handed on lower cid first with the delta from it to the other (`d = isqrt(d²)`).
   - **Repulsion:** `applySpring(a, b, rest = D, kRep)` unless the two are linked (mother either way, or a brace).
   - **Contact** (different roots): unit normal n from a to b (scaled length as in section 1; at d = 0 the PAIR + sub direction). `d² < R3_SHALLOW2 = 768²` marks both cells deep.
   - Each body whose push is set adds n/16 (for b's body, -n/16) to its pressing sum N, and counts it, when `T · n > 0` (for b's body, `T · (-n) > 0`). It adds the same to its shallow sum S, with its own count, when the contact is not deep.
3. **Per body unit:**
   - `s = shiftFor(N)` and `l = isqrt(|N >> s|²)`.
   - The body is **boxed** when `l == 0` or `l < ceil(min(count, 2^21) · 256 / 2^s)`, i.e. the length of N is under a quarter of the count and the normals cancel. Each normal counts 1024 here, and `l << s` is never formed.
   - Otherwise `unit = (N >> s) · 16384 / l`.
   - The same for S.
4. **Integrate** each cell:
   - **Thrust:** `h = u · thrustMax / 1024`. If the body pushes and has pressing contacts, a boxed body gives h = 0. Otherwise, with `sdot = (h · unit) / 16384`, when sdot > 0, `h -= sdot · unit / 16384`.
   - **Buoyancy:** `lf = clamp(((home - y) · liftK) >> 10, ±liftMax)`.
   - **Walls:** if `y < 512`, `wall = ((512 - y) · kWall) >> 8`; if `y > spanY - 512`, `wall = -(((y - spanY + 512) · kWall) >> 8)`.
   - `v = v · keep / 256 + F + h`, adding `lf + wall` to vy. (With the reference-only `mouthDrag`, a mouth keeps less: section 4.10.)
   - Halve all three components (`idiv` by 2) while `max|v| > 16384`.
   - **Velocity projection:** if the body pushes, has shallow contacts, the cell is not deep and v ≠ 0, a boxed body gives v = 0. Otherwise remove the pressing part along S's unit, as for thrust.
   - **Clamp:** if `|v|² > vMax²`, `sp = isqrt(|v|²)`, add 1 if `sp² < |v|²`, then `v = v · vMax / sp`.
   - **Move:** per axis `e = rem + v`, `m = idiv(e, 16)`, `rem = e - 16m`.
   - x and z wrap.
   - y is held to `[0, spanY]`. At a bound, the velocity into it becomes 0 and remY = 0.

### 4.5 Life (after a fresh buildHash)

**biteOf(cell):**
- `bite` without kinds, or for a plain cell.
- Otherwise 0 when the body has more than one cell.
- A lone shell with `shellBite < 1` takes `part = bite · shellBiteQ16`, i.e. `(part >>> 16) + [(hash(BITE) & 0xffff) < (part & 0xffff)]`.
- Any other lone cell takes `bite`.

**eatWater:**
- Each cell asks `a = min(cap4 - store, biteOf)` (room is never negative) of its own **field voxel's** water `w`. The asks are summed per field voxel into A.
- If `A <= w`, each cell gets a.
- Otherwise each gets `floor(a · w / A)`, the product a u32 (section 1: it is formed only when `w < A <= cap · bite`). The `w - Σ floors` units left (fewer than the askers) go one each to the askers of lowest `(hash(EAT_WATER), cid)` in that field voxel.
- **The rank over several buckets.** A field voxel holds `(fieldTiles / 2)³` buckets (1, 8 or 64) and each of its cells lies in exactly one. A cell's rank among the voxel's askers is the sum of its ranks against the askers of each of those buckets (`waterRank`): bucket by bucket from the voxel's first bucket along each axis, `(b >> k) << k` with `k = fieldLog - 1`, counting the askers that come before it by `(hash, cid)`. It is the same order whichever buckets the askers sit in (tested with an asker in each of the 64 buckets at every remainder). At `fieldTiles` 2 that is the one bucket, as before.
- Then `water -= got` and `store += got`.

**eatFloor:** the same against the floor tile under the cell, for cells with `y < D`, with the store as eatWater left it and channel EAT_FLOOR. A tile's askers are the cells of its bottom-layer bucket on that tile.

**upkeep:**
- `exposed` = 4 minus the lattice directions (gx ± 1 with the same gy, or gy ± 1 with the same gx, the differences taken in wrapping i32) held by a live cell of the same root found in the cell's 27 buckets. A one-cell body is 4.
- `cost = exposed · side + leakCellQ16`, where side is shellSideQ16 for a shell (with kinds) and leakSideQ16 otherwise.
- The cell pays `(cost >>> 16) + [(hash(UPKEEP) & 0xffff) < (cost & 0xffff)]`, at most its store, to the reservoir.

**flow:** from a snapshot of stores, along each mother link (daughter s, mother m, `sa != sb`):
- `want = floor(|sa - sb| · flowQ10 / 1024)`, the product a u32 (section 1); the donor is the fuller cell.
- Pass 1: each donor counts `nOut`, the links on which it is the donor with `want > 0` (a commutative count: a mother may give to many daughters, and to her own mother).
- Pass 2: each such link moves `min(want, udiv(snap[donor], nOut[donor]))` from the donor to the other cell.
- So a donor gives at most its snapshot store in all and ends at or above 0 (it may also receive). With flow at most 1/8, the budget binds only for a donor giving along more than about 8 links.

**die:**
- A cell dies if `store < minStore`, or if wear is on and `hash(WEAR) < wearQ32` (u32).
- A surviving mother sets `mode = min(made + 1 of its dying daughters) - 1`.
- Survivors clear links to dying cells (mother to -1; brace to -1 with rest 0) and remember their root.
- Each dying cell's store is added to the field voxel of water it is in, so it sinks as snow. Then the slot is zeroed and leaves the cid order.
- Then labelBodies. A cell that is now a root but was not its body's root before sets `mode = 0`.

**divide** (buckets from before life, skipping slots that are not alive):
- A cell is ready when `store >= 2 birthStore` and its current entry's act is below REST (8).
  - `dir = (orient + (act & 3)) & 3`. The target place is `(gx, gy) + (DX, DY)[dir]` in wrapping i32 (so `gx = 2^31 - 1` plus one is `-2^31`), with DX = [1, 0, -1, 0] and DY = [0, 1, 0, -1].
  - **Held:** a live cell of the same root at the target place in the cell's 27 buckets. For a keeping act (0–3) the cell moves to its entry's next mode; either way it does not divide.
- **Frame** u (Q14), with lattice direction dr:
  - with a mother: unit(mother → cell), dr = orient;
  - else with daughters: unit(cell → lowest-cid daughter), dr = that daughter's orient;
  - else, or at zero length: the heading vector, dr = orient.
  - The unit is `unitQ14(d)` (section 1, short vectors): `(d >> s) · 16384 / isqrt(|d >> s|²)` with `s = shiftFor(d)`, its length taken at 64 times the scale when it is under 128. So a mother (1, 0, 1) away gives a frame of (11650, 0, 11650) and a spot about 1,029.5 units out (at rule version 1 it was (16384, 0, 16384), 1,448 out).
- `turns = (dir - dr) & 3`:
  - 0: u.
  - 2: -u.
  - 1 or 3: ± the horizontal perpendicular `(-uz, 0, ux) · 16384 / hl` with `h2 = ux² + uz²` (under 2^29) and `hl = isqrt(h2)`; for a vertical frame (`hl = 0`), `(cos10(yaw + 256), 0, sin10(yaw + 256))`. A nearly vertical frame, `0 < hl < 128`, takes the length at 64 times the scale (rule version 2): `(-64 uz, 0, 64 ux) · 16384 / isqrt(4096 h2)`, with `4096 h2 < 2^26` and `|64 u| · 2^14 < 2^27`. So a frame of (16, 16383, 16) turns to (-11586, 0, 11586), not (-11915, 0, 11915).
  - So the lattice is a flat sheet spanned by the frame and the horizontal perpendicular, tilting with the frame.
- **Spot:** `cell + dir_vec / 16` (idiv), x and z wrapped, y held to `[0, spanY]`.
- **Blocked:** any live cell within `R3_SENSE = 717` of the spot (`nearSq < 717²`), from the cell's 27 buckets. The spot is within about L of the cell, so 717 more stays inside 2 tiles. A blocked cell is not viable and does not change mode.
- **Rivals:** a viable cell loses to any viable cell of higher priority, i.e. lower `(hash(ORDER), cid)`, whose spot is within 717 of its own. This is searched in the cell's 5 x 5 x 5 buckets: two such cells are under 717 + 2·1024 < 4096 apart. A loser keeps its mode. The rule is not transitive on purpose: a cell yields even to a rival that itself loses.
- **Slots:** the winners, by ascending cid, take the free slots by ascending slot index and serials `nextCid + k`. Winners beyond the free slots, or past R3_CID_MAX, do not divide and keep their mode.
- **Birth:**
  - Half the store (`store >>> 1`) goes to the daughter, who copies the mother's velocity.
  - The daughter's kind is the entry's kind bits with kinds, else plain. Her family is the mother's, orient = dir, made = the mother's mode.
  - Genes: for g in 0..3, with r = hash(MUT + g), when `(r & 0xffff) < mutQ16` the gene moves by ±mutStep (`(r >>> 16) & 1` picks +) and is held to ±512.
  - Plan: the mother's, then one copy error with chance `rate`, where rate = planMutQ16 for a release and planMutQ16 >>> 3 for a keep.
    - r = hash(PLAN). An error happens when `(r & 0xffff) < rate`, at mode `(r >>> 16) & 15`.
    - The field is `hash(PLAN_FIELD) mod planFields`, with h = hash(PLAN_NEW):
      - 0: act → `(act + 1 + h mod 8) mod 9`;
      - 1: child → `(child + 1 + h mod 15) & 15`;
      - 2: next → `(next + 1 + h mod 15) & 15`;
      - 3 (kinds only): kind → `(kind + 1 + h mod 2) mod 3`.
  - **Keep** (act < 4): mode = the entry's child mode, mother = the cell, place = target, heading, turns and `since` copied, root = the mother's root.
  - **Release** (act 4–7): mode 0, no mother, place (0, 0), yaw = `angle10(ox, oz)` and pitch = `pitchOf(isqrt(ox² + oz²), oy)` of the offset, turns 0, `since = step + 1`, root = own slot.
  - The mother moves to her entry's next mode.
- **Braces for kept daughters:**
  - Candidates are cells of the body that existed before this step's births (cid below the first new serial), at the 12 lattice offsets of `BRACE_OFFSETS` from the daughter's place, the mother excepted, found in the mother's 5 x 5 x 5 buckets.
  - A daughter requests her best four by `(pairHash(BRACE), partner cid)`.
  - A partner grants its free brace places, filled in ascending index, to its requests ranked by `(pairHash, daughter cid)`.
  - A granted brace fills the daughter's places 0, 1, … in her request order.
  - Two daughters of the same step never brace each other.

### 4.6 snow and fieldsStep

**snow:** on each step `t > 0` (t the u32 step) with `t mod patchEvery == 0` and `reservoir >= patchFood`, one patch:
- The centre is a field voxel, (PATCH, PATCH_Y): `vx = h mod fx`, `vz = (h >>> 16) mod fz`, layer `snowLo + h' mod (fy - snowLo)`.
- The field voxels within `patchRadius` of the centre (`ox² + oy² + oz² <= r²`, in field voxels, x and z wrapping) whose layer is inside the column share `patchFood` equally, rounded down; the centre keeps the rest. The reservoir pays it all. So a patch of radius 2 is 10 tiles across at `fieldTiles` 2 and 40 at 8.
- At construction, `startPatches` patches are dropped (FOUND, FOUND_Y), then the scent is relaxed once (`scentIters` passes).

**fieldsStep:**
1. **Sink:** for every field voxel with `w = water[v] > 0`, `p = w · sinkQ10` as a u32 (at most 2^32 - 1 by the matter check of section 1; it can pass 2^31, so it is read unsigned), `down[v] = (p >>> 10) + [(p & 1023) != 0 and (hash(SINK, v) & 1023) < (p & 1023)]` (no draw when the fraction is 0, or for an empty voxel). Then `water[v] += down[v above] - down[v]`, one field layer down (the top layer receives nothing).
   - `down[v] <= w`: with sinkQ10 = 1024 the fraction is always 0; below it, `floor(w · s / 1024) < w`, so one more is at most w.
   - So a voxel holding fewer than `1024 / sinkQ10` units still sinks (one unit at a time, at the same mean rate); a single unit high in the water reaches the floor (tested).
2. **Settle and recycle,** per floor tile:
   - `back = floor(f · rq / 65536)` exactly, plus 1 when `(hash(RECYCLE, tile) & 0xffff) <` the low 16 bits of the exact product. It is never more than f.
   - A bottom field voxel lies over `T²` floor tiles (`T = fieldTiles`: 4, 16 or 64), with `F = fieldLog`. The tile's bottom voxel is `v0 = (tz >> F)·fx + (tx >> F)`, and `dn = down[v0]`.
   - `k0 = hash(SETTLE, v0) & (T² - 1)` and the tile's place within the voxel is `idx = ((tz & (T - 1)) << F) | (tx & (T - 1))`, z then x: `floor = f - back + (dn >>> 2F) + [((idx - k0) & (T² - 1)) < (dn & (T² - 1))]`. At `fieldTiles` 2 that is `& 3`, `((tz & 1) << 1) | (tx & 1)` and `dn >>> 2`.
   - `reservoir += Σ back`.
   - Neither stalls: every unit of dn lands on a tile (an equal share each, and `dn mod T²` tiles take one more: `idx - k0` runs over every residue of `T²`), and recycling rounds by a draw, so one unit on a tile goes back with chance rq / 65536 a step.
3. **Scent:**
   - **Source:** `src[v] = min(water[v] + (bottom layer ? the T² floor tiles under it : 0), 1023) · 4`, per field voxel. The sum is of whole amounts of matter, parts of one total, so it is exact in any order and under 2^31.
   - **Passes:** `scentIters` passes on the field grid, each reading the pass before. 6-neighbour, x and z wrap; in y a missing neighbour is the voxel itself (closed).
     - `m = floor((6·own + Σ six) / 12)`, a u32 division by the constant 12 (the sum is under 2^24; the CPU forms the same floor with `div12`, section 8.11);
     - `v = m - (m >> scentDecayShift) + src`, held to R3_SCENT_MAX.
   - The reach is about `sqrt(2^shift / 12)` field voxels, about 6.5 at shift 9: 13 tiles at `fieldTiles` 2, 26 at 4 and 52 at 8.

### 4.7 HUNT (optional keys)

The keys are `kinds`, `drain`, `seal`, `sight`, `shellBite` and `shellLeak`. All are absent from the default config. With them absent (or `kinds: false`), no channel of theirs is drawn and the digest is the core one (tested).

- `drain` turns on the seal (default 100 steps). **`sight`, `shellBite` and `shellLeak` need `kinds: true`**: with `kinds` absent or false each is refused by `roam3dParams`. `drain` and `seal` do not (see "Engulf" below). `seal` also needs drain, and `sight` needs drain and kinds.
- **canAct(x, y):**
  - different roots;
  - neither body sealed;
  - `size[x] >= 2 · size[y]`;
  - with kinds, x is a mouth and y is not a shell.
- **touch** (after upkeep, if drain):
  - Each unsealed cell keeps the four cells of other unsealed bodies within 1.25 D (`nearSq <= 1280²`, 27 buckets) of lowest `(pairHash(TOUCH), cid)`.
  - A pair counts when each is in the other's four.
  - For y, `takers` = the counted pairs (x, y) with canAct(x, y), and y not a shell when kinds are on.
  - From a snapshot, each such x gains `min(drain, floor(store_y / takers_y))` and y loses that times takers.
- **Engulf (`drain` without kinds).** With `kinds` absent or false and `drain` set, canAct(x, y) is just: different roots, neither body sealed, `size[x] >= 2 · size[y]`. Any cell of a body at least twice the size of another body can take from that body's cells within touch reach, so large bodies engulf small ones. The touch stage is scheduled whenever `drain > 0`, whatever `kinds` is; every cell's kind stays 0, no shell test applies, `planFields` stays 3, and the digest is the core one (no HUNT channel is drawn but TOUCH). `seal` counts from a cell's founding or birth (`since`), as with kinds. A config with `drain` and no `kinds` has `drain` and `seal` set in its params and so a params key that differs from the default's; the default config, which has neither, keeps its key and digests (tested).
- **sight** (in commands, from a hash of the step-start positions):
  - Each mouth with chase ≠ 0 in an unsealed body scans the occupied super voxels within `ceil(sight·1024 / 4096)` super voxels (y layers outside the column skipped), and their 2 x 2 x 2 buckets.
  - It looks for cells within `sight` tiles (`nearSq <= (sight·1024)²`) with canAct(mouth, cell).
  - It keeps the least by `(d², pairHash(SIGHT), target cid)`.
  - The body's aim is the least over its mouths by `(d², pair hash, target cid, mouth cid)`.
  - On a small torus the window can visit a super voxel twice; that is harmless for a minimum.
- **Shells:**
  - side upkeep `floor(leakSideQ16 · shellLeakQ16 / 65536)` (default shellLeak 1/4);
  - only plain cells and one-cell bodies eat;
  - a lone shell eats shellBite of the bite.
- **Founding with kinds:** founder j has type `jt = j mod T` and round `r = floor(j / T)` (T planted types). Every founder with `jt + r` even is marked: armoured (every release entry makes a shell) when its type's first act releases or `r` is odd, else a hunter (its mode-0 entry makes a mouth). No default type releases first, so hunters come from even rounds and shells from odd ones; the HUNT pin asserts both shells and touch.

### 4.8 Sheltered wear (optional key)

`wearShelter` is a whole number 1 to 4 and is absent from the default config. It needs `life` (wear on): `roam3dParams` refuses it without. Absent, nothing changes: the params key has no `wearShelter` entry (section 9), no new hash channel is drawn, and every digest is the one without the key (tested). With `life` set, the WEAR channel is drawn exactly as before.

- With q = `wearQ32` (a u32, at most 2^31), `base = q >>> wearShelter`, `span = q - base`, and e the cell's bare-side count (0 to 4), the cell wears out when `hash(WEAR)` (as a u32) is below `threshold = base + (span >>> 2) · e + (((span & 3) · e) >>> 2)`. That is `base + floor(span · e / 4)` without forming `span · e`, which can pass 2^32 at the largest q. Both twins use this form (`r3WearThreshold` on the CPU, `wearThreshold` in WGSL).
- A one-cell body has e = 4, so threshold = q and the cell wears exactly as before. A cell with all four sides held has e = 0 and wears at `q >>> wearShelter`.
- e is the value `upkeep` computed for the cell in the same step (section 4.5, `exposed`); `die` reads it back instead of recomputing it. This is the same value `die` would compute: between upkeep and die the stages are touch and flow, which change only stores. They move no cell and change no position, root, lattice place, life or cid; roots change only in die's relabelling, after the wear decision, and births come in divide, after die. Each cell writes only its own word and die reads only its own. Run on its own (without `upkeep` first in the same step) `die` would read a stale value; `stepOnce` always runs upkeep first.
- The exposure is scratch, not state: it is in no snapshot, no digest and no state check, and a restored world needs nothing for it because the next step's upkeep writes it before die reads it.

### 4.9 Feeding grounds (optional keys)

`grounds` (a whole number 1 to 16) and `groundsHold` (1 to 1,000,000 steps) come together or not at all, and are absent from the default config. Absent, nothing changes: the params key has no entry for either (section 9), the GROUND channel is never drawn, and every digest is the one without the keys (tested).

With them set, the scheduled patch of the snow stage (section 4.6) keeps its step, its amount, its layer and its radius, and only its column changes. With h the PATCH draw of the step:

- the patch belongs to ground `g = h mod grounds`;
- that ground's column for the hold the step is in is `c = hash(seed, floor(t / groundsHold), g, GROUND)`, a field column `(c mod fx, (c >>> 16) mod fz)`;
- the patch centre is `vx = (c mod fx + (h >>> 8) mod 3 + fx - 1) mod fx` and `vz = ((c >>> 16) mod fz + (h >>> 12) mod 3 + fz - 1) mod fz`: within one field voxel of the column on each axis, wrapping.

So for `groundsHold` steps every patch falls on one of `grounds` places, and at the next hold each place is drawn afresh. The patches at step 0 (`startPatches`) are not grounds: they fall as before. Both twins compute the same three lines (`snow` in `kernel.ts`, the `snow` pass in `passes.ts`); the golden compares two worlds with grounds every step.

**Drifting grounds.** `groundsDrift` (1 to 1,000,000 steps) is allowed only with `grounds` and is absent from the default config; absent, the params key has no entry for it, GROUND_DIR is never drawn and every digest is the one without it (tested). With it, each ground also slides one field column every `groundsDrift` steps along its own fixed direction: with `n = floor(t / groundsDrift)` and `dir = hash(seed, 0, g, GROUND_DIR) & 3`, the offset `(ox, oz)` is `(n mod fx, 0)` for dir 0, `(fx - n mod fx, 0)` for dir 1, `(0, n mod fz)` for dir 2 and `(0, fz - n mod fz)` for dir 3, and the patch centre is `vx = (c mod fx + (h >>> 8) mod 3 + fx - 1 + ox) mod fx`, `vz = ((c >>> 16) mod fz + (h >>> 12) mod 3 + fz - 1 + oz) mod fz`. The slide is on top of the hold's column, so a ground still jumps at each hold; a `groundsHold` longer than the run gives grounds that only slide. The direction is drawn once per ground and never turns.

### 4.10 Reference-only rules: hunters, corpseOut, mouthDrag (optional keys, 2026-12-03; mouthDrag 2026-12-22)

These three rules (steer, the third of the super3d line, has since been given a GPU twin and is section 4.3) exist in the CPU reference only. The GPU twin has no code for them: `packParams` and `Roam3dGpu` refuse a config that turns one on (`R3_CPU_ONLY_PARAMS` in `packages/softroam3d-gpu/src/wgsl.ts`), and their params are not in the WGSL params struct. Each is absent from the default config; absent, the params key has no entry for it, no extra draw is made and every digest is the one without it (tested in `pins.test.ts`, `restore.test.ts`, `super3d.test.ts`, `jaws-drag.test.ts`).

**hunters** (`hunters: true`; needs `kinds` and `drain`). `bodyStats` also counts each body's mouths; a body with at least one is a hunter body.
- Eating: no cell of a hunter body asks for loose food, and a lone mouth does not either.
- `canAct(x, y)`: x is a mouth, y is not a shell, y's body has no mouth, neither body is sealed, and with `sx`, `sy` the two bodies' cell counts, `2 sy >= sx` and `sy <= sx * preyHi`. This replaces "x's body is at least twice y's". Sight uses the same test, so a hunter aims at what it could eat.
- `preyHi` (1 to 1024, default 4), `hunterThrust` (1 to 4, default 2: a hunter body's cell thrust is multiplied by it before the speed cap, at most 2^22), `hunterLeak` (0 to 1024, default 8: in `upkeep` a hunter body's cell pays one more unit when `(step + cid) mod hunterLeak` is 0, clamped to its store like the rest of upkeep; 0 is none). All three need `hunters`.
- The mouth and size counts are those of the step's start; `die` relabels bodies later in the step and the next step counts again.

**corpseOut** (a share, 0 to 1, held as Q16). In `die`, `floor(store * corpseOutQ16 / 65536)` of a dead cell's store goes to the reservoir and the rest into its water voxel as before. The product is under 2^48, formed in doubles.

**mouthDrag** (a whole number, 0 to `keep`; needs `kinds`; absent or 0 is off). A mouth is a blunt weight the rest of its body has to push.
- In the first substep of each step, from that substep's hash, every mouth cell gets `drag = (mouthDrag · e) >> 2`, with `e` its bare lattice sides (0 to 4) as **upkeep** counts them (section 4.5); every other cell gets 0. It holds for all the substeps of the step. A mouth its own body covers on all four sides does not drag; a lone mouth drags most. `mouthDrag · e` is at most 1020.
- In every substep, `v = v · (keep - drag) / 256 + F + h` for that cell, in place of `v · keep / 256` (section 4.4). `keep - drag` stays within 0 to 255, so the product bound of section 4.4 is unchanged. Bonds and braces carry the loss to the rest of the body: with equal thrust per cell, a body's cruising speed goes about as (summed thrust) / (summed `256 - keep + drag`), short of the speed cap; whole-number rounding shows at a thrust of a few units.
- The spring stability test at config time uses `keep - mouthDrag`, the least any cell can keep. Like the test without the key, it assumes at most 4 bonds, 4 braces and 12 contacts a cell; a restored state with dozens of daughters on one mother can break that, and then a lower keep damps it less.
- **What it costs, once.** The rule itself charges no matter and cuts no thrust: for the same command the body pays the same move cost and gets less far. (Where it ends up then changes what it meets and pays later.) `hunterThrust` is a gift of push to every cell of a hunter body whatever its build, and `hunterLeak` a flat fee in matter on the same cells; neither reads how many mouths there are or where. `mouthDrag` is the only term that does. It is a loss of speed and never of matter, so it does not repeat `hunterLeak`; and it acts on velocity after `hunterThrust` has acted on thrust, so the two multiply (a hunter at `hunterThrust` 2 whose mean loss doubles cruises about as fast as a grazer with the same drive).
- The speed cap `vMax` comes after it. At the hunt stack's thrust a sprinting body has push to spare over the cap, so a weak drag shows mainly in cruising and in the first substeps of a sprint, before the cap (measured in `NOTE-3D-JAWS.md`).
- It works without `hunters` too. No draw is made, no sum is formed, and nothing depends on slots.

For the original tank observations and a six-seed follow-up with matched controls, see [Do the hunter swings repeat?](HUNTER-PANEL.md).

## 5. Founding

Founding is **host-side only**: the GPU twin does not port it; both twins load the state it makes (and the GPU golden starts from the CPU's founded state). Its arithmetic is still overflow-free 32-bit integers, except where noted.

`found(founders, slots?)`:
- Founders are sorted by `(x, z, y, genes, plan, family, store)` before serials are given, so the hand-over order does not matter.
- A founder within 717 of a placed cell is refused.
- Each founder pays its store (default `2 birthStore - 1`) from the reservoir and gets yaw and orient from hash(HEAD, cid), pitch 0, `since = step`, root = own slot, mother -1 and braces -1.
- `slots[i]` puts input founder i in that slot; otherwise it takes the lowest free slot.

`foundRoam3d(cfg, { founders?, place? })`:
- **Count.** By default 160 founders per 128² of floor, at least one per planted type and never more than `cap`: `n = min(cap, max(types, round(160 · floorCount / 128²)))`. The hold at `cap` only matters past 128 tiles (up to there the scaled count is at most 160, under the smallest cap); a wide world with few slots founds instead of throwing. A caller's own count (`founders`) must be a whole number from 0 to `cap` (RangeError otherwise). The named worlds give their own counts (section 2).
- **Gap.** Founders sit at hashed positions (FOUND+3, FOUND+4 on the try number) at least `gap = min(floor(0.5 · span / sqrt(n)), R3_GAP_MAX)` apart on the torus, with `R3_GAP_MAX = 46340 = floor(sqrt(2^31))`, about 45 tiles. `gap` is formed once in doubles (IEEE square root is correctly rounded, so every host gets the same integer). The hold keeps the gap's square under 2^31, which is what lets the spacing test below sum two squares inside a u32. It only binds past 128 tiles: under 8 founders at 256 tiles and under 32 at 512. At 128 tiles the widest gap with a pair to test is 46340 itself (2 founders), so worlds up to 128 tiles found exactly as they did (tested).
- **Spacing test** `r3Spaced(dx, dz, gap)`: true when `|dx| >= gap` or `|dz| >= gap` (decided before anything is squared), else `dx² + dz² >= gap²`, where both magnitudes are under the gap, so each square is under 2^31 and the two sum under 2^32: exact as a u32. A try is refused when it is not spaced from every founder placed before it. Tested against exact arithmetic at the edges of the widest gap and on 40,000 drawn gaps (up to `R3_GAP_MAX`) and deltas (over the range a 512-tile torus holds).
- The planted plans of `R3_PLAN_ORDER` take turns (line, plate, cross, block, bush; family = place in that list + 1), with chaser genes (384, 64, -256). The one-cell plan `speck` is not among the default founders: with it, its family took 76–79% of the live cells within the year and bodies of 3 or more fell to about a tenth (seeds 1 and 2). That is consistent with speck cells almost never resting and having a slightly higher birth rate per cell than the bodied families (measured; see `plans.ts`), compounding near carrying capacity.
- Lift is drawn per founder (FOUND+5, `umod(hash, 1025) - 512`). With `place: 'neutral'` (the default) the founder is placed at its own neutral height, `clamp(((lift + 512) · spanY) >> 10, 512, spanY - 512)`; with `place: 'floor'` at `y = 512`, whatever its lift (no draw is added or dropped).

## 6. Conservation

At every step, `floorFood + waterFood + Σ store (live) + reservoir == matter`, and every store is at least 0 (section 1). `residual()` returns exactly 0, which is tested at every step on seed 1 (with every dead slot zero) and every 10 steps on seeds 2 and 3, at every step of worlds with field voxels of 4 and 8 tiles, at every gate evaluation, and on either twin at every evaluation of `tools/softroam3d.ts cube` (section 10; the GPU twin's census sums the ledgers on the device). Every transfer is a whole number moved from one ledger to another:
- costs and upkeep go to the reservoir;
- patches come from the reservoir;
- recycling goes to the reservoir;
- death goes to the water;
- sink and settle move food water → water → floor;
- eating moves food → store;
- flow, touch and division move store → store.

## 7. What Phase A leaves out, and why

- **Out by the brief:** the 3D growth lattice and orthonormal frame, the pulse network, crack, toughness, grip, leaves, light, pace, pack, crowd, fear, truce, jaws, releaseMin/Gap, food spread and depth levels.
- **The lattice is still 2D (gx, gy).** It is laid as a flat sheet in each body's own frame (section 4.5) and tilts with the frame. Volumetric bodies are Phase B.
- **No hunger dive, and no rule that ties height to hunger.** Vertical choice comes only from buoyancy (the heritable lift), pitch turns, and chase along the 3D scent slope, which includes floor food through the bottom layer's source.

## 8. Where this departs from 2D Soft Roam (and from the plan)

1. **Plans live in the cell** (`plan0..plan7`) instead of a growing plan table, so the state is just the arrays the digest covers. A copy error changes the daughter's copy.
2. **Bodies are always mother links plus braces** (2D's `heal` on). A death inside a body leaves a hole its mother refills instead of splitting the body. The restart rule is 2D's heal rule.
3. **No `offsetMap`.** The questions "lattice place held" (division), "lattice neighbour" (exposure) and "brace candidates" are answered from the 27 buckets around the cell (5 x 5 x 5 for braces). A same-body cell more than 2 tiles away (4 for braces) is not seen: in a badly stretched body a place can be filled twice and a side can count as bare.
4. **Contact projection is per body, by sums.**
   - 2D's `projectOut` takes the nearest admissible slide over every contact of the body (an O(C²) search over a per-body list).
   - Here each body sums the unit normals of the contacts that press against its summed thrust T, and removes from each cell's thrust the part along that sum's unit.
   - A body is boxed (thrust 0) when the normals cancel to under a quarter of their count.
   - The velocity of a pushing body loses its part along the sum of its near-touching (not deep) contacts. A cell that is itself deep in another body is not held, as 2D's "own" rule frees it.
   - Pressing is judged against the body's T, not each cell's own thrust.
5. **Division contests are parallel.**
   - 2D settles ready cells one by one in hash order, each newborn blocking later ones. Here a candidate yields to any higher-priority viable candidate whose spot is within 717 (not transitive), and slots go by ascending cid to ascending free slot.
   - Daughters of one step do not brace each other.
   - Brace places are matched by ranked requests and grants instead of first come.
6. **Stretched bonds are capped at 4 L per axis** (2D's rule), not handled by the plan's `stretchLen`. Unit vectors of any length use the kernel's `shiftFor` (section 1). The 16-tile test goes through the cap, and a bond the height of a 512-tile column goes through the halving guard first (section 4.4).
7. **One scent field at 2^20.** 2D's 8-times-finer field over 2^23 is dropped. The source is `min(food, 1023) · 4` on field voxels (2 tiles in the tank and `cube128`, 4 in `cube256`, 8 in `cube512`) at shift 9, with reach about 6.5 voxels (13, 26 or 52 tiles). The slope is read one field voxel each side.
8. **The scheduled patch, its layer and its radius are in field voxels.** The radius is at most 4. The buckets of the spatial hash stay 2 tiles in every world (section 2).
9. **Food in the water is shared with a hash-ordered remainder.** 2D leaves the remainder on the tile.
10. **Wall forces and buoyancy are new**, and so are vertical pitch turns: each turn event draws both a yaw and a pitch amount.
11. **Two places bend the "no float, isqrt32 only" rule on the CPU without changing a bit.**
    - The scent stencil's `floor(sum / 12)` is `div12(sum) = floor(floor(sum / 4) · 2796203 / 2^23)` in doubles; the sum is under 2^24, the product under 2^45, and the result is the exact floor (tested for every sum below 2^24).
    - The kernel's square root is `isqrtFast`, a floored double square root (section 1).
    - A WGSL port uses `u32 / 12u` and `isqrt32`.
12. **No events list, alarms or travel counter.** The census has the counts listed in `Roam3dCensus`; counters are not part of the digest.

## 9. Roam3dParams (the uniforms)

| Param | From | Default |
|---|---|---|
| seed | seed | 1 |
| matter | matter | 600000 |
| patchFood, patchRadius, patchEvery | same | 3000, 2, 6 |
| snowLo | `(round(snowFrom·1024) · fy) >> 10`, at most fy - 1: a field layer | 8 (32 in the cubes) |
| sinkQ10 | round(sink·1024) | 32 |
| recycleQ16 | round(recycle·65536), at most 65535 | 256 |
| bite, birthStore, minStore, cap4 = 4 birthStore | same | 3, 100, 16, 400 |
| leakSideQ16, leakCellQ16, shellSideQ16 | round(·65536); shell: floor(leakSide·shellLeak/65536), = leakSide without kinds | 1024, 256, 1024 |
| moveCostQ16, swimCostQ16, turnMaxQ16, mutQ16, planMutQ16 | round(·65536) | 2048, 4096, 1024, 1311, 3277 |
| mutStep | same | 64 |
| flowQ10 | round(flow·1024) | 16 |
| wearQ32 | floor(2^32 / life), 0 without life | 2147483 |
| scentIters, scentDecayShift, scentGain | same | 4, 9, 8 |
| substeps, keep, kBond, kBrace, kRep, kWall, vMax, thrustMax | same | 4, 192, 96, 64, 256, 64, 1024, 240 |
| liftK, liftMax | lift, liftMax | 4, 48 |
| pitchMax, ccRounds | constants | 220, 24 |
| kinds, drain, seal, sight, shellBiteQ16, planFields | HUNT keys (drain and seal do not need kinds) | 0, 0, 0, 0, 65536, 3 |
| thrustOn | 0 with `thrust: false`, else 1 | 1 |
| steerOn | 1 with `steer: true`, else 0 | 0 (left out of the params key when 0) |
| wearShelter | `wearShelter` (1 to 4; needs `life`), 0 when absent | 0 (left out of the params key when 0) |
| grounds, groundsHold | `grounds` (1 to 16) and `groundsHold` (1 to 1,000,000), both or neither; 0 when absent | 0, 0 (both left out of the params key when off) |
| mouthDrag | `mouthDrag` (0 to `keep`; needs `kinds`; reference kernel only, section 4.10) | 0 (left out of the params key when 0) |
| groundsDrift | steps a feeding ground takes to slide one field column (1 to 1,000,000), only with `grounds`; 0 when absent | 0 (left out of the params key when off) |

Constants: D = L = 1024; R3_SENSE = 717; touch reach 1280; R3_SHALLOW2 = 768²; radius 512; swim dead band 512; scent food cap 1023, scale 4; R3_SCENT_MAX = 2^20 - 1; R3_MATTER_MAX = 2^30; R3_GAP_MAX = 46340; R3_SIZE_MAX = 512; R3_CAP_MAX = 131072; R3_FIELD_VOXELS_MAX = 2,097,152.

`matter` in the table is the tank's; the cubes' are in section 2, and any matter must pass the three product checks of section 1. `fieldTiles` is geometry, like `size`, `height` and `cap`: `roam3dDims` reads it, the shaders take it as constants of the dims, and it is no part of `Roam3dParams` or of the params key.

## 10. Verification

- `pnpm vitest run packages/softroam3d-ref` covers:
  - conservation and dead slots at every step (seed 1), every 10 steps (seeds 2, 3);
  - determinism;
  - snapshot and restore: a restored world steps the same; a snapshot of another geometry, other params, bad lengths or bad scalars is refused before anything is written, and the world then steps as a twin that never saw it;
  - the u32 step: 2^32 restores and steps as 0; the step from 0xffffffff through 0 and 1, pinned; the seal across the wrap;
  - flow budgeting: a mother of 800 with nine daughters of 16 at flow 1/8, through flow and death, pinned;
  - a single unit of snow high in the water reaches the floor, then the reservoir;
  - `sight`, `shellBite` and `shellLeak` refused without kinds, while `drain` and `seal` are accepted (`test/review.test.ts`);
  - an exact touch transfer (4 from prey to mouth), and a full step with it, pinned;
  - the founder spacing test against exact arithmetic, including the case that overflows a plain u32 square sum;
  - slot and hand-over order;
  - the half-torus wrap;
  - a stretched bond of more than 16 tiles;
  - a 64-cell one-bucket pile;
  - chains of 200, 1024 and 8192 cells;
  - HUNT, including a directed sight case where an aim forms, the body turns in yaw and pitch, and the mouth feeds;
  - 2,000 steps of the default aquarium;
  - the gate's fixed cadence and its failure on extinction; the control keys' default path; the `cube` command's arguments and its run on the CPU twin and on stand-in twins (below);
  - `isqrtFast` against `isqrt32` and `div12` against `floor(s / 12)`;
  - the cube worlds (`test/cube.test.ts`, `test/presets.test.ts`, and additions to `int`, `kernel`, `labels` and `restore`): the dims of the 128, 256 and 512 cubes and every bound of section 2; `fieldTiles` 2 equal to absent by digest at every step, params key and snapshot, the HUNT rules too; worlds at `fieldTiles` 4 and 8 with the residual exactly 0 at every step on two seeds, one history a seed; what sinks from a bottom voxel landing on its T² tiles exactly; the scent source, the read between voxel centres and the slope one field voxel either side; a patch and a death on field voxels; a crowded field voxel shared once whichever buckets its askers sit in, with an asker in each of 64 buckets at every remainder from 1 to 63; a bond the height of the column at 128, 256 and 512 tiles; `r3Spaced` and the held gap in wide worlds, and the default founder count never passing the cap; the three matter products between 2^31 and 2^32, and a world of 9.6 million matter conserving it; `stretchLen` and `wrapDelta` on the rings of 256- and 512-tile worlds; a snapshot refused under another `fieldTiles`, or with water and scent as long as the bucket grid; the named worlds (the tank the default config key for key, each world's numbers, each founding every founder and stepping with the residual at 0); a chain of every slot of the largest cap, 131,072 cells, labelled inside K rounds under seven slot orders. No digest of a 4- or 8-tile world is pinned in the CPU tests; the pins are all of 2-tile worlds and did not move;
  - short vectors (rule version 2): `unitQ14` against exact arithmetic on every delta within 12 units per axis and on axes and diagonals from 1 unit to 2^31 - 1 (length within its bound, direction within 2^-11), exhaustively that the short tier is never more than 1/128 too long; a daughter of a mother (1, 0, 1) away lands one diameter out (1,029.5; 1,448 before), and the turned daughter of a nearly vertical pair one diameter out level; a spring between cells (1, 1, 0) apart pushes with (-727, -727, 0) at stiffness 256 (before: (-1023, -1023, 0));
  - engulf and sheltered wear (`test/aggregate.test.ts`): an exact touch transfer with kinds off (+1 to the larger body, -1 from a lone cell; +3 at drain 3), equal and sealed bodies not acting, the default config's params key and the keys of two other configs as literals captured before the change, `wearShelter` absent or `undefined` equal to the world without it by digest at step 200, the threshold against exact BigInt arithmetic at the largest q (and for every shift and e), a lone cell wearing exactly as before, covered cells wearing less, the key refused out of range, not whole, as a string, or without `life`, and pinned digests of an engulf world, a shelter world with deaths, and both rules together;
  - pinned digests (`test/pins.test.ts`, which the GPU golden should assert too; the HUNT pin asserts that touch has moved matter).
- `deno run -A --no-lock tools/softroam3d.ts gate --seed N --steps 12000` runs ONE RUN of the ecological gate (its header has the per-run predicate and the controls `--founders floor`, `--buoyancy off`, `--thrust off`). It evaluates at step 0 and every 100 steps, prints a final JSON line with `run: { pass, reasons }`, `fullYear` and a `note`, and exits 1 on a failed run. A single run never judges the Phase A bar, whatever its length.
- `deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--allow-seen]` judges the Phase A bar: at least four distinct seeds, each a full year actually run (at least 12,000 steps), the default config. It refuses fewer seeds, a repeated seed or a shorter year before running (exit 2), and refuses seeds 1 and 2, which were used to tune the defaults, unless `--allow-seen` is given (then the JSON says `heldOut: false` and the human line says the run is not a held-out test). Its JSON carries two verdicts. `phaseA`, the pre-stated bar fixed on 2026-11-28 before any unseen seed was run, is every run passing the per-run predicate (final share and second-half mean at least 0.30): one reading of the plan's "at least 30% of live cells must persist off the floor across a full seasonal year". `phaseAStrict` adds that the off-floor share is at least 0.30 at every evaluation from step 1,000 on, on every seed (the first 1,000 steps are the founding transient). The exit code follows `phaseA`; both are printed plainly in the human-readable line just before the JSON line, which stays the last line. `minShareBySeed` (from step 0) is reported, not judged. The shared runner (`runPhaseA`, `runGate`) refuses steps, cadences and seeds that are not whole numbers in range before running anything (RangeError), and both verdicts judge the steps a run really executed (`stepsRun`). The runs are sequential on the CPU twin, about two and a half minutes a seed on an M1 Max (about ten for four). Census lines of both commands carry the shares of live cells in bodies of 2+ and 3+ and the count of release-only cells: cells from whose CURRENT plan no keep act is reached walking forward from mode 0 or the current mode (defined in the tool's header; a cell counted this way can still keep a daughter after a step back). That is not a statement about a lineage's future: a released daughter's plan copy can differ in one place and bring a keep act back. `gate` refuses an unknown config key or a value the kernel refuses before founding (exit 2). Keep `--no-lock`: without it a top-level `deno run` rewrites deno.lock.
- `deno run -A --no-lock tools/softroam3d.ts cube --world tank|cube128|cube256|cube512 [--seeds 11,23] [--steps 12000] [--cadence 100] [--every 1000] [--gpu [--per-submit 16]] [--readback]` runs a named world (section 2) on the CPU twin or, with `--gpu`, on the WGSL twin. It is not the Phase A gate and gives no Phase A verdict: `gate` and `phase-a` are unchanged, `phase-a` still takes the default config on the CPU twin only and refuses `--world` and `--gpu`, and no bar has been stated for a cube. Its header in the tool is the full description; in short:
  - **A world's name fixes its config.** `cube` takes the preset's config for each seed and the preset's founders, and no config key (`--lift 0` is refused, exit 2). One run a seed, one after the other.
  - **With `--gpu`** the tool imports `packages/softroam3d-gpu` (only then), asks for a device sized for the world (`requestRoam3dDevice`), founds the world on the host, uploads it to a fresh `Roam3dGpu` for each seed and steps it on the device `--cadence` steps at a time. A WebGPU error or a lost device ends the run with exit 1; it is never read past.
  - **Evaluations** are at step 0, every `--cadence` steps (default 100) and the last step. Unlike `gate`'s fixed cadence, `--cadence` moves the evaluation points, so a mean over evaluations depends on it, and the JSON records it. Each reads the twin's census: step, live cells, bodies, the largest body, the cells with `y > 2` tiles and the residual. On the GPU that is `Roam3dGpu.census()`, a reduction on the device that reads back 32 bytes.
  - **The whole state** is read at every evaluation on the CPU twin, and on the GPU twin at the last evaluation only, or at every one with `--readback`. Where it is read the line also has `upperHalf`, the share of live cells with `y > height / 2` tiles, the mean height, the shares in bodies of 2+ and 3+, and the release-only count. Where it is not read those are null in the JSON, never estimated.
  - **Checks**, all required, which the exit code follows (0 pass, 1 a failed check or a run that could not be made, 2 bad arguments). The run stops at the first evaluation that fails one: the census is of the step the run has reached; the residual is exactly 0; live cells > 0; at step 0 the twin's census equals the founded CPU world's; wherever the state is read, on either twin, the kernel's state check accepts it (`checkRoam3dState`, which `restore` and `Roam3dGpu.upload` run: every bound and link, matter adding up exactly), `roam3dLabelFault` finds no fault (section 4.2) and the census equals the same counts taken from the state; on the CPU twin, `ccUnconverged` is 0 at every evaluation.
  - **Output.** The last line is one JSON object: `pass`, the per-seed `results` and, with `--gpu`, the adapter. Each result has `liveCells`, `bodies`, `largestBody`, `finalShare`, `upperHalfShare` and `residual` at the last evaluation, its `checks`, and every evaluation in `lines`.
  - **Reported, not judged:** the gate's share test (final and second-half mean off-floor share at least 0.30), as `shareTest`. In a column 128 to 512 tiles tall nearly every cell is above 2 tiles, so it says little there; `upperHalf` is the number to read. Seeds 1 and 2 are run, with `heldOut: false` in the JSON.
  - `pnpm vitest run packages/softroam3d-ref` covers its arguments, the tank on the CPU twin against `gate` on the default config (the same cells, bodies and shares), the upper-half share against a count made in the test, and each check on a stand-in twin (a census with a residual, a wrong step, no cells, a step 0 that is not the founded world's, a mislabelled state, a state that cannot be read, a state the kernel refuses, an unconverged labelling). The device path has no unit test: it is exercised by running `cube --gpu`. On 2026-11-29 on an Apple M1 Max, the tank (seed 3, 300 steps, `--readback`) and `cube256` (seed 7, 30 steps) gave identical lines on both twins, and all three cubes (`cube128`, `cube256`, `cube512`) completed a full 12,000-step year on unseen seed 11 (`--cadence 2000 --gpu --readback`) with exact zero residual, zero label faults, and zero state faults (87.9% to 91.6% upper-half share; 16,374, 67,981, and 67,329 live cells at step 12,000). That is one unseen seed per cube, not a multi-seed gate study.
- `deno run -A --no-lock tests/deno/softroam3d_golden.ts` compares the GPU twin with the CPU after every step (section 4.2 for its label checks). Its cases include a world where 512 kept daughters ask about 1,900 brace partners in one step at cap 1024 and more than cap of the requests are granted, so a granted request sits past index cap - 1 whatever order the atomic hands indices out in; with the request passes dispatched for only `cap` threads that case fails at step 1. Another case fills every slot with cells ready to divide, so there are winners and no free slot and nothing can be born (the GPU twin had a pass, `divRank`, that it skipped then; that pass is gone, section 11, and the case keeps its name); its watch shows the world stays full with no division, and that the same state with one cell taken out divides at once. The short-vector case (rule version 2) divides a daughter from a mother (1, 0, 1) away and turns a daughter off a nearly vertical frame (both through the short tier), and repels two unlinked cells (1, 0, 1) apart through the spring's short branch, at kRep 128 so the push, (-363, 0, -363) (rule version 1: (-511, 0, -511)), stays under vMax (at the default 256 both versions' pushes clamp to the same velocity, and a twin with the old branch matched); its watch checks the deltas going into step 1, that the repulsion push stays under vMax on both formulas and differs between them, the deltas divide saw, and that both daughters land one diameter out. The division-rivals case's watch checks the contest is real: each parent alone gives birth, the lone daughters land within 717 of each other, the pair gives exactly one birth, neither lone spot is within 717 of a cell of the paired world (so neither is blocked before the contest), and the one daughter sits on one of the lone spots; a CPU self-check shows the watch refuses a pairing whose spot is blocked by the other parent. The helper self-test runs `unitQ14` on the device against the CPU, on shifted draws that reach both tiers. A name filter that matches no case exits 2, and a run that compares no step never prints PASS. Since the cube worlds (as the file stood on 2026-11-29) its cases also include worlds at `fieldTiles` 4 and 8, a crowded field voxel of several buckets, a bond the height of a 512-tile column, the three cubes for 3 steps each with pinned digests, and cases that force the GPU twin's fallback paths (more than 1,024 division winners, more than 1,024 survivors to relabel after deaths, a chain of all 131,072 slots).
- `pnpm vitest run packages/softroam3d-gpu` includes `Roam3dGpu` on a recording fake device: `step(n, perSubmit)` takes a whole `n >= 0` and a whole `perSubmit >= 1` (RangeError otherwise, nothing submitted), runs exactly `n` steps with one render pack a submit, and `step(0)` does nothing; `upload` packs the render buffer on the device; every pass is dispatched with `passShape`'s workgroups, the one function the shader bound and the dispatch both come from; and `upload` refuses a state `checkRoam3dState` refuses before writing anything. `Roam3dGpu.create` runs compilation and buffer creation inside one validation error scope that is popped on every path out (every compilation job is waited for with `allSettled`), and destroys what it made on any failure: the fake device checks the scope depth returns to zero and every buffer made is destroyed, for a rejected pipeline, a shader that does not compile, a failure after the buffers exist and a caught validation error. Since the cube worlds (as the tests stood on 2026-11-29) it also covers: `labelBodies` run only on the first step after an upload and skipped after it (section 4.2); `census()` reading back only 32 bytes with the largest body and the exact residual; and `roam3dGpuNeeds` and `requestRoam3dDevice`, with `create` refusing a device whose limits are too small.

## 11. Scaling: what the cube worlds changed, and what is still limited

Phase A ran at 128 × 128 × 32 with cap 8192, and this section listed the limits known before the twin was taken further. Those limits were removed on 2026-11-29, when the worlds grew to 512 tiles and 131,072 slots (section 2). None of it changes a rule: the GPU twin must still equal the CPU twin bit for bit, and the golden compares them after every step. `packages/softroam3d-gpu/src/passes.ts` is the full specification of the GPU twin (81 compiled compute passes; 125 steady-state dispatches per step across the default active stages, 168 on the first step after upload with `labelBodies`, plus 1 render `pack` per submit).

**What was replaced in the GPU twin.** At Phase A three passes were quadratic in their counts, each in one dispatch, and the bucket table was dense (one entry a coarse voxel):
- `hashRank` ranked a cell within its bucket against every cell of the bucket, O(n²) in a bucket's count;
- `divRank` ranked each division winner against every winner, O(W²);
- `braceGrant` ranked each brace request against every request, O(R²), with R up to 4 cap;
- a dense table has an entry for every bucket of the world: 65,536 in the tank, 16.8 million in a 512-tile cube, whatever lives there.

In their place:
- **A sparse spatial hash in a dedicated read-only buffer `H`, O(cap).** The buckets that hold a cell live in an open-addressed table sized by the cap (`4 × cap`, interleaved 4-word entries), keyed on the bucket index, with one occupancy bit per bucket (`occBits`, tested by word-level row masks `occRowMask`) and one bit per 2³ super-voxel (`superOccBits`, for sight) tested before probing. Rebuilding clears only the entries the previous build filled. A bucket's cells are laid out as a contiguous run by a 2-pass parallel prefix scan (`hashScan1`, fused `hashScan2`) and scattered with coalesced positions (`H_bPos`) in arrival order without `hashRank` (no rule depends on in-bucket order, section 4.1). Splitting `H` out of the read-write scratch buffer `S` lets consumer passes (`mechForces`, `upkeep`, `divCand`, `divRival`, `braceReq`, `eatRemW`/`eatRemF`) bind `H` as `var<storage, read>` for read-only L1 caching, while moving the render buffer `RD` to `@group(1) @binding(0)` alongside ping-pong indirect buffers `IND_A`/`IND_B` keeps every pass at `<= 8` storage buffers per stage (within WebGPU default limits).
- **Parallel prefix scans** (a workgroup scan followed by a scan of workgroup sums) lay out the bucket runs and compact the free slots.
- **Compacted `divRival` and hybrid winner sort by cid:** `divRival` compacts viable mothers into `viableList` and uses a shared-memory tiled all-pairs pass when `viableN <= 1024`, falling back to the 5×5×5 hash scan above 1,024. Winners are sorted by ascending cid with a single-workgroup bitonic sort up to 1,024 winners and four passes of an 8-bit LSD radix sort above that. Slots still go to winners by ascending cid (section 4.5); `divRank` is gone.
- **Workgroup-parallel `braceReq` and O(R) per-partner `braceGrant`.** Each placed kept daughter dispatches one 64-thread workgroup (via 2D indirect `IND_BRACE_REQ`) scanning the 125-bucket 5×5×5 neighborhood in parallel with a shared-memory top-4 tree merge. Requests are linked to their partner as they are made, and each partner ranks only its own requests by `(pairHash, daughter cid)`, the same total order as before.
- **Labelling** in place with 8-hop pointer jumping (`SV_ROUNDS_LABEL = 20`, `SV_ROUNDS_DIE = 14`), skipping top-of-step `labelBodies` once roots are canonical, and relabelling after deaths only the bodies a death touched via single-workgroup `dieLabelFast` for `M <= 1024` survivors (section 4.2, where convergence checking is stated).
- **Fused field passes.** `sinkSettle` fuses per-column water sinking, floor settling, and floor recycling in one pass; `scentPass2` fuses two scent diffusion iterations per dispatch with 2.5D shared-memory temporal blocking and on-the-fly source computation over ping-pong scent buffers `SN0`/`SN1` (eliminating `scentCopy` for `scentIters >= 2`).

**What is still limited, or not known.**
- **The pair scan inside a bucket is still quadratic in the bucket's count**, on both twins (section 4.1). It is a cost, never a change of result.
- **A per-body contact sum can wrap** (section 12), and the count of contacts that could reach it grows with the cap.
- **Buffer totals** (every compute buffer, including the render cells buffer the pack pass writes, before the renderer's own resources), from `roam3dGpuNeeds(dims).totalBytes` on 2026-11-29: **4.6 MiB** (`4,813,840 B`) for the tank, **18.1 MiB** (`18,997,264 B`) for `cube128`, **63.6 MiB** (`66,637,840 B`) for `cube256` and **66.3 MiB** (`69,488,656 B`) for `cube512`, with max single storage buffer bindings of 1.44 MiB, 5.75 MiB, 23.00 MiB and 23.00 MiB — every one inside WebGPU's default device limits. They move with the scratch layout; ask the function, not this line.
- **Only one GPU has run the twin:** an Apple M1 Max, through Metal (Deno's native WebGPU and Chrome's Dawn/Tint). Every golden, digest, browser check, and 1-year cube run in this document comes from it.
- **The cubes have no multi-seed gate study yet.** Their amounts (section 2) rested on seed 1 CPU trials, and all three cubes passed a 12,000-step GPU year on unseen seed 11 (`tools/softroam3d.ts cube --gpu --readback`, section 10). No bar or multi-seed preregistered study for the cubes has been set yet.
- **No speed is claimed here.** `tests/deno/softroam3d_bench.ts` measures steps a second for a named world on either twin.

## 12. Known quirks kept on purpose

These are rules of the twin as built, written down because a review (PR #191, 2026-11-28) found them. A second item, the too-long birth frame of a very short mother-to-daughter delta, was fixed by a deliberate rule change (rule version 2, section 1, short vectors), which re-pinned every digest. The four-seed year of gate results (seeds 11, 23, 37, 58) and the controls were first recorded at rule version 1 and run again at rule version 2 (commit 25033436); NOTE-3D.md and NOTE-6.md report the version 2 numbers, with the version 1 figures beside them for comparison. The quirk below is kept: changing it is a rule change, and would need new pins and a rerun of those results, not a fix.

- **A per-body contact-normal sum wraps at 2^31.** In each mechanics substep a body adds `idiv(n, 16)` for every pressing contact to its sums N and S (section 4.4, step 2), as i32 on both twins: wrapping adds on the CPU, wrapping atomic adds on the GPU. A summand is at most 1024 in magnitude, so a component can wrap only when one body has at least 2^21 pressing contacts in one substep, all pressing the same way (exactly 2^21 contacts of +1024 already make -2^31). Then the sum's sign flips, `unitOf` takes a normal pointing the other way, and the thrust or velocity that presses into the contact is not removed. The contacts of one body in one substep are at most size × (live - size) <= cap² / 4, under 2^21 for cap <= 2896, so no world at cap 1024 (the small-world pins and goldens) can reach it. At the Phase A cap of 8192 the bound is 2^24, so the wrap is not ruled out there: reaching it needs about 1,450 cells of one body inside one diameter of 1,450 cells of others, which no recorded run has shown, but nothing in the step forbids it. The bound grows with the cap, to 2^28 at cap 32,768 and 2^32 at cap 131,072 (the cubes), so it is no more ruled out there. Whether a founded world can get there is not established. No check refuses such a state: the only simple bounds (on cap, or on size × (live - size), which can reach 2^24 at cap 8192 and 2^32 at cap 131,072) cannot be shown never to refuse a state the step produces, and `upload` runs that check on live worlds. Both twins wrap the same way, since a wrapping i32 sum does not depend on order, so they should stay equal bit for bit even past the wrap (an argument from the arithmetic; no golden case reaches the wrap). A fix (a wider sum, or a sum that saturates without depending on order) would change results only past the wrap, but it cannot be shown to leave every state the step can produce unchanged.
