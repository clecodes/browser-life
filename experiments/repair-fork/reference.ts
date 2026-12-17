// Regenerate only the three historical parent controls if the original
// untracked run bundles are unavailable. The archived CSV pins their hashes.
import { requestDevice } from "@bl/sim-gpu";
import { assay } from "../plateau-access/assay.ts";
import { retrospective } from "./fork.ts";
const [dir] = Deno.args;
const rows =
  (await Deno.readTextFile("docs/autophage-2026-12-15/regeneration/cases.csv"))
    .trimEnd().split("\n").slice(1).map((r) => r.split(","));
const d = await requestDevice(navigator.gpu);
try {
  for (const seed of retrospective) {
    const run = await assay(d, seed);
    for (const i of [0, 8]) {
      const row = rows.find((r) => +r[0] === seed && +r[1] === i)!;
      const o = run.cases[i].o;
      if (
        row.at(-2) !== o.states.grown.hash ||
        row.at(-1) !== o.states["regen-end"].hash
      ) throw Error("historical endpoint mismatch");
    }
    await Deno.writeTextFile(dir + "/" + seed + ".json", JSON.stringify(run), {
      createNew: true,
    });
  }
} finally {
  d.destroy();
}
