# Replay and audit

Use the branch containing all rounds. Serve `pnpm dev --host 127.0.0.1 --port 5339` in this checkout and visit [the gallery](http://127.0.0.1:5339/programme/). Only one server is needed. The groups are connected components in the water, with periodic sides. Select a bond and isolate the result. The small age diagrams are the subsets of today's structure still continuously bonded over the indicated interval. They omit parts that have already gone. The timeline samples every 48 ticks. Seeking backward replays the exact seed. A handoff in the mobile worlds follows a verified short sequence within a larger assembly.

Dividend has its own [plan](../dividend-2026-12-13/PLAN.md) and [commands](../dividend-2026-12-13/RESULTS.md). For the later panels run the following commands from the checkout root with Deno. Set `n` to a two-digit round number.

```sh
n=07
bash docs/programme/replay.sh "$n"
deno run --allow-read --no-lock docs/programme/run-panel.ts "$n" > /tmp/aquarium-panel.jsonl
cmp /tmp/aquarium-panel.jsonl "docs/programme/rounds/$n/panel.jsonl"
deno run --allow-read --no-lock docs/programme/stats.ts "$n" /tmp/aquarium-panel.jsonl
```

The first command after assignment replays the first paired seed and verifies the entire saved summary. Without arguments it checks all panels. The second regenerates every world. To inspect a development run append `1 1` to the run command before redirection. Analysis on a subset returns `complete=false`. Every bootstrap uses 10,000 whole-seed draws with replacement, a fixed generator and the same draws for all outcomes. Bounds are percentile intervals across the chosen seeds, unadjusted across exploratory endpoints or rounds. A floor interval on rare events does not rule out unobserved events.

Every plan has pre-run review decisions. The adjacent council, plan, review and reflection notes preserve independent suggestions and objections. Automated reviewer remarks can be wrong. Findings files record the decisions, including limitations. Draft prompts use `node docs/programme/run.mjs NN council|plan|review|reflect|synthesis brief.md [evidence ...]`. These optional calls use local review clients and are unnecessary for replay. The visual critic receives the actual browser frames. The text critic receives the experiment and results only.

## Additional analyses and offline gallery

```sh
p=docs/programme
deno run --allow-read --no-lock "$p/rounds/09/zero.ts" | cmp - "$p/rounds/09/zero.txt"
deno run --allow-read --no-lock "$p/rounds/10/pooled.ts" | cmp - "$p/rounds/10/POOLED.md"
deno run --no-lock "$p/long.ts" | cmp - "$p/long.jsonl"
bash "$p/bundle.sh" /tmp/browser-life-aquarium
```

Open `/tmp/browser-life-aquarium/index.html` in a current desktop browser. Keep the evidence folder beside the HTML files. This includes the ten experiments and Credence. Earlier worlds are linked from the development server. The browser timeline is bounded by each panel horizon. The longer exploratory trajectory is presented separately as ten selectable time windows. Each shows one earliest deepest transfer in the window and all the grain IDs in that line.

The mobile chemistry has three different clocks. The water display shows the inherited background light and heat. The 192-tick contact schedule in Tempering and later experiments changes rung loss independently. The longer environment switch in Crossing changes the relative strength of lateral contacts. An open-bath simulation has no implied physical temperature calibration.

## Checks used in this programme

```sh
pnpm typecheck
pnpm vitest run --maxWorkers=2 apps/lab/test/{dividend*,programme*,wake*,credence*}.test.ts
deno check --no-lock docs/programme/{run-panel,stats,long,rounds/09/zero,rounds/10/pooled}.ts apps/lab/src/programme/rounds/??.ts
```

A repository-wide test run was stopped during high memory pressure. Results reported for this programme refer to the targeted suite. The programme runs in the CPU laboratory and did not change the production WebGPU rule set, hashes or frozen preregistration.

## 11 · Relay

Open [Relay](http://127.0.0.1:5339/relay/) on that same server or use `relay.html` in the offline export. **Worked example** shows three departures in development seed 1. **Copy example** opens the selected 31044 case. With the intact rule selected, interrupt a single payment, then compare the outcome at the same time. The chapter times always refer to the complete intact history. Use the site and policy selectors for other runs. **One pair** restricts displacement and muting to that worksite. **All pairs** reproduces the panel intervention. **No hold** and **Invert cue** always affect the whole tank.

`bash docs/programme/replay.sh 11` also checks simultaneous inference, compares the separate first-site table to the panel and replays all four single-tick histories. To regenerate the additional data from scratch, run these commands after regenerating the main panel as above.

```sh
q=docs/programme/rounds/11
deno run --no-lock "$q/forks.ts" | cmp - "$q/isolated.jsonl"
deno run --no-lock "$q/forks.ts" 1 1 1109 | cmp - "$q/example.jsonl"
{
  deno run --no-lock "$q/forks.ts" 31044 31044 1059
  deno run --no-lock "$q/forks.ts" 31019 31019 325
} | cmp - "$q/copy.jsonl"
deno run --no-lock "$q/dev.ts" 31044 intact
deno test --no-lock "$q/analyze_test.ts"
```

The trace event tuples list western grain, eastern grain, western site and contact draw. A −1 position means that grain is free during that observation. The single-site panel alters only the first pre-ranked pair in each world. The one-tick tests are targeted follow-ups and carry no population estimate. The first ten rounds and their synthesis remain archived in [the original report](REPORT.md).

The optional full Relay audit below recomputes all 432 runs. It checks the two serialized pre-intervention states within each seed and compares every observed output with the saved row. To distribute the computation, append an inclusive seed range within 31001–31048.

```sh
deno run --allow-read --no-lock docs/programme/rounds/11/audit.ts
```

## 12 · Rhythm

Open [Rhythm](http://127.0.0.1:5339/rhythm/) on the same server or use `rhythm.html` in the offline export. In **Worked example** compare **Copy free** and **Next free**. **Two repairs** shows two reserved repairs being used. In **Mutation**, select **Rung test** and toggle **Suppress one L mutation**. This changes just the write at port 367 at tick 8,928. Return to **Evolve** to test a different seed. **Four generations** follows a selected Fixed 011 history from seed 32023. Its three releases occur at 150, 344 and 548. Chapters always describe the named reference. The other examples use evolving histories. Selecting another policy replays the same seed and tick and shows the tracked grains there. **Load all** extends the reference history to the end of the run. **End** runs the selected water to tick 38,400. Select points on the timing traces to seek back.

The saved study contains 32 seed blocks, each with 14 policies and three transplants. All 17 are in the numerical panel. The viewer exposes the original-water policies. The gallery opens a development example. The four-generation illustration was selected after analysis from the fixed-schedule panel. Bits are displayed left to right in H, R, L order. The panel indexes schedules as H + 2R + 4L, so fixed6 corresponds to 011 on screen.

```sh
q=docs/programme/rounds/12
bash docs/programme/replay.sh 12
deno test --no-lock "$q/analyze_test.ts"
deno run --no-lock "$q/dev.ts" 8 evolve
deno run --no-lock "$q/lines.ts" | cmp - "$q/lines.jsonl"
deno run --allow-read --no-lock docs/programme/run-panel.ts 12 | cmp - "$q/panel.jsonl"
```

The last two commands replay all donor histories and the whole panel respectively. To split the work, append the first and last seed to the script arguments, then concatenate outputs in ascending seed order. The summary, simultaneous tests and descriptive comparisons regenerate from the saved files in the first command. Headless runs update display buffers every 48 ticks, preserving every physics step and release observation.

## 13 · Fledge

Use [Fledge](http://127.0.0.1:5339/fledge/) or open `fledge.html` in the offline folder. Select **Two handoffs** for seed 1. At 645 the second pair of writes is pending. One commits at 706, the other at 727 when separation is verified. **Broken bond** follows two links made of the same grains. Inspect 44, 45 and 106. Other policies replay the same seed and time. Their trajectories can diverge before the chosen event.

The calibration script uses local seeds 1–12 and ignores the frozen timer rates. Compare it directly with the committed module. The panel uses five arms on fresh seeds. The short replay checks the saved data and regenerates the first paired row. The last command is the full rerun.

```sh
q=docs/programme/rounds/13
bash docs/programme/replay.sh 13
deno test --allow-read --no-lock "$q/analyze_test.ts" "$q/gate_test.ts"
deno run --no-lock "$q/calibrate.ts" | cmp - apps/lab/src/programme/fledge-hazards.ts
deno run --allow-read --no-lock docs/programme/run-panel.ts 13 | cmp - "$q/panel.jsonl"
```
