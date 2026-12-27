# First looks, 24 December 2026: the builder's brief

You are building ONE of ten ideas to "first phase done". Your idea's key is in your task. Its spec is in
[slate.json](slate.json) under that key: `spec` is the council's text, `mergeNote` is the parent session's guidance and
wins where the two differ. Read both before anything else.

## Why this exists

The owner asked for totally new directions for emergent evolution that can be demonstrated and watched, and was
disappointed by yesterday's rounds. Those rounds failed in three ways worth knowing:

- Short screens scored ideas at zero and they were dropped. One change scored 1 of 4 in short runs and 3 of 4 at full
  length. So here nothing is dropped: an idea that fails still finishes, with its film and the reason.
- The films needed painted colours and captions, and the owner said "there was a LOT going on -- lots of seeming noise
  -- hard to tell". So the evolved thing must be the thing on screen, readable in a plain picture.
- When a world failed nobody could say which half failed. So two cheap assays run before any evolved run: can selection
  see a good variant if we plant one, and can copying reach one from the founder.

The destination (AGENTS.md): creatures you can watch that reproduce and evolve on their own into things nobody
scripted. This is a first look on seen seeds. It confirms nothing.

## Hard limits

- Work only in your own places: `apps/lab/src/<key>/`, `apps/lab/<key>/`, `apps/lab/test/<key>*.test.ts`,
  `experiments/<key>/`, `docs/<key>-2026-12-24/`, `runs/ideas-2026-12-24/<key>/`. Nine other builders are working in
  this same checkout right now. Never touch their folders, and expect to see their half-written files.
- Never edit: `vite.config.ts` files, `tsconfig.json`, `vitest.config.ts`, `deno.json`, `package.json`, lock files,
  anything under `packages/`, any pinned hash, any other world's folder, any other worktree. No new dependencies.
  (`longshot` and `tape` have one stated exception each, in their mergeNote.)
- No `git` or `jj` command that changes anything. No commits, no branches, no pushes.
- No `ssh`, `scp` or `rsync`. The Work Mac is reached only through the queue below.
- No heredocs in the shell (`<<EOF` fails in sandboxes here). Create files with your file tool.
- This Mac is busy. Nothing longer than about 60 seconds of simulation runs here. Long runs go to the Work Mac.
- Do not start sub-agents. Do the work yourself. The one outside call is the Codex review in step E.
- Do not add rules to rescue the idea. The spec may name one "first repair"; you may use that one, and must say so.

## Where things go

| What | Where |
|---|---|
| Kernel (the rules) | `apps/lab/src/<key>/kernel.ts` |
| Drawing and page code | `apps/lab/src/<key>/draw.ts`, `page.ts` |
| Dev-only page | `apps/lab/<key>/index.html` (with `<meta name="robots" content="noindex">`, not added to any build list) |
| Tests | `apps/lab/test/<key>.test.ts` |
| Tools | `experiments/<key>/` : `mutants.ts`, `plant.ts`, `screen.ts`, `look.ts`, `film.mjs` |
| Run data (not in git) | `runs/ideas-2026-12-24/<key>/` |
| Note and stills (in git) | `docs/<key>-2026-12-24/NOTE.md`, up to four PNG stills of at most 300 KB each |

A worked example of this layout, to read and not to edit, is yesterday's Crawl world in another worktree:
`<worktree of branch t3/crawlers>/` under `apps/lab/src/crawl/`,
`apps/lab/crawl/`, `experiments/crawl/` (its `film.mjs` shows how a film is made with vite, Chrome and ffmpeg) and
`docs/crawl-2026-12-23/NOTE.md` (the note to model yours on).

## The kernel

- Deterministic. Whole numbers only in the state (floats are fine in drawing). Every random draw is a hash of
  (seed, step, place, channel), or a seeded generator used in a fixed order. Same seed and settings give the same
  history on any machine.
