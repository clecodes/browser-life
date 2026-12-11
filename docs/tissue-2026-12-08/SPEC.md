# Tissue world: build spec (2026-12-08)

Status: spec only, nothing built. Branch `claude/tissue-world`, worktree `/Users/nicholas/develop/browser-life-tissue`. Dev-only, no public link, no edits to `packages/*`, golden pins, `RULE_VERSION`, package.json or lockfiles. CPU kernel only.

The owner's wish: structures that coalesce into more complex structures that coalesce again. Three rungs: cells (core phases wrapped by a shell), clusters (mortar locks droplets into rings, arches, lumens), vessels (a pressure-driven current carves and is carved by the mortar).

Everything below that is a number is either a **fixed rule** (changing it is an amendment) or a **starting dial** (may be moved only by the calibration protocol in section 7). Gate thresholds (section 4) are fixed now.

## 0. Why the physics is a Kawasaki lattice, not Cahn-Hilliard

The organelle track (`oligomer/droplets-kernel.ts`) could not get a pure core and a full wrap at once: the Cahn-Hilliard interface width on a lattice trades one for the other (its RUNG0 gates G0b, G0c failed). Fern's pinned polymer gives a pinning idea but no wetting. So wetting here comes from a conservative **Kawasaki unit-swap model** with pair energies. Interfaces are one site wide, and the wetting regime is set by integer inequalities between pair energies (Young's law), which a unit test can assert directly (section 1.8). Darcy flow follows the baffle track's integer scheme (red-black SOR, upwind cumulative-floor shares), which is already exactly conserving.

## 1. State, units, order of operations

### 1.1 Grid and constants

`WIDTH = HEIGHT = 128`, `N = 16384`, site index `i = y*WIDTH + x`. `CAP = 8` phase units per site. x is **not** periodic for phases (walls at x=0 and x=127). y is periodic for everything. Dissolved species (A, F) wrap in x (a recirculating loop, as baffle does), so matter is closed.

### 1.2 Channels

| Channel | Type | Range | Meaning | Matter? |
|---|---|---|---|---|
| `W` | Uint8Array | 0..8 | solvent filler units | **no** (filler) |
| `C1`, `C2` | Uint8Array | 0..8 | two core phases, cross-feeding | yes |
| `H` | Uint8Array | 0..8 | shell phase (low tension) | yes |
| `M` | Uint8Array | 0..8 | mortar phase (pinned) | yes |
| `A` | Uint32Array | 0..2^23 | dissolved monomer / waste | yes |
| `F` | Uint32Array | 0..2^23 | dissolved food | yes |
| `p` | Int32Array | 0..32512 | Darcy pressure | **no** (auxiliary) |
| `fluxX`, `fluxY` | Int32Array | ±8.3e6 raw, advection clamps | face fluxes, derived | no |
| `cid` | Uint16Array | 0..65535 | component label of kernel mask `H+C1+C2 >= 4`, refreshed every `LABEL_EVERY = 25` steps (0 = not in mask); auxiliary, hashed | no |
| `age` | Uint8Array | 0..255 | consecutive steps a gap site has been *locking* (2.5); auxiliary, hashed | no |

Invariants, asserted by the tool every step:

- Per site: `W + C1 + C2 + H + M == CAP` (the five phase channels fill the site exactly).
- Global matter: `T = ΣC1 + ΣC2 + ΣH + ΣM + ΣA + ΣF` equals the initial `T0` exactly. **Residual `T - T0` must be 0 after every step.** `W` and `p` are excluded by definition.
- Validation: `T0 < 2^23` (so per-site stock < 2^23, and `stock*256 + 255 < 2^31`).

### 1.3 Config

```ts
interface TissueConfig {
  seed: number;
  flags: { mortar: boolean; flow: boolean; erosion: boolean };
  // starting dials (defaults in section 2.9)
  [dial]: number
}
```

`defaultConfig(seed)` returns rung-3 flags all true. Rung presets are exported: `RUNG1 = {mortar:false, flow:false, erosion:false}`, `RUNG2 = {mortar:true, flow:false, erosion:false}`, `RUNG3 = {mortar:true, flow:true, erosion:true}`, and ablations `NO_MORTAR = {mortar:false, flow:true, erosion:true}`, `NO_FLOW = {mortar:true, flow:false, erosion:true}`, `NO_EROSION = {mortar:true, flow:true, erosion:false}`.

### 1.4 PRNG

Counter-based, no state: `mix` is the baffle lowbias32 (`Math.imul` based, return `>>> 0`).

```ts
clock(step) = mix(seed ^ Math.imul(step, 0x6c8e9cf5))
rnd(clock, id, salt) = mix(clock ^ Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b))
```

`id` is a site index (or edge id `2*i + dir`). Salts: 1 Kawasaki pick, 2 Kawasaki accept, 3 M mobility, 4 light, 5 C1 synth, 6 C2 synth, 7 H synth, 8 C1 decay, 9 C2 decay, 10 H decay, 11 precipitate, 12 erode, 13 transport A, 14 transport F, 15 recycling (reserved), 16 init, 17 second precipitation unit.

### 1.5 Safe stochastic rounding

One helper, used everywhere a rate times a stock appears:

```ts
// floor(x * p16 / 65536 + r16 / 65536), exact for x < 2^30, p16, r16 in 0..65535
function stoch(x: number, p16: number, r16: number): number {
  return (x >>> 16) * p16 + ((((x & 0xffff) * p16) + r16) >>> 16);
}
```

The hi term is exact (`x>>>16 < 2^14`, times `p16 < 2^16`, below 2^30). The lo term is at most `65535*65535 + 65535 < 2^32`, so `>>> 16` is safe. The remainder stays with the source because the caller subtracts `q` from the source and adds `q` to the destination, with `q <= x` guaranteed by clamping (`Math.min(q, x)`).

### 1.6 Per-step order

`step()` runs these in fixed order. Sites are visited in raster order wherever order matters; the model is deterministic, not order-free (a GPU port would need different edge colouring; explicit non-goal).

1. **Phase Kawasaki** (section 2.1), four edge classes in order: x-even, x-odd, y-even, y-odd.
2. **Light** A -> F (2.2).
3. **Synthesis** F -> C1, C2, H (2.3).
4. **Decay** C1, C2, H -> A (2.4).
5. **Mortar** (only if `mortar`): relabel `cid` if `step % LABEL_EVERY == 0`, update `age`, then precipitation A -> M (2.5), then erosion M -> A (2.6, only if `erosion`).
6. **Dissolved transport** of A and F (2.7), double buffered, then swap.
7. **Flow refresh** every `flowEvery` steps (and once at construction): rasterize conductance, relax pressure, recompute fluxes (2.8).
8. `step++`.

Conservation arguments by stage:

- Kawasaki: each accepted attempt moves one unit `s` from i to j and one unit `t` from j to i. Per-site unit total stays `CAP`, and every species count changes by +1/-1 in a closed pair. Nothing else is touched. Exact.
- Light: `q = min(A, stoch(A, p16, r))`; `A -= q; F += q`. Exact.
- Synthesis: needs `F >= 1` and `W >= 1`: `F -= 1; X += 1; W -= 1`. Matter: `-1 (F) + 1 (X)`; W is not matter. Exact.
- Decay: `q = min(n, stoch(n, p16, r))`: `X -= q; A += q; W += q`. Exact.
- Precipitation: needs `A >= 1`, `W >= 1`: `A -= 1; M += 1; W -= 1`. Exact. Erosion: `M -= q; A += q; W += q`. Exact.
- Transport: each source site distributes `stock` as `grants + remainder`, where grants are differences of a cumulative floor, so they sum to at most `stock` and the rest stays. Written into a second buffer; sum of buffer equals sum of stock. Exact.
- Pressure and fluxes are never matter.

Arithmetic bounds (all stay inside i32/u32 or use `stoch`):

- Kawasaki: `|ΔE|` bound in 2.1.
- `stoch` as in 1.5.
- Transport: `stock*cum + roll` with `cum <= 256`, `stock < 2^23`: below 2^31 (as baffle).
- Pressure relax: `Σ g*p <= 4*256*32512 = 3.3e7`; over-relaxation step `(avg-p)*3 <= 1e5`; flux `g*Δp <= 256*32512 = 8.3e6`.

### 1.7 Initial condition

At construction with seed `s`, deterministic:

1. All sites `W = 8`, `A = A0` (default 6), `F = 0`.
2. `GRID = 6`: a 6x6 jittered grid of seed droplets. Cell centre `(cx, cy) = ((gx*21) + 11, (gy*21) + 11)` for `gx, gy in 0..5`, jitter `±5` each axis from `rnd(clock(0), gx*6+gy, 16)` (bits 0..7 for x, 8..15 for y, `% 11 - 5`). Centres therefore lie in `[6, 121]`, so radius-4 disks fit inside the walls (121+4 = 125 <= 127). Worst-case jitter leaves a gap of 11 - 8 = 3 sites between neighbouring disks, i.e. some seed pairs start inside the lock reach of 2.5.
3. Each seed droplet: disk radius 4 (squared distance `dx*dx+dy*dy <= 16` on site centres). Sites with `d2 <= 2` hold the two cores: left half (`dx < 0` or `dx == 0 && dy <= 0`) `C1 = 8`, right half `C2 = 8`. Remaining disk sites `H = 8`. Others untouched (W=8).
4. `T0` is computed after seeding. Typical `T0` is about 36*(50*8) + 16384*6 = about 113k, well below 2^23.

### 1.8 Static checks the constructor/validate must enforce

