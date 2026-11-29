# Soft Roam 3D, Phase A: the contract

Date: 2026-11-28. Rule version `R3_RULE_VERSION = 2` (2 since 2026-11-28: short vectors take their length at 64 times the scale, section 1; the version word is part of every digest, so every digest moved with it).
Reference: `packages/softroam3d-ref/src/kernel.ts` (the CPU twin), on top of the shared helpers in `int.ts`, `layout.ts`, `digest.ts` and `render-layout.ts`. Plan: `PLAN-3D-WEBGPU.md`, Phase A only (128 x 128 x 32, cap 8192).

This document states the rules precisely enough to port them to WGSL. Where it and the code disagree, the code is the specification and this document is wrong.

## 1. Arithmetic

- All dynamics use 32-bit integers. A product is `Math.imul` (WGSL `*` on `i32`/`u32`), results are brought back with `| 0` or `>>> 0`, and divisions use `idiv` (truncates toward zero; `x / 0 = 0`; `INT_MIN / -1 = INT_MIN`), `udiv` and `umod` (`x / 0 = 0`, `x % 0 = 0`). `>>` on a signed value is arithmetic, as in WGSL.
- Roots: `isqrt32` (16 rounds of the bitwise method). The CPU kernel uses `isqrtFast(n) = floor(sqrt(n))` in doubles, which is bit-identical to `isqrt32` for every u32: the double square root is correctly rounded, and `sqrt((r+1)² - 1)` is at least 2^-17 below `r + 1 <= 2^16`, far beyond the rounding error there. Tested at every `k²` and `k² - 1` up to 2^32 and on 40,000 draws. The WGSL twin runs `isqrt32`.
- Every hash `% n` is `umod`. Hashes are u32. The wear test compares unsigned.
- **Unit vectors** of a world delta or of a per-body sum go through `shiftFor(v)`: the smallest right shift after which every component's magnitude is at most 16382, with no cap on the count. Then `v >> s` (rounding toward minus infinity) is within R3_MAX_DELTA, so `nearSq` never refuses it and a component times 2^14 stays under 2^28. The shared `stretchShift` stops at four shifts, which is too few for sums, so the kernel does not use it.
- **Short vectors** (rule version 2). A floored length `l = isqrt(|v|²)` is short of the true length by under one unit, so a direction `v · 16384 / l` is too long by a factor under `1 + 1 / l`: harmless at `l >= 128`, but at (1, 1, 0) it is (16384, 16384, 0). So wherever a direction is formed from a floored length (`R3_SHORT = 128`):
  - `unitQ14(v)`, the Q14 unit of any i32 delta: `s = shiftFor(v)`, `n = |v >> s|²`, `l = isqrt(n)`; false (nothing written) at `l = 0`. At `l >= 128` the unit is `(v >> s) · 16384 / l`, as at rule version 1. At `0 < l < 128` (then `s = 0` and each component is under 128 in magnitude) the length is taken at 64 times the scale, as the contact normal does: `(64 v) · 16384 / isqrt(4096 n)`, with `4096 n < 2^26` and `|64 v| · 2^14 < 2^27`. Every division is `idiv` (toward zero).
  - **Bound:** the unit is never more than 1/128 too long (at `l >= 128` by the floor; in the short tier the scaled root is at least 128 when `n >= 4`, and at n = 1, 2, 3 the excess is exactly 0, 0.57% and 0.77%, checked exhaustively for every short delta) and is under 2 units short (the three truncations). Its direction is within 2^-11 of the true one (a shift costs under `sqrt(3) / 8191`). So (1, 1, 0) gives (11650, 11650, 0), (1, 0, 0) gives (16384, 0, 0) and (3, 4, 0) gives (9830, 13107, 0).
  - The same short tier is used by the spring direction (section 4.4) and by the birth frame's horizontal perpendicular (section 4.5), and `unitQ14` gives the birth frame and the chase unit toward an aim (sections 4.5 and 4.3). The contact normal keeps its own rule (64 times the scale under `d² = 16384`, else 8 times, for `d² < D²`), which agrees with `unitQ14` on every delta under 128.
  - Unchanged on purpose: `unitOf`, the unit of a per-body contact sum (its boxed rule already requires `l >= ceil(count · 256 / 2^s) >= 256` unshifted); the velocity clamp (it rounds its root up and divides only when `|v| > vMax`); the thrust rescale (it divides only when `|u|² > 1024²`, so `l >= 1024`); and the angles `pitchOf(isqrt(dx² + dz²), dy)` of an aim and of a released daughter, which floor a horizontal leg fed into `angle10` rather than divide by it.
  - Every delta at least 128 long (or shifted) gives exactly the result of rule version 1. With the version word left at 1, the new rule left every pin, and every golden end digest but three (the coincident-pair pile and the two fuzz cases), as they were.
  - How often it fires (measured 2026-11-28 on seed 1's 12,000-step default year, the only seed measured): no birth-frame delta was under 128 units (173,032 `unitTo` calls at rule version 1, shortest about 503 units), and no spring length was under 128 (182.5 million calls, shortest 267). But a nearly vertical frame (horizontal part under 128) formed 5 times at rule version 1, and at step 7,090 a cell turned a daughter off one, (-48, 16384, 32), through the perpendicular's short branch: a newborn landed 6 units off, and the run differs from there (census lines equal through step 7,000, different from step 8,000 on).
- Config fractions become integers once, in `roam3dParams`, by `Math.round(x * 2^k)`. `roam3dParams` (and so `validateRoam3dConfig`, the world and `Roam3dGpu.create`) refuses a key the config does not have (`R3_CONFIG_KEYS`, tied to the `Roam3dConfig` type), so a misspelt control is never silently ignored; a known optional key present as `undefined` is the same as absent. The step reads only `Roam3dParams` (section 9). Those are the uniforms the GPU twin uploads.
- Serials (`cid`) stay below 2^31, so `i32` and `u32` comparisons agree. A birth that would pass `R3_CID_MAX` does not happen.
- **Matter bound:** `matter <= R3_MATTER_MAX = 2^20 - 1`. The binding product is ask times food in a crowded split. An ask is at most `bite <= 4 birthStore <= 1024`, and food per voxel is at most the matter, so the product stays at or below `2^30`. The sink share (`<= 1024`) times water (`<= 2^20`) and the flow share (`<= 128`) times a store difference stay below 2^31 for the same reason. The default aquarium uses 600,000.
- **No store goes below zero.** Every transfer out of a store is held to what the store holds as the stage reads it: the move and swim cost is not paid (and the cell does not thrust) when it exceeds the store; upkeep is held to the store; touch takes at most `floor(store / takers)` per taker from a snapshot; flow gives at most `floor(store / giving links)` per link from a snapshot (section 4.5); division gives half. Food leaves a voxel or tile only as eaten (the shares sum to at most the food) or sunk, settled or recycled (each at most what is there). So `die` adds a non-negative store to an unsigned water voxel.

Bounds on individual products are given beside each product in the code. The ones that matter:

| Where | Product | Bound |
|---|---|---|
| pair distance | `dx² + dy² + dz²`, every axis under D = 1024 (rejected first) | < 2^22 |
| any other near test | `nearSq`: any axis over 16383 returns `R3_FAR` | < 2^30 |
| bond/brace spring | delta capped per axis at 4 L = 4096 by `delta * 4096 / max\|delta\|` (`\|delta\| <= 2^17`, so the product is under 2^29); then `(len - rest) * delta` | < 2^26 |
| contact normal | `dx * sc * 16384 / isqrt(d2 * sc²)`, sc = 64 if d2 < 16384 else 8 | < 2^27 |
| projection | `h · unit` with `\|h\| <= 2^14`, unit Q14 | < 2^30 |
| velocity clamp | `\|v\|² <= 3 · 2^28` after halving to 16384 | < 2^30 |
| scent read | `trilerp10` on values `<= R3_SCENT_MAX`; slope `(e - w) * gain * 1024 / (e + w + 1)`, computed only when `\|e - w\| gain < e + w + 1 <= 2^21` | < 2^31 |
| buoyancy | `(home - y) * liftK`, `\|home - y\| <= 2^17`, liftK <= 1024 | < 2^27 |
| contact sums | normals are added at 1/16 (`<= 1024` each) | wrap only past 2^21 pressing contacts on one body (deliberate: the sum is then meaningless but still the same on both twins) |
| recycle | `floor(f * rq / 65536)` as `(f >> 16) rq + ((f & 0xffff) rq >>> 16)`, with `rq <= 65535` and the low product held as a u32 | < 2^32 |

## 2. Geometry and state

- Units: R3_U = 1024 to a tile. A cell is a sphere of diameter D = 1024 (radius 512). x and z wrap on `[0, size·U)`. y runs over `[0, height·U]`, held there, and does not wrap.
- Grids (from `layout.ts`): floor tiles `size²`; coarse voxels of 2 tiles `(size/2)(height/2)(size/2)`, index `(vy·cz + vz)·cx + vx`; super voxels of 4 tiles, same index order. A spatial-hash bucket is a coarse voxel.
- **Scalars:** `step`, `nextCid`, `reservoir` (and an empty `extra`).
  - `step` is a **u32**. The step ends with `step = (step + 1) mod 2^32`, so 0xffffffff is followed by 0. Nothing in the state can tell step 0 after the wrap from step 0 at the start: both skip the scheduled patch (section 4.6), and the patch phase jumps at the wrap (2^32 mod patchEvery is 4 for 6). `since` is held as the low 32 bits of a step and the seal test is `(step - since) mod 2^32 < seal`, so the seal runs across the wrap (and would re-arm 2^32 steps after a release). No other field holds a step.
- **Fields:** `floorFood` (per tile), `waterFood` (per coarse voxel), and `scent` (per coarse voxel, `<= R3_SCENT_MAX`).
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

**Snapshots.** `snapshot()` copies the state with the geometry (`size`, `height`, `cap`) and `paramsKey = roam3dParamsKey(params)` (every `Roam3dParams` integer, in order, as `key=value` joined by commas; it includes the seed). `restore(snapshot)` checks everything before the first write and refuses, leaving the world untouched, any state the step cannot hold. The check is one function, `checkRoam3dState`, which `Roam3dGpu.upload` runs too (before its first buffer write), so neither twin is ever handed a state that takes an index out of range. It refuses:
- a geometry or params key other than the world's;
- `step` not a whole number from 0 up (it is then taken mod 2^32), `nextCid` not in `[1, R3_CID_MAX + 1]`, `reservoir` not in `[0, matter]`;
- a cell field that is not an `Int32Array` of `cap`, a field that is not a `Uint32Array` of its length, a scent value past R3_SCENT_MAX;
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
| 1 | PATCH | 0 | scheduled patch centre: vx = h mod cx, vz = (h >>> 16) mod cz |
| 15 | PATCH_Y | 0 | scheduled patch layer: snowLo + h mod (cy - snowLo) |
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
| 11 | SETTLE | bottom voxel index | start tile of the settling remainder |
| 12 | RECYCLE | tile index | rounding of floor recycling |
| 13 | EAT_WATER | cid | remainder rank in a crowded voxel |
| 14 | EAT_FLOOR | cid | remainder rank on a crowded tile |
| 16 + g | MUT | mother cid | gene g (0 chase, 1 drive, 2 turn, 3 lift) copy error (16 to 19) |
| 20 | SINK | voxel index | rounding of the sinking share: one more unit when `(h & 1023) <` its fraction |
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

The live cells are put in buckets (their coarse voxel, y held inside the column), each bucket a contiguous run in ascending cid. Every bucket is rebuilt from current positions: before each substep and before life. With `sight`, the super-voxel occupancy mask is set as well. Which order the runs lie in does not matter, and no stage depends on order within a run (every in-bucket choice is by a total order on hash and cid).

**No bucket bound.** A bucket holds every live cell in its voxel, however many: there is no cap and nothing is ever truncated. Every scan below runs over the **full contiguous sorted range** of each bucket it visits. The cost of the pair scan in one bucket is quadratic in its count (8,192 cells in one bucket would be about 33.5 million pair checks a substep); that is a cost, never a change of result. Where a stage keeps only a few of the cells it meets, it keeps a fixed number by a total order: touch keeps the four least by `(pairHash(TOUCH), cid)`, a brace request the four least by `(pairHash(BRACE), partner cid)`, a grant the free places' worth of least `(pairHash(BRACE), daughter cid)`, and sight the one least by `(d², pairHash(SIGHT), cid)`. None of these depends on the order cells are met in.

**Neighbourhoods:** "the 27 buckets" of a position are the 3 x 3 x 3 around its bucket, with x and z wrapping. Layers below the floor or above the surface are **skipped, not clamped**, so no bucket is counted twice; the grid is at least 8 buckets wide. Reaches: 27 buckets hold every cell within 2 tiles of the position; 5 x 5 x 5 hold every cell within 4 tiles.

### 4.2 labelBodies

A body is a connected group over mother links and braces.

- Labels are slots, with `f[s] = s` at the start.
- Each round reads `f` and writes `g`, initialised as a copy of `f`.
  - For each live u: `g[u] = min(g[u], f[f[u]])` (shortcut).
  - For each link (u, v) of u (its mother and its four braces), with `gu = f[f[u]]` and `gv = f[f[v]]`:
    - `g[gu] = min(g[gu], gv)` and `g[gv] = min(g[gv], gu)` (hook the grandparents);
    - `g[u] = min(g[u], gv)` and `g[v] = min(g[v], gu)` (aggressive hooking).
  - Then `f = g`.
- Because each round is a pure function of the round before, an unconverged result is still the same on both twins.
- At most `R3_CC_ROUNDS = 24` rounds. The CPU stops early on a round that changes nothing; the rest would change nothing.
- Then `minCid[label] = min cid` over the body, the cell holding it writes `rootOf[label] = slot`, and every cell sets `root = rootOf[f[s]]`.
- **Converged** means `f[f[u]] == f[u]` for every u and every link joins equal labels (`componentsConverged()`). The census counts labellings that end unconverged (`ccUnconverged`, which must stay 0).
- Both twins run the same bounded labelling, so a labelling cut short would leave them agreeing on the same wrong roots. The GPU golden therefore also checks the roots apart from it: `roam3dLabelFault` (`label-check.ts`) runs union-find over the live mother links and braces, and every live cell's root must be the slot of the lowest cid of its component; it holds at the end of every step. The golden asserts the CPU's `ccUnconverged` stays 0 and runs `roam3dLabelFault` on the GPU readback after every step, and for the cases built as one connected body (the two long chains and the brace case) asserts exactly one canonical root right after the first label stage on both twins.
- **Choice of K:** measured rounds to convergence on one chain under seven slot orders (sorted, reversed, interleaved, bit-reversed, two random, lowest slot in the middle):

  | Chain length | Rounds |
  |---|---|
  | 200 | 8–10 |
  | 1024 | 10–12 |
  | 8192 (= cap) | 13–15 |

  That is about log2(n) + 2. Extrapolated to the largest cap, 65,536 cells, it gives about 18. K = 24 leaves 6 rounds of margin over that. Real bodies in the default world are up to about 60 cells early in the year (20 or fewer by its end) and take 3–5 rounds.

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
   - If chase ≠ 0 and there is no aim, read the scent slope. In each axis read `scentAt` at ±2048 units (one voxel) and take `g = slope1(e, w)`, then add `chase · g / 512`.
   - With `steerOn = 1` (`steer: true`, added 2026-11-29, optional and absent from the default config), the scent chase is shared instead. Before any cell's thrust, every cell that would take the line above (thrust on, not sealed, chase ≠ 0, no aim) adds its own `chase · g / 512` (each axis divided separately, as above) to its body's sums `C` and adds 1 to the body's count `n`. That cell then adds `idiv(C, n)` per axis in place of its own term. The sums stay under 2^27 (at most 1024 per term per axis, at most 2^16 cells).
   - If `|u|² > 1024²`, scale u to length 1024.
3. **Cost:** `mag = min(isqrt(|u|²), 1024)` and `owe = (moveCostQ16 · mag) >>> 10`.
   - When the cell thrusts vertically away from home (`uy > 0` and `home - y < -512`, or `uy < 0` and `home - y > 512`), `owe += (swimCostQ16 · min(|uy|, 1024)) >>> 10`.
   - `pay = (owe >>> 16) + [(hash(COST) & 0xffff) < (owe & 0xffff)]`.
   - If `pay > store`, the cell thrusts nothing (u = 0) and pays nothing. Otherwise `store -= pay` and `reservoir += pay`.
4. The body sums its cells' u into `T` and sets `push` when any cell's u is nonzero. `T` is then shifted right by `shiftFor(T)`, so each component is at most 16382; only its direction is read.

**scentAt(p):**
- Corners are voxel centres. `q = p - 1024`, `i0 = q >> 11`, and the weight is `(q & 2047) >> 1` (0..1023).
- x and z wrap. In y the two corner layers `i0` and `i0 + 1` are each held to `[0, cy - 1]`.
- The read is `trilerp10` with corners named c[z][y][x].

**slope1(e, w):**
- `s = e + w + 1` and `x = (e - w) · gain`.
- 1024 if `x >= s`, -1024 if `x <= -s`, else `idiv(x · 1024, s)`.

### 4.4 mechanicsSubstep (`substeps` times, each after buildHash)

From a snapshot of positions and velocities (all forces are summed before any cell moves):

1. **Springs.** Each mother bond once, from the daughter, at rest length D and stiffness kBond. Each brace once, from its lower-cid end, at its rest length and kBrace.
   - `spring(a, b)`: delta a→b (`wrapDelta` in x and z), capped at 4096 per axis as in section 1; `len = isqrt(nearSq)`.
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
   - `v = v · keep / 256 + F + h`, adding `lf + wall` to vy.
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
- Each cell asks `a = min(cap4 - store, biteOf)` (room is never negative) of its own voxel's water `w`. The asks are summed per voxel into A.
- If `A <= w`, each cell gets a.
- Otherwise each gets `floor(a · w / A)`. The `w - Σ floors` units left (fewer than the askers) go one each to the askers of lowest `(hash(EAT_WATER), cid)` in that voxel's bucket.
- Then `water -= got` and `store += got`.

**eatFloor:** the same against the floor tile under the cell, for cells with `y < D`, with the store as eatWater left it and channel EAT_FLOOR. A tile's askers are the cells of its bottom-layer bucket on that tile.

**upkeep:**
- `exposed` = 4 minus the lattice directions (gx ± 1 with the same gy, or gy ± 1 with the same gx, the differences taken in wrapping i32) held by a live cell of the same root found in the cell's 27 buckets. A one-cell body is 4.
- `cost = exposed · side + leakCellQ16`, where side is shellSideQ16 for a shell (with kinds) and leakSideQ16 otherwise.
- The cell pays `(cost >>> 16) + [(hash(UPKEEP) & 0xffff) < (cost & 0xffff)]`, at most its store, to the reservoir.

**flow:** from a snapshot of stores, along each mother link (daughter s, mother m, `sa != sb`):
- `want = floor(|sa - sb| · flowQ10 / 1024)`; the donor is the fuller cell.
- Pass 1: each donor counts `nOut`, the links on which it is the donor with `want > 0` (a commutative count: a mother may give to many daughters, and to her own mother).
- Pass 2: each such link moves `min(want, udiv(snap[donor], nOut[donor]))` from the donor to the other cell.
- So a donor gives at most its snapshot store in all and ends at or above 0 (it may also receive). With flow at most 1/8, the budget binds only for a donor giving along more than about 8 links.

**die:**
- A cell dies if `store < minStore`, or if wear is on and `hash(WEAR) < wearQ32` (u32).
- A surviving mother sets `mode = min(made + 1 of its dying daughters) - 1`.
- Survivors clear links to dying cells (mother to -1; brace to -1 with rest 0) and remember their root.
- Each dying cell's store is added to the water voxel it is in, so it sinks as snow. Then the slot is zeroed and leaves the cid order.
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
- The centre is (PATCH, PATCH_Y).
- The voxels within `patchRadius` of the centre (`ox² + oy² + oz² <= r²`) whose layer is inside the column share `patchFood` equally, rounded down; the centre keeps the rest. The reservoir pays it all.
- At construction, `startPatches` patches are dropped (FOUND, FOUND_Y), then the scent is relaxed once (`scentIters` passes).

**fieldsStep:**
1. **Sink:** for every voxel with `w = water[v] > 0`, `p = w · sinkQ10` (under 2^31), `down[v] = (p >>> 10) + [(p & 1023) != 0 and (hash(SINK, v) & 1023) < (p & 1023)]` (no draw when the fraction is 0, or for an empty voxel). Then `water[v] += down[v above] - down[v]` (the top layer receives nothing).
   - `down[v] <= w`: with sinkQ10 = 1024 the fraction is always 0; below it, `floor(w · s / 1024) < w`, so one more is at most w.
   - So a voxel holding fewer than `1024 / sinkQ10` units still sinks (one unit at a time, at the same mean rate); a single unit high in the water reaches the floor (tested).
2. **Settle and recycle,** per floor tile:
   - `back = floor(f · rq / 65536)` exactly, plus 1 when `(hash(RECYCLE, tile) & 0xffff) <` the low 16 bits of the exact product. It is never more than f.
   - With dn = down of the bottom voxel over the tile, k0 = hash(SETTLE, voxel) & 3 and idx = `((tz & 1) << 1) | (tx & 1)`: `floor = f - back + (dn >>> 2) + [((idx - k0) & 3) < (dn & 3)]`.
   - `reservoir += Σ back`.
   - Neither stalls: every unit of dn lands on a tile (a quarter each and the remainder one each), and recycling rounds by a draw, so one unit on a tile goes back with chance rq / 65536 a step.
3. **Scent:**
   - **Source:** `src[v] = min(water[v] + (bottom layer ? the four floor tiles under it : 0), 1023) · 4`.
   - **Passes:** `scentIters` passes, each reading the pass before. 6-neighbour, x and z wrap; in y a missing neighbour is the voxel itself (closed).
     - `m = floor((6·own + Σ six) / 12)`, a u32 division by the constant 12 (the sum is under 2^24; the CPU forms the same floor with `div12`, section 8.11);
     - `v = m - (m >> scentDecayShift) + src`, held to R3_SCENT_MAX.
   - The reach is about `sqrt(2^shift / 12)` voxels, about 6.5 voxels (13 tiles) at shift 9.

### 4.7 HUNT (optional keys)

The keys are `kinds`, `drain`, `seal`, `sight`, `shellBite` and `shellLeak`. All are absent from the default config. With them absent (or `kinds: false`), no channel of theirs is drawn and the digest is the core one (tested).

- `drain` turns on the seal (default 100 steps). **Every HUNT key needs `kinds: true`**: `drain`, `seal`, `sight`, `shellBite` or `shellLeak` with `kinds` absent or false is refused by `roam3dParams` (so `kinds: false` is always the core path). `seal` also needs drain, and `sight` needs drain.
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

## 5. Founding

Founding is **host-side only**: the GPU twin does not port it; both twins load the state it makes (and the GPU golden starts from the CPU's founded state). Its arithmetic is still overflow-free 32-bit integers, except where noted.

`found(founders, slots?)`:
- Founders are sorted by `(x, z, y, genes, plan, family, store)` before serials are given, so the hand-over order does not matter.
- A founder within 717 of a placed cell is refused.
- Each founder pays its store (default `2 birthStore - 1`) from the reservoir and gets yaw and orient from hash(HEAD, cid), pitch 0, `since = step`, root = own slot, mother -1 and braces -1.
- `slots[i]` puts input founder i in that slot; otherwise it takes the lowest free slot.

`foundRoam3d(cfg, { founders?, place? })`:
- 160 founders per 128² of floor (at least one per planted type), at hashed positions (FOUND+3, FOUND+4 on the try number) at least `gap = floor(0.5 · span / sqrt(n))` apart on the torus. `gap` is formed once in doubles (IEEE square root is correctly rounded, so every host gets the same integer; it is under 2^15 for n >= 6).
- **Spacing test** `r3Spaced(dx, dz, gap)`: true when `|dx| >= gap` or `|dz| >= gap` (decided before anything is squared), else `dx² + dz² >= gap²`, where both magnitudes are under 2^15 so the squares sum under 2^31. A try is refused when it is not spaced from every founder placed before it.
- The planted plans of `R3_PLAN_ORDER` take turns (line, plate, cross, block, bush; family = place in that list + 1), with chaser genes (384, 64, -256). The one-cell plan `speck` is not among the default founders: with it, its family took 76–79% of the live cells within the year and bodies of 3 or more fell to about a tenth (seeds 1 and 2). That is consistent with speck cells almost never resting and having a slightly higher birth rate per cell than the bodied families (measured; see `plans.ts`), compounding near carrying capacity.
- Lift is drawn per founder (FOUND+5, `umod(hash, 1025) - 512`). With `place: 'neutral'` (the default) the founder is placed at its own neutral height, `clamp(((lift + 512) · spanY) >> 10, 512, spanY - 512)`; with `place: 'floor'` at `y = 512`, whatever its lift (no draw is added or dropped).

## 6. Conservation

At every step, `floorFood + waterFood + Σ store (live) + reservoir == matter`, and every store is at least 0 (section 1). `residual()` returns exactly 0, which is tested at every step on seed 1 (with every dead slot zero) and every 10 steps on seeds 2 and 3, and at every gate evaluation. Every transfer is a whole number moved from one ledger to another:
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
6. **Stretched bonds are capped at 4 L per axis** (2D's rule), not handled by the plan's `stretchLen`. Unit vectors of any length use the kernel's `shiftFor` (section 1). The 16-tile test goes through the cap.
7. **One scent field at 2^20.** 2D's 8-times-finer field over 2^23 is dropped. The source is `min(food, 1023) · 4` on 2-tile voxels at shift 9, with reach about 13 tiles. The slope is read one voxel (2 tiles) each side.
8. **The scheduled patch, its layer and its radius are in coarse voxels.** The radius is at most 4.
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
| snowLo | `(round(snowFrom·1024) · cy) >> 10`, at most cy - 1 | 8 |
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
| kinds, drain, seal, sight, shellBiteQ16, planFields | HUNT keys | 0, 0, 0, 0, 65536, 3 |
| thrustOn | 0 with `thrust: false`, else 1 | 1 |
| steerOn | 1 with `steer: true`, else 0 | 0 |

Constants: D = L = 1024; R3_SENSE = 717; touch reach 1280; R3_SHALLOW2 = 768²; radius 512; swim dead band 512; scent food cap 1023, scale 4; R3_SCENT_MAX = 2^20 - 1.

## 10. Verification

- `pnpm vitest run packages/softroam3d-ref` covers:
  - conservation and dead slots at every step (seed 1), every 10 steps (seeds 2, 3);
  - determinism;
  - snapshot and restore: a restored world steps the same; a snapshot of another geometry, other params, bad lengths or bad scalars is refused before anything is written, and the world then steps as a twin that never saw it;
  - the u32 step: 2^32 restores and steps as 0; the step from 0xffffffff through 0 and 1, pinned; the seal across the wrap;
  - flow budgeting: a mother of 800 with nine daughters of 16 at flow 1/8, through flow and death, pinned;
  - a single unit of snow high in the water reaches the floor, then the reservoir;
  - the HUNT keys refused without kinds;
  - an exact touch transfer (4 from prey to mouth), and a full step with it, pinned;
  - the founder spacing test against exact arithmetic, including the case that overflows a plain u32 square sum;
  - slot and hand-over order;
  - the half-torus wrap;
  - a stretched bond of more than 16 tiles;
  - a 64-cell one-bucket pile;
  - chains of 200, 1024 and 8192 cells;
  - HUNT, including a directed sight case where an aim forms, the body turns in yaw and pitch, and the mouth feeds;
  - 2,000 steps of the default aquarium;
  - the gate's fixed cadence and its failure on extinction; the control keys' default path;
  - `isqrtFast` against `isqrt32` and `div12` against `floor(s / 12)`;
  - short vectors (rule version 2): `unitQ14` against exact arithmetic on every delta within 12 units per axis and on axes and diagonals from 1 unit to 2^31 - 1 (length within its bound, direction within 2^-11), exhaustively that the short tier is never more than 1/128 too long; a daughter of a mother (1, 0, 1) away lands one diameter out (1,029.5; 1,448 before), and the turned daughter of a nearly vertical pair one diameter out level; a spring between cells (1, 1, 0) apart pushes with (-727, -727, 0) at stiffness 256 (before: (-1023, -1023, 0));
  - pinned digests (`test/pins.test.ts`, which the GPU golden should assert too; the HUNT pin asserts that touch has moved matter).
- `deno run -A --no-lock tools/softroam3d.ts gate --seed N --steps 12000` runs ONE RUN of the ecological gate (its header has the per-run predicate and the controls `--founders floor`, `--buoyancy off`, `--thrust off`). It evaluates at step 0 and every 100 steps, prints a final JSON line with `run: { pass, reasons }`, `fullYear` and a `note`, and exits 1 on a failed run. A single run never judges the Phase A bar, whatever its length.
- `deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58 [--steps 12000] [--allow-seen]` judges the Phase A bar: at least four distinct seeds, each a full year actually run (at least 12,000 steps), the default config. It refuses fewer seeds, a repeated seed or a shorter year before running (exit 2), and refuses seeds 1 and 2, which were used to tune the defaults, unless `--allow-seen` is given (then the JSON says `heldOut: false` and the human line says the run is not a held-out test). Its JSON carries two verdicts. `phaseA`, the pre-stated bar fixed on 2026-11-28 before any unseen seed was run, is every run passing the per-run predicate (final share and second-half mean at least 0.30): one reading of the plan's "at least 30% of live cells must persist off the floor across a full seasonal year". `phaseAStrict` adds that the off-floor share is at least 0.30 at every evaluation from step 1,000 on, on every seed (the first 1,000 steps are the founding transient). The exit code follows `phaseA`; both are printed plainly in the human-readable line just before the JSON line, which stays the last line. `minShareBySeed` (from step 0) is reported, not judged. The shared runner (`runPhaseA`, `runGate`) refuses steps, cadences and seeds that are not whole numbers in range before running anything (RangeError), and both verdicts judge the steps a run really executed (`stepsRun`). The runs are sequential on the CPU twin, about two and a half minutes a seed on an M1 Max (about ten for four). Census lines of both commands carry the shares of live cells in bodies of 2+ and 3+ and the count of release-only cells: cells from whose CURRENT plan no keep act is reached walking forward from mode 0 or the current mode (defined in the tool's header; a cell counted this way can still keep a daughter after a step back). That is not a statement about a lineage's future: a released daughter's plan copy can differ in one place and bring a keep act back. `gate` refuses an unknown config key or a value the kernel refuses before founding (exit 2). Keep `--no-lock`: without it a top-level `deno run` rewrites deno.lock.
- `deno run -A --no-lock tests/deno/softroam3d_golden.ts` compares the GPU twin with the CPU after every step (section 4.2 for its label checks). Its cases include a world where 512 kept daughters ask about 1,900 brace partners in one step at cap 1024 and more than cap of the requests are granted, so a granted request sits past index cap - 1 whatever order the atomic hands indices out in; with the request passes dispatched for only `cap` threads that case fails at step 1. Another case fills every slot with cells ready to divide, so there are winners and no free slot and the GPU skips `divRank`; its watch shows the world stays full with no division, and that the same state with one cell taken out divides at once. The short-vector case (rule version 2) divides a daughter from a mother (1, 0, 1) away and turns a daughter off a nearly vertical frame (both through the short tier), and repels two unlinked cells (1, 0, 1) apart through the spring's short branch, at kRep 128 so the push, (-363, 0, -363) (rule version 1: (-511, 0, -511)), stays under vMax (at the default 256 both versions' pushes clamp to the same velocity, and a twin with the old branch matched); its watch checks the deltas going into step 1, that the repulsion push stays under vMax on both formulas and differs between them, the deltas divide saw, and that both daughters land one diameter out. The division-rivals case's watch checks the contest is real: each parent alone gives birth, the lone daughters land within 717 of each other, the pair gives exactly one birth, neither lone spot is within 717 of a cell of the paired world (so neither is blocked before the contest), and the one daughter sits on one of the lone spots; a CPU self-check shows the watch refuses a pairing whose spot is blocked by the other parent. The helper self-test runs `unitQ14` on the device against the CPU, on shifted draws that reach both tiers. A name filter that matches no case exits 2, and a run that compares no step never prints PASS.
- `pnpm vitest run packages/softroam3d-gpu` includes `Roam3dGpu` on a recording fake device: `step(n, perSubmit)` takes a whole `n >= 0` and a whole `perSubmit >= 1` (RangeError otherwise, nothing submitted), runs exactly `n` steps with one render pack a submit, and `step(0)` does nothing; `upload` packs the render buffer on the device; every pass is dispatched with `passShape`'s workgroups, the one function the shader bound and the dispatch both come from; and `upload` refuses a state `checkRoam3dState` refuses before writing anything. `Roam3dGpu.create` runs compilation and buffer creation inside one validation error scope that is popped on every path out (every compilation job is waited for with `allSettled`), and destroys what it made on any failure: the fake device checks the scope depth returns to zero and every buffer made is destroyed, for a rejected pipeline, a shader that does not compile, a failure after the buffers exist and a caught validation error.

## 11. Known scaling limits before Phase C

Phase A runs at 128 × 128 × 32 with cap 8192. These are the limits known before the twin is taken to 128³ (Phase C). They are written down, not fixed.

- **Three passes are quadratic in their counts, each in one dispatch.**
  - `hashRank` ranks a cell within its bucket by comparing it with every cell of the bucket: O(n²) in a bucket's count. An 8,192-cell single bucket is 67 million comparisons; at cap 65,536 it is 4.29 billion.
  - `divRank` ranks each division winner against every winner: O(W²). It is skipped when there is no free slot (nothing can be born; the stale ranks are never read). With no winner it already did nothing.
  - `braceGrant` ranks each brace request against every request: O(R²), with R up to 4 cap.
  - The remedies planned for Phase C: a stable radix sort (by bucket, then cid) for the hash and for the winners, and brace requests grouped by partner before they are ranked.
- **Buffer totals at 128³** (every compute buffer, including the render cells buffer the pack pass writes, before the renderer's own resources), from `scratchLayout`: 20.5 MiB at cap 16,384, 30.7 MiB at cap 32,768, 51.1 MiB at cap 65,536. The scratch buffer is most of it (14.1, 20.9 and 34.5 MiB), then the cells (2.9, 5.8, 11.5 MiB). For comparison, the Phase A aquarium at cap 8192 is 7.8 MiB.
- **Only one GPU has run the twin:** an Apple M1 Max, through Metal (Deno's native WebGPU). Every golden, digest and timing in this document comes from it.

## 12. Known quirks kept on purpose

These are rules of the twin as built, written down because a review (PR #191, 2026-11-28) found them. A second item, the too-long birth frame of a very short mother-to-daughter delta, was fixed by a deliberate rule change (rule version 2, section 1, short vectors), which re-pinned every digest. The four-seed year of gate results (seeds 11, 23, 37, 58) and the controls were first recorded at rule version 1 and run again at rule version 2 (commit 25033436); NOTE-3D.md and NOTE-6.md report the version 2 numbers, with the version 1 figures beside them for comparison. The quirk below is kept: changing it is a rule change, and would need new pins and a rerun of those results, not a fix.

- **A per-body contact-normal sum wraps at 2^31.** In each mechanics substep a body adds `idiv(n, 16)` for every pressing contact to its sums N and S (section 4.4, step 2), as i32 on both twins: wrapping adds on the CPU, wrapping atomic adds on the GPU. A summand is at most 1024 in magnitude, so a component can wrap only when one body has at least 2^21 pressing contacts in one substep, all pressing the same way (exactly 2^21 contacts of +1024 already make -2^31). Then the sum's sign flips, `unitOf` takes a normal pointing the other way, and the thrust or velocity that presses into the contact is not removed. The contacts of one body in one substep are at most size × (live - size) <= cap² / 4, under 2^21 for cap <= 2896, so no world at cap 1024 (the small-world pins and goldens) can reach it. At the Phase A cap of 8192 the bound is 2^24, so the wrap is not ruled out there: reaching it needs about 1,450 cells of one body inside one diameter of 1,450 cells of others, which no recorded run has shown, but nothing in the step forbids it. Whether a founded world can get there is not established. No check refuses such a state: the only simple bounds (on cap, or on size × (live - size), which can reach 2^24 at cap 8192) cannot be shown never to refuse a state the step produces, and `upload` runs that check on live worlds. Both twins wrap the same way, since a wrapping i32 sum does not depend on order, so they should stay equal bit for bit even past the wrap (an argument from the arithmetic; no golden case reaches the wrap). A fix (a wider sum, or a sum that saturates without depending on order) would change results only past the wrap, but it cannot be shown to leave every state the step can produce unchanged.
