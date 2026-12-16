// Verify the descriptive replays against the independent batched panel.
import { deepStrictEqual, ok, strictEqual } from "node:assert/strict";
import { spec } from "../../../../apps/lab/src/programme/rounds/11.ts";
import type { Row } from "../../stats.ts";
type Single = {
  seed: number;
  site: number;
  forkHash: number;
  scores: Row["arms"];
};
function read<T>(name: string): T[] {
  return Deno.readTextFileSync(new URL(name + ".jsonl", import.meta.url)).trim()
    .split("\n").map((line) => JSON.parse(line));
}
const panel = read<Row>("panel"),
  single = read<Single>("isolated"),
  arms = spec.arms.slice(0, 7);
strictEqual(panel.length, spec.n);
strictEqual(single.length, spec.n);
for (const [i, r] of single.entries()) {
  const baseline = panel[i].arms.intact;
  strictEqual(r.seed, spec.first + i);
  strictEqual(r.seed, panel[i].seed);
  strictEqual(r.forkHash, baseline.forkHash);
  strictEqual(r.site, baseline.firstSite);
  strictEqual(r.scores.intact.departed, baseline.firstDeparted);
  strictEqual(r.scores.intact.copied, baseline.firstCopied);
  deepStrictEqual(Object.keys(r.scores), arms);
  for (const score of Object.values(r.scores)) {
    for (
      const k of ["departed", "copied", "assisted", "reused", "assistedCopies"]
    ) ok([0, 1].includes(score[k]));
    ok(
      score.copied <= score.departed && score.assisted <= score.departed &&
        score.reused <= score.departed,
    );
    if (r.site === -1) strictEqual(score.spans, 0);
  }
}
console.log(
  "# First ranked site only\n\nOne predetermined site in each of " +
    single.length +
    " paired worlds. All intact outcomes and fork hashes match the panel. A tank without a site contributes zero. These counts are descriptive.\n\n| Policy | Departures | Both paid | Reuse | Copies | Intact only departures | Control only departures |\n|---|---:|---:|---:|---:|---:|---:|",
);
for (const arm of arms) {
  const count = (key: string) =>
    single.reduce((s, r) => s + r.scores[arm][key], 0);
  const discordant = (a: string, b: string) =>
    single.filter((r) => r.scores[a].departed && !r.scores[b].departed).length;
  console.log(
    "| " +
      [
        arm,
        ...["departed", "assisted", "reused", "copied"].map(count),
        discordant("intact", arm),
        discordant(arm, "intact"),
      ].join(" | ") + " |",
  );
}
