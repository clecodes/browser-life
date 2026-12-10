# Council brief: a builder game on Soft Roam 3D

You are one of three independent council members (different models, same brief). Work alone; start no subagents.

## Hard limits

- READ-ONLY on every repository and worktree. Do not edit, create, move or delete any file anywhere except the single answer file named at the bottom.
- No git or jj commands that write (no commit, bookmark, branch, stash, checkout, worktree). No pushes. No GPU runs, no long simulations, no dev servers, no package installs.
- Web lookups are fine if you have them; mark anything you did not check as unverified.

## The ask (the owner's words)

"I want to brainstorm ways to build a mobile first, but with desktop expansion game based upon the soft roam 3-D version in this repo, that is mine. In particular, I am thinking of a cross between the factorio building game and the soft roam 3d. Let's come up with 5 distinct directions to go here."

Read "Factorio" as a genre reference: automation, logistics, throughput, bottlenecks, a base that grows and that you keep optimising. Borrow mechanics of that genre. Do not copy that game's names, items, art, tech tree or look; the result must be its own game.

## What Soft Roam 3D is (read the sources, do not trust this summary)

A read-only snapshot of the main branch is at:
``

Read at least:
- `docs/softroam-2026-11-25/CONTRACT-3D.md` (the rules; sections 2, 4 and 9 especially), `NOTE-6.md` (public write-up), `NOTE-3D.md`
- `packages/softroam3d-ref/src/kernel.ts` (CPU reference, 3k lines; skim the config type and the step stages), `presets.ts`, `plans.ts`
- `apps/lab/softroam3d/index.html` and `apps/lab/src/softroam3d/page.ts` (today's page and its controls)
- `docs/evolution-game-brainstorm-2026-10-16.md` and `docs/shared-garden-brainstorm-2026-10-09.md` (earlier game brainstorms for the older 2D worlds, and what was decided there). Do not re-propose those as they stand.

Facts I believe are true (verify):
- A 3D water column. Cells are spheres joined by bonds into soft bodies that grow by an inherited growth plan, move as a piece, eat food that falls as "snow" and collects in the water and on the floor, divide, wear out and die. Matter is conserved exactly. Nothing declares an organism; bodies are inferred from bonds.
- All integer arithmetic. A CPU reference and a WebGPU (WGSL) twin that match bit for bit, pinned by golden digests. The page can run either (GPU compute, or a CPU worker).
- Named worlds: tank 128x128x32 (cap 8,192 cells), cube128, cube256, cube512 (cap 131,072). That ladder looks like a natural phone-to-desktop axis.
- Levers that exist on main today: kinds of cell (shells and mouths), "engulf" (a body twice another's size drains it), "shelter" (covered cells wear slower), feeding grounds (snow falls on a few columns that move), steer (a body chases food as one piece), seed, world size, scent, buoyancy genes, growth plans that mutate.
- Off main, CPU only (branch `claude/super3d`, not in the snapshot): hunters with sight, predator/prey swings on seen seeds.
- Any new rule must be an optional config key that leaves existing digests untouched, implemented in both twins, or be CPU-only.

## What the owner has said over three months (weigh this heavily)

- Destination: "creatures you can watch that reproduce and evolve on their own into things nobody scripted (what Spore promised), in worlds that can run for a long time and be shared." They are "disappointed by the game Spore" and have loved cellular automata for 40 years. Interested in "games/collaborative spaces/long-running online shared evolving worlds".
- Repeated verdict on worlds that failed: "pretty static". Things that settle into one winning family and stop changing are dull to them.
- They judge by watching. A direction must give something to watch on day one.
- Known weaknesses of this world, measured: one founder family tends to win a run; bodies shrink to single cells in thin worlds unless size pays (engulf, shelter, feeding grounds fixed that on one seed); whether bodies visibly move was never measured; results are on seen seeds only.

## The core tension you must take a position on

In a factory game the player builds the machines. In this project nothing is declared: the creatures are not designed, they evolve. So where does the player's hand sit? Possible answers include: the player builds the non-living world (flows, walls, light, food logistics) and life fills it; the player builds selection (what gets harvested, what gets exported); the living things are the machines and the player only routes between them; the player is a logistics network between many jars. Find your own. A direction where the player just designs creatures is the Spore trap; a direction where the player only watches is not a game.

## What to deliver

Five DISTINCT directions. Distinct means they differ in where the player's hand sits and what the core loop is, not five variations of one idea. For each:

1. Name and one-sentence pitch.
2. What the player places or builds, what evolves on its own, and what the "factory" produces (the thing whose throughput you optimise).
3. The core loop, as 4 to 6 steps, and what the bottleneck/optimisation puzzle is.
4. A two-minute phone session, concretely (one thumb, portrait, what you tap). Then what desktop adds (bigger world, more panes, blueprints, analysis, multi-jar, whatever fits).
5. Away-from-phone time: what happens while the app is closed, given a deterministic sim that can be replayed or fast-forwarded.
6. Kernel cost: which existing levers it uses, and which new optional rule keys it needs (name them, say roughly what each does, and whether it could be CPU-only at first). Say what is engine work versus game-layer work outside the kernel.
7. Best-case sentence: "If this works completely, you will see ___." If the blank is a number on a dial we wrote, the direction is weak; say so.
8. Biggest risk, and how it fails toward "pretty static".
9. The cheapest first thing to build and watch (one to three days), and what you would look for.
10. An ASCII sketch of the phone screen, and an ASCII loop/flow diagram.

Then:
- Mark your top two and say why, and say which one you would NOT build and why.
- One paragraph on phone feasibility: WebGPU compute on phones, frame rate at tank size, battery, CPU-worker fallback. Say what you checked and what is recall.
- Anything in the brief or my summary you found to be wrong.

Be concrete and opinionated. Plain language. No padding.

## Where to write

Write your full answer as Markdown to exactly this file, and nothing else anywhere:
`docs/builder-game-brainstorm-2026-12-10/ANSWER-__NAME__.md`

End your final message with a five-line summary: your five direction names and your top two.