- Whatever the spec says is conserved is conserved exactly. `census()` returns the totals and a `residual` that is 0.
- One settings object with defaults. The knock-out control is one setting, and it changes only what the spec says.
- `snapshot()` and `restore()` that round-trip exactly, so a film can start from a state saved on the Work Mac.
- A `digest()` of the full state, for tests and for the skeptic.
- Small. A few hundred lines. No GPU.

## The order of work

**A. Kernel and tests.** Tests must show: the residual is 0 at every step for 2,000 steps on three seeds; the same seed
gives the same digest and a different seed a different one; snapshot then restore then run equals run; the control
setting exists and the default run is unchanged by its presence. Keep the test file under 20 seconds.

**B. Page.** A plain live view: the world, a seed box, a pause button, a control toggle, the step count. No captions on
the picture, no colour that stands for a lineage or a label. Colour may show a material that is really in the world.

**C. Tools** (Deno, except the film):
- `mutants.ts`: scan the founder's nearest variants. How many change what can be seen, how many still work?
- `plant.ts`: plant a hand-made variant that should win at about 5% among founders. Does it spread? Use seeds 5 and 6.
- `screen.ts`: a short liveness screen over settings, on seeds 5 and 6 ONLY. Alive means not extinct, not frozen, and
  still turning over at the end. It does not judge the effect. Print how many settings were tried.
- `look.ts <seed> <steps> [--control] [settings as JSON]`: one full run. Writes
  `runs/ideas-2026-12-24/<key>/seed-<n>.json` (or `control-seed-<n>.json`): the settings, a time series of the few
  readouts that carry the claim (about 50 points), the final digest, and snapshots at about six evenly spaced steps
  (each under 5 MB). Throw if the residual is ever not 0.
- `film.mjs`: a plain film of at most 60 seconds from saved snapshots, plus stills. No captions, no painted labels.

`longshot` and `tape` have no mutants or plant assays; their checks are in their mergeNote.

**D. Smoke run here.** Every tool runs for a few seconds without error. Nothing more on this Mac.

**E. Review before any long run.** Ask Codex Sol 6.2 at High effort to review the kernel's accounting, read-only:

```
codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only -C <repo root> - < runs/ideas-2026-12-24/<key>/review-prompt.md > runs/ideas-2026-12-24/<key>/review.txt
```

The prompt (write it with your file tool) names your kernel and test files and asks for: any way matter or the
conserved count can be created or lost; any way the control changes more than it claims; any random draw that is not
reproducible; any place the readout in `look.ts` could show the effect when it is absent. Fix what it finds, re-run the
tests, and list the findings in the note. If Codex cannot be reached after two tries, say so in your report and go on.

**F. The Work Mac, through the queue.** In this order, and do not skip the first:
1. `assays`: `mutants.ts` and `plant.ts`.
2. `screen`: the liveness screen on seeds 5 and 6. Pick ONE setting from it. Record how many you tried.
3. `full`: seeds 1 to 4 at full length with that setting, four processes side by side.
4. `control`: the knock-out on seeds 1 to 4, same length.
Never tune on seeds 1 to 4. If you change the kernel after step 3, run steps 3 and 4 again and say so in the note.
Full length means long enough for the effect to have its chance; aim for at most 20 minutes per seed on one core
(the Work Mac does roughly 200 million simple integer operations a second per core).

**G. Film and stills**, made here from the saved snapshots. Look at the stills yourself before you describe them.

Also make a **blind sheet** (added 08:20 on the day, sent to every builder as a message): eight pictures a viewer can
try to sort with no labels. `runs/ideas-2026-12-24/<key>/blind/run-1.png` to `run-4.png` are the END of the full runs
on seeds 1 to 4, and `control-1.png` to `control-4.png` the end of the control runs. Same drawing code, same size
(about 800 pixels wide, under 400 KB each), same zoom rule, no text, no border, no legend, nothing that says which is
which. Where the effect lives in motion, a picture may be a strip of four to six frames or a picture with trails, if
both sets are made the same way. The parent shuffles them and asks a viewer who knows nothing to sort them.

