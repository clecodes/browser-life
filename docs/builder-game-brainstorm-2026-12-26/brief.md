# Council brief, round 2: a builder game on Soft Roam 3D

You are one of three independent council members (different models, same brief). Work alone; start no subagents.

## Hard limits

- READ-ONLY on every repository and worktree. Do not edit, create, move or delete any file anywhere except the single answer file named at the bottom.
- No git or jj commands that write (no commit, bookmark, branch, stash, checkout, worktree). No pushes. No GPU runs, no long simulations, no dev servers, no package installs. Short reads of code and docs only.
- Web lookups are fine if you have them; mark anything you did not check as unverified.

## The ask (the owner's words, 2026-12-26)

"I want to brainstorm ways to build a mobile first, but with desktop expansion gain based upon the soft roam 3-D version in this repo, that is mine. In particular, I am thinking of across between the factorio building game and the soft roam 3d. Let's come up with 5 distinct directions to go here."

Read "Factorio" as a genre reference: automation, logistics, throughput, bottlenecks, a base that grows and that you keep optimising. Borrow mechanics of that genre. Do not copy that game's names, items, art, tech tree or look; the result must be its own game. "Mobile first, desktop expansion" means the phone is the primary product (portrait, one thumb, short sessions) and desktop adds depth, not a different game.

## This is round 2: you must find NEW ground

The same question went to a council on 2026-12-10. Read its outputs first:
- `docs/builder-game-brainstorm-2026-12-10.md` (the merged five, the owner's decisions)
- `docs/builder-game-brainstorm-2026-12-10/answer-*.md` (the three full answers)
- `docs/builder-game-plan-2026-12-10.md` (the plan for the owner's pick, and the probe results at the bottom: read them closely)

The old five were: **Jar Works** (pipes move lineages between sealed jars), **Snow Line** (route and time food snow inside a jar), **Waterworks** (baffles, currents, water layers), **Tithe** (harvest life as currency), **Living Span** (sockets life must bridge to close a circuit). Control circuits (Governor, Tide Logic) were rejected. The owner picked Jar Works + Snow Line.

The owner chose "fresh five, new ground": your five directions must each differ from all five old ones in where the player's hand sits and in the core loop. A direction that is an old one renamed does not count. You may borrow a mechanic from an old one as a part, and you may argue at the end that an old direction deserves a comeback, but not as one of your five.

What the probes taught (from the plan doc; verify):
- A pipe can carry heredity, not matter: `restore()` refuses a state whose matter differs from the jar's configured total. Each jar is exactly conserved.
- Arrivals do not take hold in populated jars. Pipes only seed empty or harsh jars.
- One family (the branching "bush" plan) wins every jar on seen seeds. A later probe found **engulf** is what makes bush win: engulf off, the "cross" family wins with ~1,500 tiny bodies; kinds on gives ~500 bodies of ~5, mixed families. Food rate, life, flow and cost did not change the winner. Outlet depth moves the lift gene.
- About 99% of a jar's matter ends up locked in cells, so routing food has little to route; change happens at the pace cells die. A "harvest step returning matter to the reservoir" was suggested, never built.
- Depth sorts the lift gene but not family or body form.
- Three jars ran at ~23 steps/s headless at phone resolution on a Mac. Nothing has run on a real phone.
- The owner has not watched the `/jars/` page.

Use these: a strong round-2 direction should either exploit something that worked (empty jars do come alive; outlet depth moves a gene; engulf decides the winner) or fix something that failed (one winner everywhere; matter locked in cells; nothing to export) by design.

## What Soft Roam 3D is (read the sources, do not trust this summary)

The repo snapshot (main at c093de25) is your working directory.

Read at least:
- `docs/softroam-2026-11-25/CONTRACT-3D.md` (the rules), `NOTE-6.md`, `NOTE-3D.md`, `HUNTER-PANEL.md`
- `packages/softroam3d-ref/src/kernel.ts` (CPU reference; skim the config type and step stages), `presets.ts`, `plans.ts`
- `apps/lab/softroam3d/index.html` and `apps/lab/src/softroam3d/page.ts` (today's page and its controls)
- `apps/lab/src/jars/` and `experiments/softroam/jars.ts`, `outlet.ts` (the round-1 probes)

Facts I believe are true (verify, and say what is wrong):
- A 3D water column. Cells are spheres joined by bonds into soft bodies that grow by an inherited growth plan, move as a piece, eat food that falls as snow, divide, wear out and die. Matter is conserved exactly. Nothing declares an organism.
- All integer arithmetic; CPU reference and WebGPU twin match bit for bit, pinned by golden digests. Any new rule must be an optional config key that leaves existing digests untouched, implemented in both twins, or be CPU-only at first.
- Worlds: tank 128x128x32 (cap 8,192 cells) up to cube512 (cap 131,072).
- Levers on main: kinds of cell, engulf, shelter, feeding grounds, drifting feeding grounds (`groundsDrift`), steer, scent, buoyancy genes, mutating growth plans, and (merged since round 1) hunters with sight on the hunt stack.
- Every page control restarts the run from step 0; there is no logged player-action path yet.

## What the owner has said (weigh this heavily)

- Destination: "creatures you can watch that reproduce and evolve on their own into things nobody scripted (what Spore promised), in worlds that can run for a long time and be shared." Disappointed by Spore; loved cellular automata for 40 years. Interested in games, collaborative spaces, long-running shared evolving worlds.
- Repeated verdict on failed worlds: "pretty static". One winning family that stops changing is dull.
- They judge by watching. A direction must give something to watch on day one.
- Nothing is declared: the creatures are not designed, they evolve. The player designing creatures is the Spore trap; the player only watching is not a game. Take a position on where the hand sits.

## What to deliver

Five DISTINCT directions, each new against round 1. For each:

1. Name and one-sentence pitch.
2. Where the hand sits, and the one-line reason it is not any of the old five.
3. What the player places or builds, what evolves on its own, and what the "factory" produces (the thing whose throughput you optimise).
4. The core loop, 4 to 6 steps, and the bottleneck/optimisation puzzle. How the base grows over weeks.
5. A two-minute phone session, concretely (one thumb, portrait, what you tap). Then what desktop adds.
6. Away-from-phone time, given a deterministic sim that can be replayed or fast-forwarded.
7. How it fights "one family wins and it goes static" by its design, citing the probe results.
8. Kernel cost: existing levers used; new optional rule keys (name them, what each does, CPU-only first or not); engine work versus game-layer work.
9. Best-case sentence: "If this works completely, you will see ___." If the blank is a number on a dial we wrote, the direction is weak; say so.
10. Biggest risk, and the cheapest first thing to build and watch (one to three days), with what you would look for.
11. An ASCII sketch of the phone screen, and an ASCII loop/flow diagram.

Then:
- Mark your top two and say why; say which of your five you would NOT build and why.
- Compare your top pick against Jar Works + Snow Line honestly: should the owner switch, combine, or stay?
- One paragraph on phone feasibility (what you checked vs recall).
- Anything in this brief you found to be wrong.

Be concrete and opinionated. Plain language. No padding.

## Where to write

Write your full answer as Markdown to exactly this file, and nothing else anywhere:
`docs/builder-game-brainstorm-2026-12-26/answer-__NAME__.md`

End your final message with a five-line summary: your five direction names and your top two.
