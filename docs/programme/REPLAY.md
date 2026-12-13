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
