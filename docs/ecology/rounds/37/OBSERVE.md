# Round 37 (`accelerator`) — Observation & Research Question

## 1. Engineering & Scientific Motivation (Arc D, Step 2 — Pillar 3: Zero-Allocation High-Throughput SoA Kernel for 300-Day Macro-Evolution)
Across Rounds 1–36, 30-day (`28,800`-tick) confirmation runs on AoS TypeScript objects ran in ~10–15 seconds per run, meaning a 300-day (`288,000`-tick) macro-evolutionary run would take ~2–3 minutes per seed (or ~1 hour for a full ensemble). To run honest 300-day paleontological radiations (Round 38 `paleo`) and a 300-day grand unified open-ended biosphere (Round 40 `gaia`) without cutting population sizes, spatial resolution, or physical fidelity, we need a **zero-allocation Structure-of-Arrays (SoA) TypedArray kernel** with **exact bit-for-bit parity** against a clean reference AoS implementation!

## 2. Core Research Question
Can we refactor the core multi-scale pelagic ecology kernel (conserved integer nutrients + sediment + sites + snow + multi-scale `1..128` gape predation + 8-bit lock-and-key venom/detox + 4-species `C0..C3` stoichiometry + exact isolated shadow pedigree) into a **zero-GC SoA TypedArray engine** (`Float64Array`/`Int32Array`/`Uint8Array` fixed-capacity pools + flat cell-linked spatial hash with zero per-tick object/array allocations) that:
1. Achieves **exact bit-for-bit parity** (`0` divergence across all physical pools, positions, velocities, masses, energies, genomes, guts, and shadow keys) against the reference AoS engine on identical seeds over `>= 4,800` ticks; AND
2. Delivers a verified **>= 5× wall-clock throughput speedup** over the AoS reference across 32 paired benchmark + 30-day confirmation runs (`seeds 3701..3708`) with zero matter or gut-capacity errors?

## 3. Hard Physical & Experimental Requirements
- **Exact bit-for-bit parity test:** Run reference AoS and SoA kernels side-by-side from identical seeds for `4,800` ticks; assert exact bitwise equality of total matter, every cell's `C0..C3` & sediment, every snow mote's coordinates/type, and every living body's `(id, x, y, z, vx, vy, vz, mass, energy, gutLen, genome, shadow)`.
- **Zero-allocation hot path:** Fixed-capacity typed arrays (`MAX_BODIES`, `MAX_SNOW`, `MAX_GUT_PER_BODY`, flat `head`/`next` linked-list spatial grid), zero `.push()`, `.filter()`, `.map()`, or temporary object literals inside `step()`.
- **Pre-registered 4 arms (`32` runs, seeds `3701..3708`, 30 days = `28,800` ticks, plus parity & throughput benchmark):**
  1. `soa_evolve` (zero-allocation SoA TypedArray engine, full evolution)
  2. `aos_reference` (reference AoS engine, identical seed & rules — verifies exact bit-for-bit parity & wall-clock speedup!)
  3. `soa_high_pop` (SoA engine at 2× carrying capacity / 2× initial matter — verifies scaling throughput where AoS stalls!)
  4. `soa_stasis` (SoA engine with post-burn-in mutation frozen — validates stasis parity for R38/R40)
