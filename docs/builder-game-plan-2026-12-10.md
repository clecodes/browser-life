# Builder game: plan for Jar Works with Snow Line (2026-12-10)

Status: **a working plan for exploring, not a frozen design.** The owner picked the direction on
2026-12-10: the jar network (Jar Works) as the spine, with food routing (Snow Line) as what the
player builds inside each jar. The brainstorm it comes from is
`docs/builder-game-brainstorm-2026-12-10.md`.

This is a game offshoot on the Soft Roam 3D world, not a rung of the ladder. It changes no rule of
the world through probe 4.

## Intent

A row of small sealed jars, each a tank-sized Soft Roam 3D world with its own food setting. The
player never touches a creature. They lay pipes that carry lineages from one jar to another, and
inside a jar they place outlets that decide where and how deep the food snow falls. The thing to
find out, cheaply and by eye, is whether moving lineages between jars makes life that no single jar
grows, and whether moving food makes bodies visibly respond. Each probe below is about a day and
ends with something to watch.

## What the kernel allows today

Read from `packages/softroam3d-ref/src/kernel.ts` on main at 5cbe604f.

- **A jar's matter is fixed.** `restore()` refuses any state whose matter does not add up to the
  jar's configured total. So nothing can simply leave a jar. That settles the pipe design:
  **what crosses a pipe is the heredity, not the matter.** The tapped body dissolves into its own
  jar's reservoir, and the arrival is founded from the destination jar's reservoir with the same
  genes, plan and family. Each jar stays exactly conserved, with no kernel change.
- **There is no way to remove a cell.** A tap is a host edit of a snapshot between steps. Taking
  whole bodies only (every cell with the same root) leaves no dangling mother links or braces.
- **`found()` takes single founder cells** and refuses one placed too near a live cell. So an
  arrival is one cell carrying the body's plan, and an inlet in a crowded band must retry.
  Still to confirm: that `found()` behaves mid-run as it does at step 0.
- **A first outlet can also be a host edit:** move matter from the reservoir into the water at a
  chosen voxel between steps. The sum is unchanged. Still to confirm: the per-voxel bound.
- **Matter between jars, later:** an equal swap (settled food from A into B's water, the same
  amount from B's reservoir into A's) keeps both jars at their totals.

All of this is CPU twin only. The GPU twin needs readback, edit and upload, and comes later.

## Probes, in order

### 0. Phone check (ten minutes, the owner's phone)

Open the existing Soft Roam 3D page on a real phone. The renderer needs WebGPU and every speed on
record is from one M1 Max.

- **Best case:** you will see the tank run and turn under your thumb on your own phone.
- **If not:** the phone becomes a place to give orders and watch a lighter side view, and the
  renderer work moves up the list.

### 1. Moving-food watch (no new code)

The `claude/super3d` branch already has sliding feeding grounds with whole-body steering, on the
CPU twin. Run the lab from `../browser-life-super3d` and open `/softroam3d/?size=hunt&food=drift`.

- **Best case:** you will see bodies travel as whole pieces after a feeding ground as it slides.
- **If not:** Snow Line stops being about leading herds and becomes about depth and timing only.
  Jar Works is unaffected.

### 2. Two jars, one pipe (about a day)

Two tanks with different food settings on the CPU twin, one tap on a depth band in jar A, one
inlet in jar B, and a plain two-pane view. Seen seeds.

- **Best case:** you will see an arrival from jar A found a family in jar B that jar B did not
  grow itself, with both jars' residual at zero on every step.
- **Also read here:** whether bodies at different depths differ in genes or plan. The depth tap
  assumes they do and nobody has measured it.
- **If not:** if arrivals never take hold against residents, pipes feed only empty or harsh jars.
  If depth bands hold the same life, the tap selects by something else (family, the sign of the
  chase gene, or standing under a feeding ground).

### 3. One outlet you can move (about a day)

One jar, one outlet with a depth, moved by the player between steps.

- **Best case:** you will see snow that used to fall past a band get eaten there after you lower
  the outlet into it.
- **If not:** if the same carpet eats everything wherever the outlet sits, food routing is
  decoration and the game is the pipes alone.

### 4. First playable (two to three days)

Three jars as tall tubes in a portrait side view, taps and pipes by dragging, one outlet per jar,
a matter readout per jar. A dev-only lab page.

- **Best case:** you will see, on your phone, a harsh third jar come alive with a family that
  crossed two pipes you laid.

## Later, named only

- An action log (seed, config, ordered player actions) so a game replays and saves exactly.
- GPU parity for taps, inlets and outlets.
- A hosted island for time away.
- Matter as the currency for bigger jars, and the desktop layer.

