// Run entire panels in order without modifying the archive. The optional arm
// restricts replay to one condition. Newly added statistics may extend rows.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const [number, condition, onlySeed] = process.argv.slice(2);
const lines = readFileSync("docs/neritic/data/" + number + ".jsonl", "utf8")
  .trim()
  .split("\n");
if (onlySeed)
  assert(
    lines.some((line) => JSON.parse(line)[0].seed === Number(onlySeed)),
    "Seed missing",
  );
for (const line of lines) {
  const archive = JSON.parse(line);
  const { round, seed, days } = archive[0];
  if (onlySeed && seed !== Number(onlySeed)) continue;
  const tests = condition
    ? archive.filter((r) => r.arm === condition)
    : archive;
  assert(tests.length);
  const result = JSON.parse(
    execFileSync(
      process.execPath,
      [
        round >= 31
          ? "tools/neritic/delta.ts"
          : round > 20
            ? "tools/neritic/inlet.ts"
            : "tools/neritic/shore.ts",
        round,
        seed,
        days,
        ...(condition ? [condition] : []),
      ].map(String),
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    ),
  );
  assert.equal(result.length, tests.length);
  for (let j = 0; j < tests.length; j++)
    for (const [key, value] of Object.entries(tests[j])) {
      assert.deepEqual(
        result[j][key],
        value,
        seed + " " + tests[j].arm + " " + key,
      );
    }
  console.log(round, seed, tests.length);
}
