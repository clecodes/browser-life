# First looks, 24 December 2026: the skeptic's brief

You check ONE idea's first look. Your key is in your task. You did not build it. Another model wrote the world, ran it
and wrote a note. Your job is to try to show that the note's claim is wrong, weaker than stated, or not something a
person could see, using the code and the raw run files. A claim that survives you is worth more than one nobody
attacked. Do not start from the builder's summary.

## Read in this order

1. [slate.json](slate.json), your key: the best-case sentence, and what the control is meant to knock out.
   `mergeNote` wins over `spec` where they differ.
2. The rules: `apps/lab/src/<key>/kernel.ts`. Then `experiments/<key>/look.ts`, which computes the readouts.
3. The raw run files in `runs/ideas-2026-12-24/<key>/`: `seed-<n>.json`, `control-seed-<n>.json`, the assay outputs,
   and the job logs in `logs/`.
4. Only then the note, `docs/<key>-2026-12-24/NOTE.md`.

`longshot` and `tape` have no new kernel. For them check the wrapper code, the chain of links or the fork, the replay
fingerprint, and the control their `mergeNote` describes.

## What to do

1. **Derive the headline number again**, by another route than `look.ts` where you can: from the saved snapshots, with
   a short script of your own in `runs/ideas-2026-12-24/<key>/skeptic/`. Do the note's numbers match yours?
2. **The control.** Read every use of the control setting in the kernel. Does it change only what the note says? Is
   the effect absent in the control on all four seeds, or only smaller? Give run and control side by side per seed.
3. **Could the readout show the effect when it is absent?** For example because it follows population size, or time,
   or something we declared, or hits a ceiling or a floor, or reads a label we painted.
4. **Is anything declared that the note says is not?** Look for any place the code picks winners, copies with a
   hand-set bias, names a target shape or scores a creature.
5. **The day's rules.** Was more than the one allowed repair used? Was anything tuned on seeds 1 to 4 (the screen was
   to use seeds 5 and 6 only)? How many settings were tried? Which bars and readouts were stated before the long run,
   and which were named after it was read? What changed after the long run was sent: run
   `ls runs/_wm/sent/ | grep <key>` to find the full job, then
   `find apps/lab/src/<key> experiments/<key> -newer runs/_wm/sent/<full-job-id>.job -type f`. A kernel change after
   that needs a rerun. A change to code that computes a headline number needs a line in your report.
6. **Prepare the re-run, do not submit it.** (Changed at 09:30 on the day: the queue is deep, so the parent runs all
   ten re-runs in one batch after the builders finish. `tape`'s skeptic had already submitted its own.) Write
   `runs/ideas-2026-12-24/<key>/skeptic/recheck.sh`: plain bash that runs from the repo root on the Work Mac with
   `deno` on PATH, re-runs seed 1 with the settings stored in `seed-1.json`, and prints the digest to compare. Make it
   as short as the tool allows: if a run can stop at the first saved snapshot and that state's digest can be compared
   with the stored snapshot, do that; otherwise run the full length. The run writes over `seed-1.json`, so the script
   must first copy the stored file to `runs/ideas-2026-12-24/<key>/skeptic/original-seed-1.json`, or write its own
   output elsewhere. In your report give the exact value the script must reproduce and where it prints it. A short
   run here (under 60 seconds) to show the script starts cleanly is fine.
7. **Look at the pictures** if you can view images: the stills in `docs/<key>-2026-12-24/` and the blind sheet in
   `runs/ideas-2026-12-24/<key>/blind/` (four `run-*.png`, four `control-*.png`). Without the note's words, does the
   picture show what the best-case sentence promises? If you cannot view images, say so.

## Limits

- Write only inside `runs/ideas-2026-12-24/<key>/skeptic/`. Change nothing else: not the kernel, tools, note or tests.
- No `git` or `jj` command that changes anything. No `ssh`. No heredocs in the shell. No sub-agents.
- Nothing longer than 60 seconds of simulation on this Mac: it is short of memory today. No Work Mac jobs: the queue
  belongs to the builders until they finish.

## Your report

Write `runs/ideas-2026-12-24/<key>/skeptic/REPORT.md` and return the same text as your final message:

1. `VERDICT:` one of `holds` (the claim as written survives), `holds-with-limits` (say the limits), `not-shown`
   (the data do not show it), `wrong` (the data contradict it, or the accounting is broken).
2. `ABOUT:` what your verdict is a verdict on, in the builder's direction: `the builder says the effect is there` or
   `the builder says the effect is not there`. A `holds` on a "not there" means the NO stands. It is not support for
   the idea, and the parent's table must not read it as support.
3. The claim in one sentence, as you would state it after checking.
4. The numbers per seed, run beside control, as you derived them. Mark each as stated before the run or named after.
5. The re-run: the path of your script, the value it must reproduce, and what changed after the long run was sent.
6. Findings, most serious first, each with the file and line and the numbers.
7. One sentence on what a viewer would see in the pictures, and say plainly whether you could open the images.

Plain English, short sentences. Say "not shown" where something was not tested.