## Needs the owner's yes

- Any push or pull request (given for this plan and the first probes on 2026-12-10).
- Any kernel change that would move a pin (none is planned through probe 4).
- A hosted island or any paid compute.

## Stop and look

If probes 1 and 2 both end in numbers and nothing visible, stop and bring a one-screen view of
where this stands before building further.

## First results (2026-12-10, seen seeds, CPU twin)

Probes 2, 3 and 4 are built as one dev-only lab page, `/jars/` (`?jars=two`, `?jars=outlet`,
`?jars=three`), plus two headless scripts. Probes 0 and 1 are the owner's to watch and have not
been watched yet. Nothing here has been run on a real phone, and nobody has watched the page yet
either: the readings below come from the headless numbers.

**A pipe carries heredity, not matter.** The kernel refuses any state whose matter differs from
the jar's configured total, so a jar cannot export matter. A tapped body dissolves into its own
jar's reservoir, and the arrival is founded as one cell from the destination jar's reservoir with
the same genes, plan and family. Each pipe crossed adds 100 to the family id, so descendants of
arrivals can be counted.

### Probe 2: two jars, one pipe

`deno run -A --no-lock experiments/softroam/jars.ts`, 12,000 steps, up to two bodies tapped every
100 steps from step 2,000, with a copy of jar B and no pipe as the control. Residual was zero in
every jar after every step and edit.

| Seeds (A, B) | Tap band | Bodies sent | Founded | Arrival-descended cells in B at the end |
|---|---|---|---|---|
| 3, 4 | upper half | 202 | 202 | 28 of 3,759 |
| 5, 6 | upper half | 202 | 202 | 109 of 3,698 |
| 7, 8 | bottom quarter | 110 | 110 | 0 of 3,640 |

- **Best case not met.** Arrivals linger as a small minority or die out, and jar B with the pipe
  looks like jar B alone.
- One family (the branching "bush" plan, family 5) holds most of the cells in every jar of every
  run, so jar A has little to send that jar B does not already grow.
- Depth does sort one thing: the lift gene runs from about -300 at the floor to about +400 at the
  top. Family and form mostly do not differ by depth. Only seed 5's jar A had a different family
  in its top quarter.
- On seeds 7 and 8 jar A collapsed into one body of 1,795 cells, which left almost nothing in
  the floor band to tap.

So the plan's fallback holds: pipes are for empty or harsh jars, and the tap needs something
other than depth to select by.

### Probe 3: one outlet you can move

`deno run -A --no-lock experiments/softroam/outlet.ts`, 8,000 steps, two copies of one jar. Each
starts with the tank's usual 40 patches of food (120,000) and after that its only food is the
outlet. One copy lowers the outlet from tile 26 to tile 6 at step 4,000.
Residual was zero after every step and pour.

Each cell is counted at its own height.

| At step 8,000 | Cells in the bottom quarter | Cells in the top quarter |
|---|---|---|
| Seed 9, outlet lowered | 1,065 | 969 |
| Seed 9, outlet left high | 32 | 2,944 |
| Seed 10, outlet lowered | 820 | 1,184 |
| Seed 10, outlet left high | 48 | 2,314 |

- **Best case met, slowly.** Lowering the outlet puts about 17 to 33 times as many cells in the
  bottom quarter as leaving it high, and the top quarter thins to under half. The top is still
  the fullest quarter on seed 10 after 4,000 steps. The script counts where cells are, not where
  they ate.
- About 99% of a jar's matter ends up locked in cells, so the outlet has little to pour and the
  shift happens at the pace cells die and release matter. The jar is short of free matter, not of
  routing.

### Probe 4: three jars

Three jars in a row with a pipe from each to the next, jar C starting with no life. This is less
than the plan asked for: the pipes are fixed and switched by buttons, not laid by dragging, and
only jar C has an outlet. Loaded
headless at 390 by 844 in Chromium on this Mac: about 23 steps a second with three jars, no
console errors. By step 2,738 jar C held 2,315 cells, 98% from bodies that crossed one pipe and
2% that crossed two.

- **Best case partly met.** An empty jar does come alive through a pipe. It has not been seen on
  a phone, and almost all of jar C's life crossed one pipe, not two.

### What this changes

- Pipes seed empty jars. They do not change populated ones.
- Every jar favours the same winner, so "life no single jar grows" is not met. Jars need to
  differ in what wins before a network of them is worth building.
- The outlet is a real lever, held back by how little matter is free.
- A suggested next probe, not started: a harvest step that returns matter from cells to the
  reservoir, so the outlet has something to pour and the winner has something to lose.
