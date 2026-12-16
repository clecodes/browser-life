# Round 37 (`accelerator`) — Pre-Registered Plan

## 1. Mechanism (`apps/lab/src/accelerator/model.ts`)
Implements TWO bit-for-bit equivalent engines of the unified multi-scale conserved ecology (`C0..C3` stoichiometry + multi-scale `1..128` gape predation + 8-bit lock-and-key venom/detox + isolated shadow pedigree):
1. **`aos_reference`:** Idiomatic TypeScript AoS engine (objects per body/mote/gut item, dynamic arrays per voxel in photons/uptake, per-tick `nextState` objects) frozen as the ground-truth reference.
2. **`soa_evolve` (Zero-Allocation SoA TypedArray Engine):**
   - Pre-allocated flat pools (`MAX_BODIES = 1024`, `MAX_SNOW = 8192`, `MAX_GUT = 64` per body, `MAX_EM = 16384`), flat `Float64Array`/`Int32Array`/`Uint8Array` columns for all body physics, cached geometry, genome, shadow, and fixed-stride gut ring buffers (`gutHead`, `gutLen`, `gutE`, `gutRef`, `gutTp`).
   - Pre-allocated flat scratch buffers for `cellBodies` linked list (inserted `n-1 -> 0` so traversal order is strictly ascending `0..n-1`!), `apportionIntegers` weights/remainders/shares, `nextState` typed arrays, and newborn staging — **zero object/array allocations inside `step()`!**
   - Explicit hard-capacity bounds check BEFORE every write (aborting explicitly if `bodyCount >= MAX_BODIES`, `snowCount >= MAX_SNOW`, or `gutLen >= MAX_GUT`; tested at `limit-1`, `limit`, and `limit+1`!).
   - Exact expression-order preservation so floating-point bits (`BigUint64Array` view / `Object.is`) match `aos_reference` bit-for-bit on EVERY tick!

## 2. Verification & Serialized Paired Benchmark Protocol (`seeds 3701..3708`)
- **Bit-for-Bit Parity Gate:**
  - Unit test verifies exact bitwise parity on **every tick `0..4,800`** (plus planted-order-bug detection and `limit+1` capacity-abort test).
  - Confirmation script verifies exact bitwise state parity at **`28,800` ticks** on all 8 unseen seeds `3701..3708` (`soa_evolve` vs `aos_reference`), plus 4,800-tick parity for `soa_high_pop` (2× initial matter & founders) and `soa_stasis` (post-Day-8 frozen mutation).
- **Serialized Paired AB/BA Wall-Clock Benchmark:**
  - Runs **one single-threaded process at a time** (zero concurrent workers during timing!), warming both kernels equally on training seed `3700`, then running alternating `AB`/`BA` (`aos_reference` vs `soa_evolve`) 30-day (`28,800`-tick) runs on `seeds 3701..3708`!
  - Reports per-seed `ms_aos`, `ms_soa`, paired speedup ratio `ms_aos / ms_soa`, geometric mean speedup, 95% bootstrap CI, and `soa_high_pop` body-ticks/sec!
  - **Honest verdict rule:** `PASS` iff `0` parity mismatches AND 95% CI lower bound `>= 5.0×`; `PARITY-ONLY` iff `0` parity mismatches with speedup `< 5.0×`; `FAIL` on any parity, conservation, or capacity error!