`validateConfig` throws if any of these fails (they are the Young's-law conditions, so a wrong dial cannot silently change the physics). Also checks `T0 < 2^23`:

- Cores wrapped by shell: `chi.CW > chi.CH + chi.HW` (for both cores).
- Mortar partially wets shell: `0 < chi.HW - chi.MH` and `chi.HW - chi.MH < chi.MW` (contact angle `cosθ = (χ_HW - χ_MH)/χ_MW` strictly in (0,1)).
- Cores touch each other rather than being separated by an H layer: **strict** `chi.C1C2 < chi.C1H + chi.C2H`. (At equality the sandwich is free, cores drift apart, and cross-feeding in 2.3 starves both; the first draft had exactly equality.)
- All χ in 0..15, symmetric, zero diagonal. `CAP = 8`. `decay16` in 1..65535 (per-unit-`ΔE` acceptance ratio, 2.1).

## 2. The rules

### 2.1 Phase Kawasaki exchange (coalescence engine)

Species indices: 0 `W`, 1 `C1`, 2 `C2`, 3 `H`, 4 `M`. `n_i` is the 5-vector at site i. Pair interaction table `chi` (5x5, symmetric, zero diagonal).

Edge energy: `E_ij = n_iᵀ χ n_j`. A flat interface between pure a and pure b costs `χ_ab * 64`.

Each step, for edge class `k` in (x-even, x-odd, y-even, y-odd): the class holds edges `(i, j)` with `j = i+1` (x classes, `x` parity matches, `x+1 <= 127`) or `j = i + WIDTH mod N` (y classes, `y` parity matches; 128 is even so wrap is consistent). Edges in a class are vertex-disjoint. Visit in ascending `i`. For each edge, `r = rnd(clock, 2*i + dir, 1)`:

1. Pick species `s = ((r & 0xffff) * 5) >>> 16`, `t = ((r >>> 16) * 5) >>> 16`. If `s == t`, skip. Need `n_i[s] >= 1 && n_j[t] >= 1`, else skip.
2. `δ = e_t - e_s` (applied to i; j gets `-δ`). Energy change:

```
ΔE = δᵀχ ( S_i - S_j + n_j - n_i - δ )
```

where `S_i = Σ_{k∈N(i)\{j}} n_k` and `S_j = Σ_{k∈N(j)\{i}} n_k`, neighbours taken from the **current** array (x walls: missing neighbours contribute 0; y periodic). `δᵀχ v = χ[t]·v - χ[s]·v`. Derivation: edges (i,k) change by `δᵀχ n_k`, edges (j,k) by `-δᵀχ n_k`, edge (i,j) by `(n_i+δ)ᵀχ(n_j-δ) - n_iᵀχ n_j`.
   Bound: components of `v` have magnitude at most `32 + 8 + 8 + 1 = 49`; `|ΔE| <= 2 * 5 * 15 * 49 = 7350`.
3. If either `s` or `t` is 4 (M): second roll `r2 = rnd(clock, 2*i+dir, 3) & 0xffff`; skip the attempt unless `r2 < mobM16` (M is pinned: near-zero mobility).
4. Accept if `ΔE <= 0`. Otherwise accept if `(rnd(clock, 2*i+dir, 2) & 0xffff) < accept[ΔE]`. `accept` has 8192 entries (`ΔE <= 7350 < 8192`), built once at construction: `accept[0] = 65535; accept[k] = (accept[k-1] * decay16) >>> 16`. (Product below 2^32.) So temperature is the integer `decay16`, a ratio **per unit of ΔE**; no float exp anywhere. (First draft indexed by `ΔE >> eShift`, which made every uphill move with `ΔE < 2^eShift` free: with eShift 3 the one-unit wetting difference `chi_HW - chi_MH = 1` and most single-unit surface moves were thermally invisible. `eShift` is deleted.)
5. On accept: `n_i[s]--, n_i[t]++, n_j[t]--, n_j[s]++` (arrays updated immediately).

The `accept` table and all of the above use only integer arithmetic.

What this gives: `H` has the lowest tensions to everything, so a mixed droplet relaxes to core-inside-shell. `M` with partial wetting prefers H contact to bare water but does not spread over H.

### 2.2 Light (A -> F)

Per site: `p16 = kLight16 * W` (`W` is 0..8; sunlight reaches only through solvent, so droplets and mortar shade). `q = min(A, stoch(A, p16, rnd(...,4) & 0xffff))`. `kLight16 <= 8191` so `p16 <= 65528`.

### 2.3 Synthesis (F -> core / shell)

Per site, in order C1, C2, H; each at most once per step; each requires `F >= 1 && W >= 1` at the moment it runs.

- `c1n`, `c2n`, `cn` are 3x3 box sums (x clipped at walls, y periodic) of `C1`, `C2`, `C1+C2`.
- C1: `p16 = min(65535, kSyn16 * C1_i * min(4, c2n))`, Bernoulli with `rnd(.,5) & 0xffff < p16`. Cross-feeding: C1 grows only next to C2 (and C2 only next to C1), so a lone core dies and a pair thrives.
- C2: same with roles swapped, salt 6.
- H: `p16 = min(65535, kSynH16 * H_i * min(4, cn))`, salt 7. The shell grows only where it touches a core, so the shell tracks core growth.

Bound: `kSyn16 <= 2047`, `C1_i <= 8`, factor `<= 4`: `<= 65504`. On success: `F--, X++, W--`.

Division is **not** a rule. It is the Zwicker pinch of a droplet that grows on diffusing food and shrinks by decay: larger droplets starve at their centre and elongate. Evidence from the organelle track is weaker than first written: its RUNG0 `CORE_ONLY_REF` divided on 4/4 seeds, but the composite `ORGANELLE` arm went extinct on 4/4 and tuned variants shed Janus (half-wrapped) daughters (`RUNG0-RESULTS.md`), so wrapped division is **unproven**, not shown.

**Space budget (the engine risk).** Synthesis needs `W >= 1` at the site, and a fully wrapped droplet has `W = 0` inside: net growth is possible only where the shell is porous (H-dominant sites, `H >= 4`, still holding vacancies) or at the surface. Whether a droplet can hold `wrap >= 0.8` and also grow is exactly the trade-off the organelle track lost; rung 0 test 8 checks it directly before anything else is built on it. Pre-declared fallback (an amendment, not a free tune): synthesis at a `W = 0` site may proceed by *extrusion*, moving one non-X unit of that site into a 4-neighbour with `W >= 1` (per-site `CAP` and matter both preserved).

### 2.4 Decay (C1, C2, H -> A)

Per species `X` in (C1, C2, H) with salts 8, 9, 10: `q = min(X_i, stoch(X_i, kDecay16, r16))`, `X -= q; A += q; W += q`. `M` has no passive decay.

### 2.5 Mortar precipitation (A -> M), flag `mortar`

The pinned mortar precipitates only in **locking gaps**: a gap between two *different* droplets, a few sites wide, that has stayed a gap for a while. (First draft: "H-dominant neighbours on opposite sides". Under it a one-site thermal dent in a single droplet, and the notch of a dividing droplet, both counted; M is irreversible without erosion, so dents ratchet into a coat. And it fired only when the gap was already one site wide, which is when Kawasaki bridges it fastest.)

- `cid` labels the 4-connected components of the kernel mask `H + C1 + C2 >= 4` (y periodic, x not), recomputed every `LABEL_EVERY = 25` steps, `0` outside the mask. Stale by at most 25 steps; it is hashed.
- A site `g` is **locking** if all of: `H_g <= 3`, `W_g >= 1`, and along x or along y there are `dl, dr` in `{1, 2}` such that the site `g - dl*e` and the site `g + dr*e` have `H >= 4`, every site strictly between them (other than `g`) has `H <= 3`, and `cid(g - dl*e) != cid(g + dr*e)`, both non-zero. So the flanks are different droplets and the gap is at most 3 sites wide. Missing neighbours (x walls) are not flanks.
- `age_g = min(255, age_g + 1)` if locking, else `0`. Precipitation requires `age_g >= LOCK_AGE = 8`.
- Sheltered: `drag_g < shelterMax` (drag in 2.8; with flow off it is the constant 512).
- Local cap: `M3 = Σ M over the 3x3 box` (<= 72), `capF = max(0, mCap - M3)`.
- `p16 = min(65535, (kPrecip16 * min(A_g, 8) * capF) / mCap | 0)`, `kPrecip16 <= 2047`: product `<= 2047*8*40 = 655k`. **Up to two** independent Bernoullis per step (salts 11 and 17); each success needs `A >= 1` and `W >= 1` at that moment and moves one unit (`A -= 1; M += 1; W -= 1`).
- Accretion (`accrete`) is **deleted** from v1 (it was a pre-declared off-knob used by no gate).

Why this addresses the traps: a lone convex droplet and a dent in it have the same `cid` on both flanks, so no M; a dividing droplet's notch gets M only after the daughters have separated. A gap that is 2 or 3 sites wide starts depositing hundreds of steps before Kawasaki can bridge it (bridging a 3-site gap needs an H protrusion across two W sites, uphill in energy), so the lead time is set by how fast neighbouring droplets approach, not by the race against a 1-site bridge. What is **not** guaranteed: 4+ units of M in the neck (enough to drop `H + C1 + C2` below 5 and break the `D` component) before bridging. That is the SMEAR calibration question, measured by the gate, not argued away.

### 2.6 Mortar erosion (M -> A), flags `mortar && erosion`

Per site with `M_i >= 1` and `1 <= x <= WIDTH-2`:

- `dragEx = max(0, drag_i - eroThr)` (<= 65024).
- `p16 = min(65535, (dragEx * kEro) >> 4)`; `kEro <= 255` (product < 2^24).
- `q = min(M_i, stoch(M_i, p16, rnd(.,12) & 0xffff))`; `M -= q; A += q; W += q`.

Drag is the local pressure gradient. A nearly sealed neck holds nearly the whole pressure drop across a site or two, so its gradient is huge and it erodes; a sheltered pocket has gradient near zero and it thickens. This negative feedback is the DAM guard, **but only once the pressure field has converged**: with a few sweeps per refresh a freshly sealed neck is invisible to `drag` for a long time (pressure must re-equilibrate across the whole tile). Hence `sweeps = 16` (2.8) and rung 0 test 7 measures how long erosion lags. Erosion cannot open a plug thicker than `2*HEAD/eroThr ~ 63` columns (its per-site drag falls below `eroThr`); M only forms in gaps so a plug that thick needs droplets packed the whole way across, which the entombed and `ΣM` criteria would already flag.

### 2.7 Dissolved transport (A and F)

Exactly the baffle scheme. Per site with `A + F > 0`, with its own roll per species (`rnd(clock, i, 13)` and `rnd(clock, i, 14)`, roll `= (r >>> 9) & 255`):

```ts
function shares(stock, rates, roll, out, i, east, south, west, north) {
  const a = rates & 255, b = a + ((rates>>>8)&255), c = b + ((rates>>>16)&255), d = c + (rates>>>24);
  const ga=(stock*a+roll)>>>8, gb=(stock*b+roll)>>>8, gc=(stock*c+roll)>>>8, gd=(stock*d+roll)>>>8;
  if (ga) out[east] += ga;  if (gb>ga) out[south] += gb-ga;
  if (gc>gb) out[west] += gc-gb;  if (gd>gc) out[north] += gd-gc;
  out[i] += stock - gd;
}
```

`d <= 256` is guaranteed by the rate caps below, so `gd <= stock`. Targets: east/west wrap in x (`x=127 -> x=0`, `x=0 -> x=127`), south/north wrap in y.

Per-face rate from the donor side. `open(face) = CAP - max(M_a, M_b)`, `base(face) = (diffBase * open) >> 3` (mortar blocks diffusion: this is what makes TOMB lethal), and `adv(flux, face) = (min(64 - diffBase, max(0, flux >> 3)) * open) >> 3`. **The advective part is also blocked by M, in every arm** (first draft blocked only `base`; in `NO_FLOW` the frozen uniform current then carried food straight through mortar walls, so TOMB was not lethal there and the ablation differed by more than the flow coupling). East share of site `i`: `base(i,e) + adv(fluxX[i], e)`. West share: `base(i,w) + adv(-fluxX[i-1], w)`. South: `base + adv(fluxY[i], s)`. North: `base + adv(-fluxY[i-WIDTH], n)`. Each face rate is at most 64, so the four sum to at most 256. `diffBase` in 1..32.

The east face at `x = 127` (to `x = 0`): `fluxX[row+127] = max(0, fluxX[row+126])` (the loop discharges). Use `open = CAP` (no M test, the seam is not physical) there and for the west face of `x = 0` use `adv(-fluxX[row+127])` = 0.

### 2.8 Flow field (flag `flow`)

Pressure `p` is Int32, starting as the ramp `p = HEAD - x*256`, `HEAD = 127*256 = 32512` (inlet x=0, outlet x=127, which are fixed: columns 0 and 127 are never updated).

**Rasterize** (every `flowEvery`, default 8): site conductance

```
c_i = max(2, 256 - dM*M_i - dH*H_i - dC*(C1_i + C2_i))      // dM=32, dH=8, dC=6
face g(i,j) = (2*c_i*c_j / (c_i + c_j)) | 0                  // harmonic mean, >= 2
```

So one unit of M costs 12%, a full M site is nearly shut (`c = 2`), a full H site passes 75%.

**Relax**: baffle's red-black Gauss-Seidel, 1.5x over-relaxation, `sweeps = 16` per refresh (400 at construction), y periodic, x=0 and x=127 fixed:

```ts
for (let x = 1 + ((1 + color + y) & 1); x < WIDTH - 1; x += 2) {
  total = l*p[i-1] + r*p[i+1] + u*p[up] + d*p[down];
  average = (total / (l+r+u+d)) | 0;
  p[i] = clamp(p[i] + (((average - p[i]) * 3) >> 1), 0, HEAD);
}
```

**Flux**: `fluxX[i] = (gx[i] * (p[i] - p[i+1]) / 256) | 0` and likewise `fluxY[i]` for `i -> i+WIDTH`. Flow is always +x.

**Drag**: `drag_i = |p[i-1] - p[i+1]| + |p[up] - p[down]|` (x neighbours clipped at walls: use `p[i]` itself).

**With `flow == false`** (the ablation): the field is **frozen at the empty-tile solution** and never refreshed: no rasterize, no relax, `p` stays the ramp, `fluxX = 256` on every x face, `fluxY = 0`, `drag = 512`. The tile then receives exactly the food-carrying current of an empty tile, regardless of structure. This is the "comparable food" rule: the ablation removes only the coupling between structure and current, not the supply. A test asserts that with no phases the flow-on and flow-off fluxes are identical (`fluxX == 256` everywhere, `fluxY == 0`) up to relaxation tolerance of 1 unit.

**Empty-tile flux** constants: `Q_EMPTY = 128 rows * 256 = 32768` per x face column (sum over y of `fluxX`).

**Diagnostic solve (measurement only).** `snapshot()` never reports the live `fluxX/fluxY`. For **every** arm, including the flow-off ones, it copies `p` (or the ramp when flow is off) to scratch, rasterizes conductance from the current phases, relaxes warm-started until the per-face column sums `Σ_y fluxX` agree within 2% (max 1000 sweeps; the snapshot carries `converged: boolean` and the residual spread), and takes fluxes from that. It touches no state and no PRNG. This makes `φ` and channel statistics (4.0) comparable across arms (a flow-off arm's structure is measured on the same footing as a flow-on arm's, instead of reading a constant) and independent of the live solver's staleness. An unconverged snapshot is scored with the pessimistic face (min), never dropped.

### 2.9 Starting dials

| Dial | Default | Range allowed in calibration |
|---|---|---|
| `chi` (W-C1, W-C2) | 8 | fixed |
| `chi` (W-H) | 2 | fixed |
| `chi` (W-M) | 3 | fixed |
| `chi` (C1-C2) | 2 | fixed |
| `chi` (C1-H, C2-H) | 2 | fixed (was 1: with `C1-C2 = 2` that was equality in 1.8) |
| `chi` (C1-M, C2-M) | 6 | fixed |
| `chi` (H-M) | 1 | fixed |
| `decay16` (acceptance ratio per unit `ΔE`; 64700 is about the old `0.9` per 8) | 64700 | 62000..65400 |
| `mobM16` | 400 | 0..3000 |
| `A0` | 6 | 3..12 |
| `kLight16` | 300 | 100..2000 |
| `kSyn16` | 400 | 100..1500 |
| `kSynH16` | 300 | 100..1500 |
| `kDecay16` | 60 | 20..300 |
| `diffBase` | 8 | 3..24 |
| `kPrecip16` | 900 | 100..2000 |
| `mCap` | 20 | 8..40 |
| `shelterMax` | 1024 | 600..4000 |
| `eroThr` | 1024 | 600..4000 |
| `kEro` | 2 | 1..12 |
| `dM, dH, dC` | 32, 8, 6 | fixed |
| `flowEvery` | 8 | fixed |
| `sweeps` | 16 | fixed |
| `LABEL_EVERY`, `LOCK_AGE` | 25, 8 | fixed |

The χ values are fixed because they carry the wetting inequalities. The default χ cannot be justified analytically on a lattice, so rung 0 (section 6) tests them with static runs before anything else.

## 3. The traps

| Trap | What it is | Avoided by rule | Governing dial |
|---|---|---|---|
| **TOMB** | M wraps every droplet and starves it | (1) partial wetting: `χ_HW - χ_MH` in (0, χ_MW), strict, checked in `validateConfig`. (2) precipitation only in locking gaps between *different* droplets (2.5): dents, notches and bays of one droplet never qualify. (3) per-3x3 cap `mCap`. (4) M blocks diffusion **and** advection in every arm, so a tomb is lethal and shows in the data. (5) gate guards: entombed fraction, `ΣM <= 0.15*T0`. **Not** guarded by the rules: crowding. A droplet with neighbours within 3 sites on all sides gets a lock on every side and is legitimately entombed by its own cluster; only the gate's entombed criterion bounds this. | `kPrecip16`, `mCap` |
| **DAM** | M never yields, plugs the tile | Erosion driven by local pressure gradient (2.6), measured on a converged diagnostic field (2.8). The conductance floor `c >= 2` makes a complete wall of thickness `t` columns pass `φ = 1/(1+t)`, so `φ >= 0.35` already means no complete barrier thicker than 1 column, and the new open-column criterion (4.3) catches partial plugs. Failure mode that remains: stale pressure (erosion lag) and plugs thicker than about 63 columns (2.6). | `eroThr`, `kEro`, `dM` |
| **SMEAR** | H droplets fuse before M locks the neck | Lock reach 2 (gap up to 3 sites), age 8, two units per step (2.5). Honest status: in the first draft M could start only at a 1-site gap and deposited one unit at about 5% per step, against bridging in tens of steps; SMEAR happened under the written rules. The new rule buys lead time, it does not prove M wins. Fusion is detected by the gate (merges), not assumed away. | `kPrecip16` vs `kSynH16` |

Pre-declared fallbacks if a trap fails at calibration (an amendment, not a free tune): SMEAR: two shell subtypes H1/H2 with `chi(H1,H2) = 3` (adds a species; not in v1). TOMB: lower `mCap`. DAM: raise `kEro` or lower `eroThr`.

## 4. Gate measures (fixed now)

All measures are computed by `/Users/nicholas/develop/browser-life-tissue/apps/lab/src/tissue/measure.ts` from a **`Snapshot`** (state alone): copies of `W, C1, C2, H, M, A, F, fluxX, fluxY`, plus `step`. No kernel internals, no hidden labels. Division and merge counts use consecutive snapshots only. Snapshots are taken every `SNAP_EVERY = 100` steps, so a 12,000-step run has 120. `measure.ts` exports `GATES`, a frozen object holding every threshold below; `GATES` is hashed into each report (`gatesHash`).

### 4.0 Definitions

- Droplet mask: `D = (H + C1 + C2) >= 5`. (Kernel `cid` uses `>= 4`; these are different on purpose and measures never read kernel state.)
- Components: 4-connected, y periodic, x not periodic. `labelComponents(mask, ...) -> {label, count, sizes}`.
- **Shell droplet**: a component of `D` with size >= 20 sites, `core units = Σ(C1+C2) >= 16`, and `H units = ΣH >= 24`. (First draft: 6 and 12, which one core site or a smear satisfied.)
- **Both cores**: a shell droplet with `ΣC1 >= 8 && ΣC2 >= 8` and a core-mask component (below) of >= 3 sites containing both `C1` and `C2` units.
- **Core mask**: `C1 + C2 >= 5`. **Wrap** = of core-mask sites with a 4-neighbour outside the core mask, the fraction of such outside neighbours that are H-dominant (`H >= 4`) rather than W-dominant (`W >= 4`) (neighbours that are neither count as non-H). If a droplet has no such neighbours the wrap is **undefined and counts as failing**. **Purity** = Σ(C1+C2) over core-mask sites divided by Σ(C1+C2+H+M) over core-mask sites.
- **Division (confirmed)**: between snapshots `t` and `t+1`, a shell droplet `P` (size >= 40) overlaps k >= 2 shell droplets `Q_j` of snapshot `t+1`, each with `|P ∩ Q_j| >= 0.3*|Q_j|` and each `Q_j` with no other `t` droplet overlapping it by >= 0.3*|that droplet|. Counted only if all of: (a) every `Q_j` is a **both-cores** droplet; (b) `P` was a single component (best-overlap ancestry, same 0.3 rule) at `t-1` and `t-2`; (c) `P` was **not created by a merge** at any of the 5 snapshots before `t` (a fuse-then-split of two touching droplets is a contact flicker, not a division; without (b)/(c) a pair that touches for one snapshot scored one merge and one "division"); (d) at `t+2` the best-overlap successors of the daughters are still distinct components. Counted once per `k-1`.
- **Merge**: the mirror: a shell droplet `Q` at `t+1` overlapped by >= 2 shell droplets `P_j` of `t` with `|P_j ∩ Q| >= 0.3*|P_j|`. Counted `k-1`. Reported both raw and net of flickers (a merge followed by a split of the same pair within 5 snapshots is cancelled in the net count; criteria use the **net** count).
- **Mortar blob**: 8-connected component (y periodic) of `M >= 2` sites with total `ΣM >= 6`. A blob **bonds** two shell droplets only if each of the two has **>= 3** distinct blob-adjacent contact sites (a `D` site within Chebyshev distance 2 of a blob site) and their nearest `D` sites are within Chebyshev distance 6. (First draft: any single site within distance 2, so a speck grazing two droplets, or one tile-wide wall, made a cluster.) Clusters are union-find components over those bonds; cluster size is the number of droplets; droplets of one `D` component count once. A cluster larger than `max(12, 0.5 * shell droplets)` is a **mat**: it is reported, never counted toward "clusters of size >= 3", and sets `matFlag`.
- **Lumen** (a chamber enclosed with the help of mortar). Let barrier `B = D ∪ (M >= 2)` and `B0 = D`. Label the 4-connected components of `¬B` (x not periodic, y periodic); the largest is the background. A component `L` counts as a lumen only if **all** hold: area in `[12, 600]`; it contains a full 3x3 block of `¬B` sites (not a slit or a pixel hole); it touches neither x=0 nor x=127; its 8-neighbouring barrier sites include shell droplets of **>= 3 distinct** `D` components; and it is **mortar-closed**: in `¬B0` (barrier without M) the same sites lie in a component that is the background or of area > 600 (so removing the mortar opens it, i.e. the mortar, not droplet contact alone, closes it). A lumen must also persist: it is counted at snapshot `t` only if a lumen overlapping it by >= 50% exists at `t-2` and `t-1`.
- **Entombed**: a shell droplet whose ring (non-`D` sites within Chebyshev distance 2 of it) has **>= 40%** sites with `M >= 2` (tightened from 60%: a droplet 55% walled in still starved).
- **Fraction entombed** = entombed / shell droplets.
- **`ΣM` fraction** = `ΣM / T0`.
- **Through-flux** `φ` = **minimum** over x faces `x = 8..WIDTH-9` of `Σ_y fluxX` divided by `Q_EMPTY = 32768`, from the diagnostic solve (2.8). (First draft: the mean over faces on the live field, which a full-height one-column wall moved by 1/112 and which on an unconverged field hid a plug entirely.) For a converged field every face agrees; the min is the pessimistic reading when it has not converged. Calibration check: a complete wall `t` columns thick gives `φ = 1/(1+t)`.
- **Open columns**: `openFrac(x) = #{y : M(x,y) <= 2} / 128`. `minOpen = min over x = 1..126`.
- **Channels (jets)**: the first draft's fast mask (`speed >= 128`, half the empty speed) is true almost everywhere on a field that droplets merely slow by 25%, and a scatter of M specks then yields any width spread with no channel in sight. New: speed at site `= ((|fluxX[i-1]| + |fluxX[i]|) >> 1) + ((|fluxY[i-W]| + |fluxY[i]|) >> 1)`; `colMean(x) = (Σ_y |fluxX|) / 128` on face `x`; **fast** = `speed >= 1.5 * colMean(x)` and `colMean(x) >= 32` (focused flow, not just sites left over around a wall; the same `colMean` floor stops a nearly dead column from being all fast). A **channel** is an 8-connected component (y periodic) of fast sites with x-extent **>= 32 columns** (Darcy flow has no inertia, so a jet that is only a gap thick does not extend; a long one is a real conduit). Its width at column `x` is the length of each y-run of its fast sites. Width distribution is area-weighted over all channel runs in `x = 8..119`. `p10`, `p90` = area-weighted 10th and 90th percentiles; `spread = p90 / p10` (**1 and `scales = 0` if channel area < 2% of the 112x128 window**). `chanArea` = channel sites / (112*128). Width bins (log2): 1-2, 3-4, 5-8, 9-16, 17-32, 33+; `scales` = number of bins holding >= 15% of channel area.

### 4.1 Cells gate (rung 1)

Config `RUNG1`, 128x128, **12,000 steps**, seeds 1, 2, 3. Control arm `NO_FOOD` (`RUNG1` with `kLight16 = 0`), same seeds and length. "Last third" = steps 8,000..12,000. Per seed, criteria (all must hold):

1. **Droplets**: shell droplets at step 12,000 `>= 12`.
2. **Both cores**: fraction of shell droplets with both cores, measured at the last-third snapshots, median `>= 0.60`.
3. **Wrap**: `>= 0.80` at the last-third median; **purity** `>= 0.80` at the last-third median.
4. **Divisions**: confirmed divisions (4.0, with the contact-flicker exclusions) over the whole run `>= 6`. Note criteria 1, 2, 3 and 5 are true at step 0 of a seeded start, so only 4 and 7 test dynamics.
5. **Stable**: shell droplets at step 12,000 `>= 0.9 *` shell droplets at step 8,000.
6. **Conservation**: residual exactly 0 at every one of the 12,000 steps (and `W+C1+C2+H+M == CAP` at every site every step), both arms.
7. **Food matters** (comparative): shell droplets of `NO_FOOD` at step 12,000 `<= 0.5 *` shell droplets of `RUNG1` at step 12,000. Otherwise decay is so slow that the seed droplets persist by inertia and criteria 1, 2, 3, 5 certify nothing; then the verdict is `INCONCLUSIVE` and the decay dials (`kDecay16`) are the thing to report.

Gate passes when criteria 1..5 and 7 hold on at least 2 of the 3 seeds **and** criterion 6 holds on all three. Report all seeds.

Also report (not gating): merges, droplet-count time series, `A`, `F` totals.

### 4.2 Clusters gate (rung 2)

Config `RUNG2`, **20,000 steps**, seeds 1, 2, 3. Comparator arm `RUNG1`, same seeds and length. Last third = 13,334..20,000. Per seed, criteria for the `RUNG2` arm:

1. **Alive**: shell droplets at the end `>= 12`.
2. **Clusters** (medians over the last-third snapshots, not endpoints): clusters of size `>= 3` (mats excluded) `>= 2`, and the last-third median `>= 0.8 *` the median over the middle third (they persist); `matFlag` false at the end.
3. **Lumens**: `>= 2` at the end (4.0, with persistence and mortar-closed).
4. **Entombed**: fraction entombed `<= 0.15` at the end, and `ΣM / T0 <= 0.15` at every snapshot of the last third.
5. **Still dividing**: confirmed divisions during the last third `>= 2`.
6. **Smear**: net merges over the whole run `<= 0.25 *` initial droplets (36, so `<= 9`).
7. **Locking beats fusion** (comparative): `RUNG2` net merges `<= 0.5 *` `RUNG1` net merges, applied only when `RUNG1` net merges `>= 4` for that seed; otherwise reported `INCONCLUSIVE` and not counted against. If `INCONCLUSIVE` on all three seeds the gate verdict is `INCONCLUSIVE`, not `PASS` (SMEAR would be untested).
8. **Conservation**: residual 0 on every step, both arms, all seeds.

Pass: criteria 1..7 on at least 2 of 3 seeds and criterion 8 on all. Note that M has no sink in `RUNG2` (no erosion, no decay), so cluster persistence is partly by construction: what the gate tests is that locks form between droplets that stay alive, divide and are not entombed, not that locks are stable.

### 4.3 Vessels gate (rung 3)

Config `RUNG3`, **30,000 steps**, seeds 1, 2, 3. Arms `RUNG3`, `NO_MORTAR`, `NO_FLOW`, `NO_EROSION` (12 runs). Last third = 20,000..30,000 with `φ` and channel statistics taken per snapshot over that window. Per seed, criteria for `RUNG3`:

1. **Cluster rung survives**: shell droplets `>= 12`, clusters of size `>= 3` `>= 1`, fraction entombed `<= 0.15`, `ΣM / T0 <= 0.15`, divisions in the last third `>= 1`.
2. **Not dammed**: `φ` median `>= 0.35` and `φ` minimum `>= 0.20` over the window (all snapshots converged, or scored at the min face), and `minOpen >= 0.10` at every snapshot of the window. (The first draft also demanded `φ` median `<= 0.90`; that is dropped because a good vessel network would keep `φ` high, so the clause could fail the intended result. Channel structure is tested by 3.)
3. **Channels at more than one scale**: `spread >= 4`, `scales >= 2` and `chanArea >= 0.05` (median over the window), with channels defined as in 4.0.
4. **Each ablation loses**: for each of the three ablation arms, measured on the same diagnostic solve: `chanArea(RUNG3) >= 2 * chanArea(ablation) + 0.02` (median over the window). (First draft compared `spread`, which is 1 by construction for `NO_FLOW` and for any arm with no channels, so the clause was vacuous.) `NO_FLOW` differs from `RUNG3` in the dynamics by the coupling only: food current uniform and frozen, M still blocks diffusion and advection, no erosion, shelter always satisfied; attribute differences to the coupling as a whole, not to erosion or shelter separately.
5. **Erosion matters**: `φ_median(RUNG3) >= φ_median(NO_EROSION) + 0.10`, or `chanArea(RUNG3) >= 2 * chanArea(NO_EROSION) + 0.02`.
6. **Conservation** exact in all 12 runs.

Pass: criteria 1..5 on at least 2 of 3 seeds and criterion 6 on all. Report the full per-arm table (`φ`, `minOpen`, `spread`, `scales`, `chanArea`, clusters >= 3, lumens, entombed, `ΣM/T0`, divisions, net merges, converged flag) so a failure is readable.

## 5. Headless tool: `/Users/nicholas/develop/browser-life-tissue/tools/tissue.ts`

**Runtime**: Deno, like the other tools here (`tools/baffle.ts` in the baffle track, `tools/island.ts`, `tools/*.ts` generally). Run `deno run -A --no-lock tools/tissue.ts <command> [flags]`. Imports use `.ts` extensions (the repo allows them: `allowImportingTsExtensions`).

**PNG encoding**: `import { encodePng } from "./lib/png.ts"` (the repo's own encoder: `await encodePng(width, height, rgb)`, which is **async** and returns `Uint8Array`; zlib via the platform `CompressionStream`, CRC in-file). No new dependency and no ffmpeg. Frames come from `renderFrame(snapshot, view)` in `apps/lab/src/tissue/view.ts`: 4x scale, 512x512, returns RGB.

Commands, one per gate:

```
deno run -A --no-lock tools/tissue.ts cells    [--seeds 1,2,3] [--steps 12000] [--frame-every 1000] [--out name]
deno run -A --no-lock tools/tissue.ts clusters [--seeds 1,2,3] [--steps 20000] [--frame-every 2000] [--out name]
deno run -A --no-lock tools/tissue.ts vessels  [--seeds 1,2,3] [--steps 30000] [--frame-every 3000] [--out name]
deno run -A --no-lock tools/tissue.ts static   [--seeds 11,12,13]            # rung 0 wetting test
```

Behaviour:

- Output tree: `/Users/nicholas/develop/browser-life-tissue/runs/tissue/<out or gate>/<arm>/seed-<n>/frame-<step padded 6>.png` and `series.json` (per-snapshot measures). `runs/` is gitignored.
- Each step the tool asserts residual 0 and per-site `W+C1+C2+H+M == CAP`; any failure throws and exits non-zero.
- Snapshots every 100 steps feed `measure.ts`; the final report is **printed to stdout as JSON**:

```json
{ "gate": "cells", "gatesHash": "...", "dialsHash": "...", "ruleVersion": 1,
  "config": {...}, "steps": 12000,
  "seeds": [ { "seed": 1, "arm": "RUNG1", "criteria": { "droplets": {"value": 31, "need": 12, "pass": true}, ... },
               "conservation": {"steps": 12000, "maxAbsResidual": 0, "pass": true} } ],
  "verdict": "PASS" | "FAIL" | "INCONCLUSIVE" }
```

- `--out` defaults to the gate name; stdout is the JSON only, progress goes to stderr every 1000 steps.
- Exit code 0 even on FAIL verdicts (a failed gate is a result, not a crash); non-zero on conservation or crash.
- `tools/tissue.ts` also writes a contact sheet `comparison.png` (arms as columns, seeds as rows, final frames) for the vessels gate.
- Throughput goal (a guess, not measured): at least 150 steps/s at 128x128 on this Mac. If a run is slower than 60 steps/s, do not reduce step counts; profile first and report. Total vessels run (12 runs x 30,000 steps, each snapshot carrying a warm-started diagnostic solve) is a long job: run it in the background, and run the three arms of a seed as separate processes.

## 6. Build order

All in `/Users/nicholas/develop/browser-life-tissue`. Do not touch `packages/*`.

**Files**

- `apps/lab/src/tissue/kernel.ts` (target under 700 lines): `mix`, `rnd`, `stoch`, `TissueConfig`, `defaultConfig`, `RUNG1/RUNG2/RUNG3/NO_MORTAR/NO_FLOW/NO_EROSION`, `validateConfig`, `class TissueWorld { constructor(cfg); step(); snapshot(); matterTotal(); residual(); siteInvariantOk(); stateHash() }`, private `relabel()` (kernel `cid`), `diagnosticFlux()` (2.8), `kawasaki(class)`, `light()`, `synthesis()`, `decay()`, `precipitate()`, `erode()`, `transport()`, `rasterize()`, `relax(sweeps)`, `fluxes()`, `seedDroplets()`, `buildAccept()`.
- `apps/lab/src/tissue/measure.ts`: `Snapshot`, `GATES`, `labelComponents`, `shellDroplets`, `coreStats` (wrap, purity, both-cores), `trackEvents` (divisions, merges), `clusters`, `lumens`, `entombed`, `flowStats` (`φ`, channel widths, `spread`, `scales`), `cellsReport`, `clustersReport`, `vesselsReport`, `gatesHash`.
- `apps/lab/src/tissue/view.ts`: `renderFrame(snapshot, view)` returning RGB; views `phases` (C1 red, C2 orange, H blue, M dark, W pale, A/F tint), `flow` (speed), `solute`.
- `apps/lab/src/tissue/page.ts` and `apps/lab/tissue/index.html`: viewer with play/pause/step/restart, seed, three flag checkboxes, a view radio, matter and residual readout; same layout idea as `fern/page.ts` (single canvas, transport bar, controls). Dev only: no nav link, no sitemap entry.
- **No `apps/lab/vite.config.ts` edit.** Its `input` map is the *production* build: an entry there ships `/tissue/` in `dist` and onto the deployed site, contradicting "dev only, no public link". The Vite dev server serves `apps/lab/tissue/index.html` without an entry. Before finishing, run the repo's packaging/social-meta tests (`apps/lab/test/social-meta.test.ts` and the other page scanners) to check an unlisted page does not trip them.
- `apps/lab/test/tissue.test.ts`, `apps/lab/test/tissue-measure.test.ts`.
- `tools/tissue.ts`.
- `docs/tissue-2026-12-08/` : this SPEC, `DIALS.json` (frozen dials), `RESULTS.md` (written after gate runs, never edited after).

**Rung 0 (static physics, before rungs)** in `kernel.ts` + `tissue.test.ts`:

1. `matter conserved`: all 6 flag presets, 128x128, 500 steps, plus a 20,000-step run of `RUNG3` on one seed; residual 0 and per-site invariant at every step.
2. `deterministic`: two worlds with the same config give equal `stateHash` at step 300.
3. `validateConfig` rejects configs violating the wetting inequalities.
4. `static wrap` (calibration seeds 11,12,13; reactions off via `kLight16 = kSyn16 = kSynH16 = kDecay16 = 0`): a hand-built blob `C1|C2` inside `H` inside water relaxes for 3,000 steps; assert wrap `>= 0.90` and purity `>= 0.85`. This is the test the organelle track failed. If it fails, tune only `decay16` (range above); if it still fails the spec is wrong at the wetting level and the build stops and reports.
5. `static mortar partial wetting`: a drop of M on an H slab in water with `mobM16 = 3000`: M stays a lens (`M` units in the H-adjacent layer `>= 60%` of M units, none beyond 3 sites from the slab) rather than spreading over it; and an isolated H droplet with A present and `mortar` on gets no M ring after 2,000 steps (assert `M` total on the ring is under 5% of ring capacity).
6. `flow-off equals empty-tile flow`: no phases, flow on, 400 sweeps: `|fluxX - 256| <= 1` everywhere and `|fluxY| <= 1`; `flow` flag false gives exactly `256`/`0`; the diagnostic solve of a flow-off world with no phases reports `φ = 1`.
7. `mortar blocks diffusion/flow`: a vertical M wall **12 columns thick** (`M = 8` on all 128 rows; first draft said just "a wall", but one column only gives `φ = 0.5` because of the conductance floor, `φ = 1/(1+t)`) drops `φ` to about 0.077 (assert `< 0.1`, flow on); with `erosion` on, `φ > 0.3` is recovered within 5,000 steps (record the actual lag, which depends on `sweeps = 16`). Also: with `mortar` on, `M` at 8 units on a whole face blocks both diffusion and advection of `F` in `NO_FLOW` (a unit test of the transport shares).
8. `growth under wrap` (the engine risk, 2.3): hand-built blob as in test 4 with food `F` supplied and reactions on, 3,000 steps, seeds 11..13: total droplet `C1+C2+H` units `>= 1.3 *` initial **while** wrap `>= 0.80` and purity `>= 0.80`. If it fails, stop, report, and decide the extrusion amendment before building rung 1.

**Rung 1: cells** (`mortar=false, flow=false`). Implement `seedDroplets`, `kawasaki`, `light`, `synthesis`, `decay`, `transport` (uniform field), `stateHash`, `snapshot`; in `measure.ts`: `labelComponents`, `shellDroplets`, `coreStats`, `trackEvents`, `cellsReport`; in `tools/tissue.ts`: `cells`, `static`. Then calibration (section 7), then the cells gate run.

**Rung 2: clusters** (two sittings: **2a** kernel: `cid` labelling, `age`, `precipitate`, M rules, static tests 5 and a lock-timing test; **2b** `measure.ts` cluster/lumen/entomb measures with the synthetic tests, tool command, calibration and gate). Add `precipitate`, the M mobility rule in `kawasaki`, M-aware `base()` in `transport`; in `measure.ts`: `clusters`, `lumens`, `entombed`, `clustersReport`; synthetic-snapshot tests: two droplets joined by an M blob give a cluster of 2; four droplets and four M blobs around a hole give 1 cluster of 4 and 1 lumen; a droplet ringed by M gives `entombed = 1`. Tool command `clusters`. Calibrate `kPrecip16`, `mCap` (SMEAR/TOMB), then gate run.

**Rung 3: vessels** (two sittings: **3a** flow: `rasterize`, `relax`, `fluxes`, diagnostic solve, `erode`, tests 6 and 7; **3b** `flowStats`/channel measures, ablation arms, `vessels` command, calibration, gate). Add `rasterize`, `relax`, `fluxes`, `erode`, flow-on branch of `transport`; `measure.ts`: `flowStats`, `vesselsReport`; tests 6 and 7 above; synthetic channel tests (a field with a 2-wide and a 12-wide through-channel, each >= 32 columns long, at 1.5x the column mean gives `scales = 2`, `spread >= 4`; a uniform field gives `spread = 1`, `scales = 0`; a gap only 3 columns long gives no channel; scattered M specks on a uniform field give no channel). Tool command `vessels` with the three ablations. Calibrate `eroThr`, `kEro` (DAM), then gate run.

**Commands for the builder**: `PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH pnpm vitest run apps/lab/test/tissue*.test.ts` and `PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH pnpm typecheck`. Dev server (only if needed) on port 5297, stopped before finishing.

## 7. Calibration and amendment protocol

- Calibration seeds are **11, 12, 13**. Gate seeds are **1, 2, 3** and are never used before dials freeze.
- Only dials in section 2.9 within their stated ranges may move, and only per rung: rung 1 may move `decay16, A0, kLight16, kSyn16, kSynH16, kDecay16, diffBase`; rung 2 additionally `kPrecip16, mCap, mobM16`; rung 3 additionally `shelterMax, eroThr, kEro`. Dials of an earlier rung are frozen when it gates (a later rung may not touch them).
- Calibration success is stated in terms of the gate's own criteria on seeds 11..13, **including the comparator and control arms** (`NO_FOOD`, `RUNG1` for rung 2, the three ablations for rung 3), which therefore run during calibration too. At most 6 calibration rounds per rung (one round = one full run on the three calibration seeds). Record every round in `RESULTS.md`.
- On freezing, write `DIALS.json`, compute `dialsHash`, then run the gate once on seeds 1,2,3. A failed gate is reported as a failure. Re-running gate seeds after a tweak is not allowed; only a dated amendment to this spec starts a new gate.
- Thresholds in section 4 (`GATES`) never change after this file is committed. If a measure turns out to be unmeasurable, report that, do not redefine it.

## 8. Known risks (stated so a failure reads as a result)

- Division may not emerge; if so the cells gate fails at criterion 4 and the answer is a negative, not a new rule.
- Kawasaki coarsening is slow; droplets may sit near the seed grid. That is why seed droplets, not spinodal, are the start.
- `φ` and channel width depend on the harmonic-mean conductance model; a sealed neck is leaky by design (floor 2).
- The fixed-order sweeps are deterministic but not GPU-portable.
- One tile size, one initial layout family, three seeds, thresholds set before anyone looked: this is an existence check on seen seeds, not evidence of generality.

## 9. Skeptic pass (2026-12-08)

Method: read the spec against the baffle, fern and organelle sources, then for each trap and each gate asked "what does the written rule do here". Source checks: baffle `mix`, `shares`, red-black SOR (`((average - p) * 3) >> 1`) match as quoted; `tools/lib/png.ts` exists but `encodePng` is `async`; organelle `RUNG0-RESULTS.md` does **not** support "4/4 seeds divide" for wrapped droplets (only `CORE_ONLY_REF` did; `ORGANELLE` went extinct 4/4). Nothing below weakens a gate; where a threshold changed it got stricter, and the two clauses removed or replaced (`φ <= 0.90`, `spread` comparison for ablations) were unpassable-in-principle or vacuous, as noted.

### Objection -> change

1. **TOMB by ratchet.** One-site thermal dents and the notch of a dividing droplet satisfied "H-dominant on opposite sides"; M is irreversible in RUNG2, so every dent fills and a coat grows. -> Precipitation only in locking gaps between *different* components (`cid`), aged 8 steps (2.5).
2. **SMEAR happens under the written rules.** M could start only at a 1-site gap, at about 5% per step and one unit, while Kawasaki bridges a 1-site gap in tens of steps; a partly-M site (1 to 3 units) does not break the `D` component, so the neck fuses with mortar inside it. -> Lock reach 2 (gaps up to 3 sites), two units per step, `kPrecip16` default 900. Still not proven; stays a calibration question and the cells/clusters merges criteria.
3. **DAM.** (a) Conductance floor makes a complete wall of `t` columns give `φ = 1/(1+t)`; the old `φ` was a mean over faces on a possibly unconverged field, so a one-column full-height plug moved it by 1/112. (b) Erosion reads live `drag` from 6 sweeps per refresh, i.e. blind to a fresh seal. (c) Plug thicker than about 63 columns has `drag < eroThr`. -> `φ` = min face on a converged diagnostic solve; `minOpen` criterion; `sweeps = 16`; thickness stated; test 7 uses a 12-column wall (`φ` about 0.077) and records erosion lag.
4. **Conservation/overflow.** Checked `stoch`, `shares`, pressure bounds, `accept` products, transport products: sound. Fixed: Kawasaki accept index `ΔE >> eShift` could exceed the `k < 4096` guard's intent and made `ΔE < 2^eShift` free (see 6); `precip` product bound restated for `mCap <= 40`; `fluxX` type range corrected; jitter range `[6,121]` (was `[6,116]`). Not an issue: sequential Kawasaki is valid Metropolis (symmetric proposals); the XOR-combined PRNG can collide across (id, salt) pairs, which correlates a handful of draws per step and breaks no conservation (left open, below).
5. **Cores separate (cross-feeding starves).** `chi.C1C2 = 2 = C1H + C2H` was equality, so an H sandwich between cores was free. -> `chi(C-H) = 2`, strict inequality in `validateConfig`.
6. **Thermal quantization.** `eShift = 3` made all `ΔE < 8` uphill moves free, erasing the one-unit wetting differences the design relies on. -> `accept` indexed directly by `ΔE`, `decay16` per unit, `eShift` deleted.
7. **Growth is impossible in a perfect wrap.** Synthesis needs `W >= 1`; a wrapped droplet has none inside (the same trade-off the organelle track lost). -> Rung 0 test 8 (growth while `wrap >= 0.8`) before rung 1; pre-declared extrusion fallback; organelle evidence claim corrected.
8. **Gates that pass trivially.** (a) Cells criteria 1, 2, 3, 5 hold at step 0 and, with slow decay, forever -> `NO_FOOD` control, criterion 7. (b) "Droplet" and "both cores" satisfiable by one core site -> core units >= 16, H units >= 24, `ΣC1, ΣC2 >= 8`, core-mask component. (c) Division counted contact flicker (touch, one "merge", split, one "division") -> persistence and no-recent-merge conditions, both-cores daughters, net merges. (d) Cluster = any single site within distance 2 of a blob, or one tile-wide wall -> >= 3 contact sites each, nearest `D` within 6, mat exclusion, medians not endpoints. (e) Lumen satisfied by a slit, a pixel gap or droplet contact with one M speck -> 3x3 block, >= 3 droplets, mortar-closed test, persistence. (f) Entombed 60% dodgeable -> 40%. (g) Mortar could mop up the matter -> `ΣM/T0 <= 0.15`. (h) Fast mask `speed >= 128` is true almost everywhere, so M specks alone gave any spread -> jets relative to the column mean, through-channels >= 32 columns, `chanArea`. (i) Clusters-gate comparative `INCONCLUSIVE` on all seeds could pass the gate -> verdict `INCONCLUSIVE`.
9. **Gates that cannot pass in principle.** `φ median <= 0.90` fails a good open network -> removed (replaced by channel criteria). Test 7's "a wall" gave `φ = 0.5`, contradicting its own `< 0.1` -> 12 columns.
10. **Confounded ablations.** `NO_FLOW` spread is 1 by construction (vacuous); `NO_FLOW` advected food through mortar so TOMB was not lethal there; `NO_FLOW` also silently differs in shelter (always satisfied) and erosion (never fires). -> Same diagnostic solve for all arms, comparison on `chanArea`, M blocks advection in all arms, and the attribution is stated as "the coupling as a whole". `NO_FLOW` is still not a pure single-factor ablation.
11. **Too big per sitting.** Rungs 2 and 3 each split into two sittings (a: kernel, b: measures, calibration, gate). Calibration must also run comparator/control arms.
12. **Dev-only is false.** The `vite.config.ts` `input` map is the production build; an entry ships the page. -> No vite edit. `encodePng` is async.

### Left open (stays risky)

- **Growth vs wrap** (7): if test 8 fails, the extrusion amendment is a new rule with its own risk; this is the likeliest place the whole world stops.
- **Crowding entombs legitimately**: dense dividing populations get a lock on every side. Only the entombed criterion bounds it; a world that divides well may fail rung 2 for that reason.
- **Neck M mass vs bridging race** is a dial question; M needs at least 4 units in the neck before `D` breaks. Unknown at default dials.
- **Irreversible M in RUNG2**: cluster persistence is partly by construction; merges and entombed carry the real test.
- **Erosion lag and stale `cid`** (25 steps, `sweeps` 16): dynamics see a stale field; measures do not, so they can disagree.
- **Division is still unproven** for wrapped droplets; a negative at criterion 4 is a result.
- **Throughput** (150 steps/s) is a guess; diagnostic solves add cost in the vessels window.
- **Seeds**: 36 droplets from one layout family, three seeds; Kawasaki coarsening slow; PRNG (id, salt) XOR collisions not removed.
- **Calibration freedom**: 6 rounds over about 8 dials against thresholds fixed in advance is mild overfitting to the gate's shape; gate seeds are the only check.


## Amendment 2026-12-09 (second pass at rung 1)

Why: pass 1 failed the cells gate at criterion 4 (0 divisions on seeds 1, 2, 3): seeded droplets persisted but never grew (rung 0 test 8: 392 units -> 357/368/393) because synthesis is vacancy-blocked (2.3 needs `W >= 1`, a wrapped droplet has none). An independent review (Codex) confirmed the block and found two measure bugs. Gate thresholds (section 4, `GATES`, `gatesHash`) are **unchanged**. Everything below is an opt-in key of `TissueConfig` that is absent/zero in `defaultConfig()`; the frozen dials switch the amended rules on through `DIALS.json`.

### A. Measure corrections (code fixed to match section 4.0 as written; the definitions are not changed)

1. **Division, daughters judged against themselves.** `measure.ts` filtered daughters with `parents(t, q)`, which requires `|P ∩ Q| >= 0.3*|P|` (30% of the *parent*), so an 80:20 split never counted. 4.0 says each `Q_j` has `|P ∩ Q_j| >= 0.3*|Q_j|` (that is already `children()`), and that **no other** `t` droplet overlaps `Q_j` by `>= 0.3*|that droplet|`. The filter is now "every parent of `Q_j` other than `P` is absent" (`parents(t, q).every(x => x === P)`).
2. **Merge cancellation reused one split.** The net merge count walked every merge's descendant chain and let each cancel against the same later split, so three -> two -> one -> two (raw 2 merges) netted 0. A split of a droplet into `m` children now cancels at most `m - 1` merges in total, latest merges first. (Net merges are non-gating in cells but gate in rung 2.)
3. Synthetic tests: an 80:20 division (parent ~ daughters joined by an H bridge) counts 1; three -> two -> one -> two reports 2 raw, 1 net. The division records also carry `parentSize`, `parentId` and `daughterSizes` (diagnostic only).

### B. Growth: extrusion with a bounded vacancy displacement chain (replaces the one-hop fallback of 2.3)

Review finding: the one-hop fallback (move one non-X unit of the full site into an adjacent vacancy) cannot grow a pure site (`X = 8`, nothing to move) or a buried site (no adjacent vacancy). New rule, key `extrudeMax` (integer 0..8, 0 = off = old behaviour, adopted 4):

- A synthesis of species `X` at site `i` that succeeds its Bernoulli draw (unchanged probabilities, salts 5, 6, 7) and has `F_i >= 1` but `W_i = 0` calls `makeRoom(i)` instead of being skipped.
- `makeRoom`: breadth-first search over 4-neighbours (x walls absent, y periodic), depth at most `extrudeMax`, for the nearest site `v` with `W_v >= 1`. Neighbour order is rotated by `rnd(clock, i, 18) & 3` (new salt 18) so no direction is favoured. If none within reach the synthesis does not happen.
- Along the path `i = p0, p1, ..., pk = v`, from the far end back: each sender `p_{m}` hands one unit of a non-solvent species `Z` to `p_{m+1}`: `Z_sender--, W_sender++; W_receiver--, Z_receiver++`. `Z` is the species with the largest `receiver_count*16 + sender_count` among those the sender holds (a shell site pushes shell outward; a pure core site can only push its own core). After the chain `i` holds one `W`; the ordinary synthesis then does `F--, X++, W--`.
- Conservation: every hop is a unit transfer between two sites (species total unchanged, per-site total `CAP` unchanged, intermediate sites end with the same counts of `W`), so matter `T` and the per-site invariant hold exactly. No new arithmetic: all counts stay in 0..8; the BFS uses small integer indices. The chain is nonlocal in the sense of moving up to `extrudeMax` units along a path of length `extrudeMax`, but it is not an energy move: Kawasaki relaxes the result.
- Cost: only at sites that are full and just won a synthesis draw.
- Test: rung 0 test 8 (isolated droplet, `F` supplied, 3000 steps, seeds 11, 12, 13) with the frozen dials: units x38, x42, x46, wrap >= 0.97, purity >= 0.90; the **same dials with `extrudeMax = 0`** give x0.94, x0.86, x0.98. Attribution is therefore clean. (Test 8 "food": the world is the usual `A0` everywhere, 36x the per-droplet share of the grid; a generous-food test, as test 8 always was.)

### C. Virtual water at the walls (`wallWater = 1`)

At calibration, droplets that drifted into the x = 0 wall left a core slab clinging to it: a missing neighbour contributes 0 energy, so the wall is cheaper to touch than water (`chi_CW = 8`). With `wallWater = 1` a missing x neighbour counts as a pure-water site (`W = 8`) in `ΔE` and in `totalEnergy()` (unit test: incremental `ΔE` equals the brute-force energy difference for both settings). Phases still cannot cross the wall. Dissolved transport is unchanged.

### D. Division routes tried (round log in BUILD-LOG.md); all keys are 0 (off) in `defaultConfig()` and in `DIALS.json`

Ranked as in the review. Probes on one isolated droplet (food for one grid share: `A0` only within 45 sites), seeds 11-13, 12,000 steps, scored by the tracker plus a stricter "persistent balanced" count (smaller daughter >= 25% of the parent, both-core successors still two droplets five snapshots later) and by looking at tight films.

1. **Nutrient-limited turnover** (`kStarve16`, `starveF`: extra decay `kStarve16*(starveF-F)/starveF` where `F < starveF`; `permLoss`: droplet material lowers dissolved-transport face openness, `open -= (permLoss*(Xa+Xb)) >> 4`). Early runs started with `F = 0` and were confounded (starvation decay hit from step 0; the shell died). Re-run with `F` seeded in the food patch: `kStarve16 300` gave small ragged droplets (80-300 sites) shedding shell and leaving red bare-core clumps, 2-4 droplets at the end, 3-6 tracker divisions per seed; `kStarve16 800` and any `permLoss` went extinct.
2. **Finite-range repulsion of total core density** (`kRep`, `repR`): `ΔE += (dc * (Dn_i - Dn_j) * kRep) >> 4`, `dc` = core units gained at `i` (`t` core minus `s` core), `Dn` = box sum (radius `repR`, x clipped, y periodic) of `C1 + C2` refreshed once per step (stale inside the step; detailed balance is only approximate, conservation is unaffected because the move is still a unit swap). `|ΔE|` stays < 8192 (clamped). Gives the roundest, most cell-like result: one droplet grows into a colony of 10-15 round nucleated shell droplets.
3. **`chi(C1,C2) = 3`** (the largest value `validateConfig` allows): about the baseline: buds and fragments.

### E. Outcome, dials, protocol, honesty

- `DIALS.json` now holds the **working dials of calibration round e1**: `decay16 62000, A0 3, kSyn16 1500, kSynH16 400, kDecay16 80, extrudeMax 4, wallWater 1` (all within the ranges of 2.9; pass 1's `A0 = 2` was below its range, noted). They are **not frozen for a gate**: the second gate was not run (below). Pass-1 dials are kept in `DIALS-pass1.json`.
- Growth passes (rung 0 test 8, with the clean `extrudeMax = 0` control). Division: the tracker counts persistent, balanced, both-core divisions (in the grid on calibration seeds 11-13 the cells criteria pass on 2 of 3 seeds for several dial sets), but looking at the frames and films the events are a growing lump or a chain of nucleated beads shedding buds, fragments and thin bridges, not a single round cell necking in two. The pre-written rule ("pinches" needs a body whose neck thins with a core fleck each side) was not met, so **the cells gate was not run** and no second pass/fail on seeds 1, 2, 3 exists. Seeds 1, 2, 3 stay unspent after their pass-1 failure.
- The calibration cap of 6 rounds was re-opened by this amendment and exceeded (about 9 three-seed grid rounds, 5 single-seed ones, plus the isolated-droplet probes); deviation, logged.


## Amendment 2026-12-09 (pass 3)

Status: a WATCHED PROBE on the owner's instruction, not a gate run. The cells gate was not passed (pass-2 amendment, section E); the owner chose to try mortar anyway on the route-2 base (core-repulsion `kRep`/`repR`, the roundest colony). Seeds 1, 2, 3 are reserved for gates and are not run in this pass. Tuning seeds 11, 12, 13; probe seeds 21, 22, 23. Gate thresholds (section 4, `GATES`) and measure definitions are unchanged; no rung is called passed. Criteria are reported, if at all, in a table labelled "not a gate run".

### 1. Base dials (settled before anything is built)

`DIALS.json` now holds the route-2 working dials: the e1 dials plus `kRep 1, repR 6` (`DIALS-e1.json` keeps e1 as it was). Four base rounds on seeds 11-13, 12,000 steps, standard 36-droplet grid, all with residual 0 and per-site invariant on every step (kRep 2/R4, kRep 1/R6, kRep 2/R6, kRep 1/R5; `repR` is capped at 6 by `validateConfig`, so a proposed kRep 1/R8 was rejected before running and is not a round). kRep 1/R6 was chosen: the fewest chains by eye and the best single-nucleus count among the variants with fewest multi-nucleus bodies. The result is fragile, as pass 2 found: the base is a calibration, not a general result. Baseline `stateHash` values at steps 500 and 2,000 for seeds 11-13 are in `BASELINE-pass3.json`; the mortar builder must reproduce them with mortar off.

### 2. Flank rule for mortar precipitation: the spec rule (2.5) is kept

Question: do two different `cid` components (4-connected components of `H + C1 + C2 >= 4`) flank enough gap sites inside this colony for precipitation to fire, or do colony cells share shell and fuse into one component? Measured with a scratch script that computes the labels as 2.5 defines them (refreshed every `LABEL_EVERY = 25` steps, y periodic, x not) in 40-step windows every 1,000 steps from step 1,000 to 12,039, seeds 11-13, chosen dials, no mortar:

- `cid` components: 18-23 at steps 1,000-2,000, rising to 41-54 from step 5,000 (the colony is made of many separate components, not one).
- Locking sites by the spec rule with flanks distinguished by `cid` (b): 29-63 at steps 1,000-2,000, then 150-400 per snapshot from step 3,000 on (about 250-400 at steps 9,000-12,000), spread over 50-80 distinct pairs of components, 75-90% of them away from the wall slab (x >= 16).
- Persistence: of the maximal runs of "locking" seen in a 40-step window, 80-85% last at least the 8 steps `LOCK_AGE` needs, median run length 25-40 (the window is 40 steps, so runs are truncated); 250-430 sites per snapshot reach age 8.
- With flanks distinguished by nucleus (c) instead (nearest core-mask component, size >= 3, BFS depth <= 10): 100-120 sites at step 1,000, then 220-480. Roughly a third to a half lie inside one `cid` body (notches of a chain of nucleated cells).
- A available at those sites (mortar is built from A): mean A at a locking site about 0.3 (0.17-0.47), only about 25-30% of locking sites hold A >= 1, and the whole world holds about 4,300 A units at step 12,000 (A0 = 3 everywhere at the start is about 49,000). The population has consumed most of the dissolved monomer; mortar will compete with the food chain for what is left, and the base already collapses when `A0` moves by a single step.

Decision: `cid` flanks (the spec's own rule) are frequent, hundreds of sites inside the colony, persistent beyond 8 steps, so the spec rule 2.5 is **kept unchanged**. The nucleus-flank rule is not adopted, so the TOMB argument (2.5, section 3) is unchanged and `LOCK_AGE = 8` stays. Had the nucleus rule been needed, the notch of a dividing cell would carry two nuclei on its flanks and the hold time would have had to rise; it is not needed.

Risks stated so a failure reads as a result: (i) crowding, 50-80 neighbouring body pairs and 250-400 locking sites means TOMB is mainly a dial question (`kPrecip16`, `mCap`) and the entombed criterion, not argued away; (ii) the A budget above (mean 0.3 at the gaps) means precipitation rate is food-limited, and mortar may starve the colony; (iii) the colony is not made of separate round cells by the spec's own bodies (`D >= 5` components: about half the bodies hold 2+ nuclei, 80-90% of body area is in multi-nucleus bodies and chains), so "clusters of droplets" would be clusters of chains.

### 3. Mortar kernel as built (pass 3, sitting 2a)

Built exactly as 2.5 with the cid flank rule of section 2 above; no dial moved, no threshold or measure changed. Clarifications chosen where 2.5 left room: (a) `age` is updated, then precipitation tested in the same step, so the first unit can land on step `LOCK_AGE - 1` (age counts the current step); (b) the flank for a gap site is the nearest `H >= 4` site within 2 along the axis (any farther flank would have an `H >= 4` site between, violating the "between sites H <= 3" clause), so the lock test needs no search over `dl, dr`; (c) `p16` is computed once per site per step from the M and A seen at the start, the two Bernoullis re-check `A >= 1` and `W >= 1` individually; (d) with flow off, the shelter test is the constant `drag = 512 < shelterMax`; (e) `relabel` runs at the start of the mortar stage on steps divisible by 25. With the mortar flag off nothing in 2.5 runs and no mortar random draw is made: the pre-mortar hashes (BASELINE-pass3.json) are reproduced. Findings at spec-default mortar dials are in BUILD-LOG.md (pass 3, sitting 2a); they are a watched-probe observation, not a gate.

Test deviations from rung 0 test 5 (stated here, thresholds of section 4 are untouched): 5a "M units in the H-adjacent layer >= 60%" is measured within 2 sites of the slab face, "none beyond 3 sites" allows 5% of the M units, and it is run at both the spec `mobM16 = 3000` (where the drop does not move in 2,000 steps, so the check is near-vacuous) and `mobM16 = 65535` (informative: the drop spreads along the face but stays at it). 5b is as written. At deposition, with FRESH labels, 95% of mortar events land in a gap between two different current bodies (BUILD-LOG pass 3, sitting 2a).

### 4. Cluster measures, tool and mortar dials (pass 3, sitting 2b)

Still a watched probe, not a gate run. No threshold in `GATES` and no measure definition of section 4.0 was changed. Additions and readings:

- **`CLUSTER_DEFS`** (measure.ts) holds the numeric constants of 4.0 (blob M >= 2 and sum >= 6, 3 contact sites within Chebyshev 2, nearest sites within 6, mat limit max(12, 0.5 x shell), lumen area 12..600, 3 shell droplets, 50% overlap, two previous snapshots, entombed ring 2 and 40%). They are NOT in `GATES`, so `gatesHash` (017971f9) is unchanged and pinned by a test.
- Readings where 4.0 left room: "droplets" in a cluster are shell droplets; "nearest D sites within 6" is measured between the two droplets' contact sites to that blob; the lumen barrier is the whole `D` mask but its three bordering droplets must be shell droplets; mortar-closed is tested against the complement of `D`; the lumen persistence overlap is a fraction of the current lumen's area against a candidate at each of the two previous snapshots (100 steps apart).
- **Hold dial**: `lockAge` is an optional `TissueConfig` key (1..255), absent from `defaultConfig()`; absent means `LOCK_AGE = 8`. Mortar off is unchanged (all six baseline hashes pass).
- **Tool**: `tools/tissue.ts clusters --seeds ...` (no default seeds; 1, 2, 3 need `--gate-seeds-ok`; 41, 42, 51, 52 always refused), one process per (arm, seed), `clusters-report` for the table. Runs write `snaps.bin` (W, C1, C2, H, M every 100 steps) so questions can be asked of one run later.
- **Non-gating questions, defined before the probe run**: SAME CELLS = for a cluster at snapshot t, follow each member to its best-overlap droplet at t + lag (overlap >= 0.3 of that droplet); the cluster persists if at least two members have distinct successors inside one cluster at t + lag (lags 1,000 and 2,000 steps), and `keptMean` is the mean share of members with a successor. DIVIDES INSIDE A CLUSTER = confirmed divisions (4.0) whose parent was a cluster member at that snapshot. SigmaM/T0 is reported as a series (the ratchet).
- **Mortar dials for the probe** (`DIALS-pass3-mortar.json`): kPrecip16 300, mCap 10, hold lockAge 40, chosen on seeds 11-13 in 4 rounds of a cap of 5 (BUILD-LOG). They are a calibration, not a result.
- **By construction, not tuned toward**: criterion 6 (net merges <= 9) and 7 (mortar halves net merges). On this base the no-mortar arm alone nets 166-208 merges at 20,000 steps (about 90-105 at 12,000), so 6 cannot be met and 7 asks mortar to halve a count that mortar left unchanged. In the no-mortar arm clusters, lumens and entombed are 0 by construction (no M).
