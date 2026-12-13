// Rerun the archive without writing to it. Give an optional one-based seed slot
// to divide the work. Run the long development seed in slot 1 only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const decode = (s) =>
  s
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
const records = (name) =>
  decode(readFileSync(`docs/neritic/data/${name}.jsonl`, "utf8"));
function run(script, ...args) {
  return decode(
    execFileSync(
      process.execPath,
      [`tools/neritic/${script}.ts`, ...args.map(String)],
      { encoding: "utf8" },
    ),
  );
}
const slots =
  process.argv.length > 2
    ? process.argv.slice(2).map(Number)
    : [1, 2, 3, 4, 5, 6];
for (const i of slots) {
  assert(Number.isInteger(i) && i >= 1 && i <= 6);
  for (let r = 1; r <= 9; r++) {
    const seed = 100 * r + i;
    const rows = records(String(r).padStart(2, "0"))[i - 1];
    const [replay] = run("panel", r, seed, rows[0].days);
    assert.equal(replay.length, rows.length);
    for (const [j, row] of rows.entries()) {
      // Added dormant fields change serialization. Check the actual recorded observations.
      for (const [k, v] of Object.entries(row)) {
        if (k !== "digest")
          assert.deepEqual(replay[j][k], v, `${seed} ${row.mode} ${k}`);
      }
    }
    if (r === 7)
      assert.deepEqual(run("rarefy", seed)[0], records("07-matched")[i - 1]);
    console.log(seed, rows.length, "arms");
  }
  const seed = 1000 + i;
  assert.deepEqual(
    run("long", seed),
    records("10").filter((x) => x.seed === seed),
  );
  for (const kind of ["reset", "sensory"]) {
    assert.deepEqual(
      run("reset", seed, "docs/neritic/data/10.jsonl", kind)[0],
      records(kind)[i - 1],
    );
  }
  console.log(seed, "long runs and gardens");
  if (i === 1) {
    assert.deepEqual(run("long", 1), records("overnight"));
    console.log("overnight");
  }
}
