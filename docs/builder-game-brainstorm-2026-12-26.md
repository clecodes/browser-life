# A builder game on Soft Roam 3D: brainstorm round 2 (2026-12-26)

Status: **exploratory, a brainstorm and not a plan.** Nothing was built or run, and no rule, checkpoint format or golden pin changes. Round 1 (`docs/builder-game-brainstorm-2026-12-10.md`) gave Jar Works, Snow Line, Waterworks, Tithe and Living Span; the owner picked Jar Works + Snow Line and probes 2–4 followed (`docs/builder-game-plan-2026-12-10.md`). For this round the owner asked for "fresh five, new ground": every direction had to differ from the round-1 five in where the player's hand sits, and the council read the probe results first. Fable 5.2, Codex Sol 6.2 High and Antigravity (Gemini Neon) each read main at c093de25 and worked alone.

- The page with the diagrams: `docs/builder-game-brainstorm-2026-12-26.html`
- The brief, the three full answers and the script that draws the page: `docs/builder-game-brainstorm-2026-12-26/`

## The five directions

| # | Direction | Where the hand sits | Council | Engine change |
|---|---|---|---|---|
| 1 | **Lawfield** | On the law, by place: zones where one body may or may not take from another (refuge, size pays, hunters) | Codex top pick (Refuge Yard), Antigravity top pick (Lawfield), Fable 3rd (Preserve) | One optional per-voxel mask read by touch/sight; CPU first |
| 2 | **Fallow** | On empty space: where and when part of a living jar is cleared; the product is regrowth | Fable 2nd (Fallow), Antigravity 2nd (Burnline); Codex's Return Works was its "would not build" | None at first (edit between steps) |
| 3 | **Starter** | On what carries over: a pinch of bodies into a fresh empty jar, batch after batch | Fable top pick (Starter), Antigravity 4th (Brothworks) | None |
| 4 | **Treadle Mill** | On machines in the water: paddles bodies push, lanes they block | Codex 4th (+ Sounding Line); Antigravity's Biomill was its "would not build" | None to one CPU key |
| 5 | **Field Station** | On instruments and history: cameras, and which of four futures continues | Codex 2nd (Field Station); Fable's Forking Paths, "not as a game, keep as the save system" | None |

Folded in: Chamberlock (Antigravity, doors in one tank) as a Lawfield cousin; Cuttings (Fable, blades that cut bonds) as a Fallow tool.

## Recommendation

**Lawfield as the spine, Fallow as a tool inside it.** All three models proposed rules that differ by place on their own, and two made it their top pick. It acts on the lever the probes found changes the winner (who may eat whom), not on food, which did not. Fallow goes at the other measured failure: about 99% of matter locked in cells.

1. Ten minutes: open `/jars/?jars=three` on a real phone (still undone; all three flagged it).
2. Day one, no kernel change: Fallow half-clear watch (clear half a tank at step 6,000, log family shares, body size and births per half; go if another family or bodies under half the size lead regrowth on 2 of 3 seeds).
3. Days two and three: Lawfield mask on the CPU twin. Either the hunter panel's six seeds with a third of the tank as refuge (pass: repeated swings on more than the recorded 0 of 6), or a tank split engulf / hunters (look for different body forms holding each side).

Versus Jar Works + Snow Line: all three say switch the spine and keep the code (the `/jars/` page, live worker, tap, inlet, outlet).

## What the council agreed on

- **The phone is the CPU twin with a flat side view** (the `/jars/` page already draws without WebGPU); the WebGPU 3D view is the desktop gain. Desktop also runs the phone's queue.
- **One shared piece every direction needs:** a save of seed, recipe and (step, action) list.
- **Treadle Mill is the weakest:** it gives life no reason to diversify.

## Corrections the council made to the brief

- The "engulf decides the winner" numbers (cross ~1,500 tiny bodies; kinds ~500 bodies of ~5) are in no committed file; only `experiments/softroam/winners.ts` is.
- The hunter keys and `corpseOut` are CPU only; the hunter panel recorded repeated swings on 0 of 6 seeds.
- `/jars/` already takes live actions; the log and the save are what is missing.
- "Outlet depth moves the lift gene" joins two results (probe 3 counted positions; the lift reading is probe 2's).
- Whole-body steering is the optional `steer` key.
- Probe 4's empty jar was fed arrivals throughout; a jar founded once from a few evolved bodies is untested (Starter depends on it).

## Decisions for the owner

- Lawfield as the spine, or Starter (closest to a real production line, no kernel change)?
- May the Fallow and Lawfield watches run (CPU, local, seen seeds)?
- Is a per-voxel law mask in the CPU reference acceptable as a first kernel change (optional key, pins untouched)?

## First watches (2026-12-26, seen seeds, CPU reference, headless)

Scripts: `experiments/softroam/fallow.ts`, `lawfield.ts`, `halves.ts`. The refuge is a new optional host mask on the CPU world (`Roam3dWorld.refuge`, null by default, not in the config, snapshot or digest); softroam3d-ref tests 249/249 pass. Outputs in the main checkout under `runs/builder-watches-2026-12-26/`. Matter residual 0 throughout. Nobody has watched any of this on screen yet.

**Fallow: NO by the fixed rule (1 of 3 seeds, the rule needed 2).** Rich jar, left half cleared at step 6,000, untouched copy alongside.
- Seed 3: GO. The cleared half regrew as bodies of mean 3.8 against 131 in the control, and family 3 took 46% at step 7,000 and still 36% at 9,000, where the control half stayed 100% bush (family 5).
- Seeds 4 and 5: the bush family refilled the gap (85 to 91%), bodies of 12 to 24 against 19 to 27 in the control.

**Lawfield, engulf tank: two forms by place on 3 of 3 seeds at step 8,000, 2 of 3 at 12,000.** Left half a refuge from step 0.
- Refuge side: small bodies (mean 3 to 4) and mixed families (family 3 leading or near it: 53/29, 48/41 at 12,000 on seeds 3 and 4).
- Open side, and both halves of the control: the bush family at 74 to 100%, bodies of 8 to 220.
- Seed 5: the refuge held a mix to step 8,000; by 12,000 bush had taken it too (78%, mean 8.6).

**Lawfield, hunter panel: NO.** Full arm, left third a refuge, six panel seeds, 24,000 steps: coexistence 6 of 6, repeated swings 0 of 6, total pairs 1 (the recorded full arm had 7). A refuge made the chase steadier, not livelier.

So far: a refuge in the engulf tank does what the council hoped (it keeps two ways of living side by side), a refuge in the hunter tank does not, and clearing works on one seed of three.

**On screen (2026-12-27).** `/jars/?jars=refuge` (dev lab) runs the rich jar on seed 3 twice, side by side with no pipe. The top copy has a refuge left of an edge you drag; the bottom copy has none. The page reproduces the headless split: at step 3,900 the refuge jar holds 943 bodies against the control's 79. On the feeding ground by the left wall it shows a swarm of small mixed-family bodies where the control has one grey bush. Matter is conserved in both jars. A 24,000-step headless run of seed 5 is writing to `runs/builder-watches-2026-12-26/engulf-5-long.txt`, to see whether bush always takes the refuge in the end.

**Seed 5 to step 24,000.** The bush family leads the refuge from step 10,000 (59 to 78%) but never takes it over. Families 3 and 4 hold the remaining 30 to 40% to the end, in bodies of mean 4 to 6 cells. The open side is 94 to 99% bush with bodies of mean 16 to 67, and the control has been 100% bush in both halves since step 12,000. So on this seed the refuge does not keep the bush out, but it does keep other families alive; without it they are gone.