**H. The note**, `docs/<key>-2026-12-24/NOTE.md`, in the shape of the Crawl note:
- the date, one line saying this is a first look on seen seeds and that nobody but an agent has watched it;
- **If this works completely, you will see** ... (from the spec);
- the world in one short paragraph, saying what is declared and what is not;
- the two assays and what they say;
- **What happened**: one table, seeds 1 to 4, the readout that carries the claim, and the control beside it;
- **Is it real?** what the control did;
- **What was wrong on the way**: the review's findings, any rerun, the one repair if used, how many settings were tried;
- **Not shown**: fresh seeds, and whatever else is not shown;
- **See it**: the page path, the tools, where the film is.

Write it in plain English: short sentences, no jargon you do not define, no em dashes, no bold claims. If the idea
failed, say so in the first paragraph and say which half failed: selection could not see a planted variant, or copying
could not reach one, or the world was never alive.

## The queue to the Work Mac

Two ideas' jobs run there at a time, at low priority. You never talk to that machine yourself.

```
runs/_wm/submit <key> <name> <minutes> <script-file> ["extra paths"]     prints a job id
runs/_wm/wait <job-id> [max-minutes]                                      returns when the results are back here
```

- `<name>`: lower-case letters and digits, such as `assays`, `screen`, `full`, `control`.
- `<script-file>`: a plain bash script that you write with your file tool into `runs/ideas-2026-12-24/<key>/`. It runs
  from the repo root on the Work Mac with `deno`, `node` and `ffmpeg` on PATH. Example line:
  `for s in 1 2 3 4; do deno run -A --no-lock experiments/<key>/look.ts $s 2000000 > runs/ideas-2026-12-24/<key>/full-$s.log 2>&1 & done; wait`
- At most 4 processes at once inside a job. Ask for the minutes you need (the limit stops the job; at most 90).
- Before a job starts, your `apps/lab/src/<key>`, `apps/lab/<key>` and `experiments/<key>` are copied over. Everything
  the job writes under `runs/ideas-2026-12-24/<key>/` is copied back when it ends. Keep that folder under 200 MB.
- A job can wait in the queue. Run `runs/_wm/wait` as a background command with a long timeout and do other work
  (the page, the film tool, the note's skeleton) until it reports. Do not submit more than one job at a time.
- Plan on about five jobs. If a sixth or seventh is needed because something broke, say why in the note.
- `runs/_wm/queue` shows what is running and waiting there. If `runs/_wm/wait` gives up (exit code 124) the job is
  still queued or running: run `wait` again with the same id. Never submit again a job that has not reported.

## Gates, with the exact commands

```
PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH pnpm vitest run apps/lab/test/<key>.test.ts
PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH npx tsc -p runs/ideas-2026-12-24/<key>/tsconfig.json
deno check --no-lock experiments/<key>/look.ts experiments/<key>/screen.ts
deno run -A --no-lock experiments/<key>/look.ts 1 <a few thousand steps>
```

Homebrew's node is broken on this Mac; always put the nvm path first as shown. The type check config is already
written for you and covers only your files. Do not run `pnpm typecheck`, `pnpm test` or `bin/verify`: with ten worlds
half-written they fail for reasons that are not yours. The parent runs them once at the end.

To look at your page, use your own port (in slate.json as `devPort`):
`cd apps/lab && PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH npx vite --port <devPort> --strictPort`, check it,
then stop the server. Do not leave it running.

## Your final message

Plain text, in this order:
1. `STATUS:` one of `first-phase-done`, `failed-but-finished` (ran everything, the effect is not there),
   `blocked` (say on what).
2. The table from the note (seeds 1 to 4 and the control).
3. The two assays in one line each.
4. Settings tried in the screen; whether steps 3 and 4 were rerun; the review's findings in one line each.
5. Paths: note, film, stills, page, raw run files.
6. Anything the parent must do (for example a file outside your folders that needs a line).
