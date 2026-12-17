import { genomeHex, stateHash } from "@bl/schema";
import { root, sources, switchTo } from "./core.ts";
import {
  baseOf,
  beats,
  change,
  proposals,
  routeSet,
  type Trial,
} from "./search.ts";

function check(ok: boolean) {
  if (!ok) throw Error("assertion failed");
}

Deno.test("Path 1 is counted once and undoing A restores B", () => {
  const g = baseOf(4200062), before = genomeHex(g);
  const { paths, edits } = routeSet(g);
  const [p, a, b, ab] = paths[0].q!;
  check(
    paths[0].q!.join() === paths[4].q!.join() &&
      paths[0].q!.join() === paths[9].q!.join(),
  );
  check(
    p === 0 && edits[a].join() === "93,-12" && edits[b].join() === "101,12",
  );
  check(
    genomeHex(change(change(g, edits[ab]), [93, 12])) ===
      genomeHex(change(g, edits[b])),
  );
  check(
    genomeHex(g) === before &&
      new Set(paths.map((r) => r.e.join())).size === 58,
  );
  g.weights[93] = -120;
  check(routeSet(g).paths[0].q === null);
});

Deno.test("the continuation has 64 new nonzero edits after the 192 candidates", () => {
  for (const src of sources) {
    const g = baseOf(src.seed);
    const changes = proposals(g, src.seed, 1);
    const seen = new Set(changes.map((e) => genomeHex(change(g, e))));
    check(seen.size === 256 && !seen.has(src.hex));
    check(proposals(g, src.seed, 1).join() === changes.join());
  }
});

Deno.test("forking only changes the controller of a copy", () => {
  const src = sources[0],
    g = baseOf(src.seed),
    s = root(src, 74501),
    h = stateHash(s);
  const edited = switchTo(s, change(g, proposals(g, src.seed, 1)[0]));
  check(
    h === stateHash(s) && h === stateHash(switchTo(s, g)) &&
      h !== stateHash(edited),
  );
  check(
    s.cells.every((v, i) => edited.cells[i] === v) && edited.cells !== s.cells,
  );
});

Deno.test("gain needs 100 steps per case on average with no clean loss", () => {
  function trial(...times: number[]): Trial {
    return {
      edit: [],
      results: times.map((time) => ({
        time,
        clean: time !== 2050,
        reason: "",
        trace: undefined,
        hash: "",
        final: 0,
      })),
    };
  }
  const slow = trial(750, 100, 100);
  check(!beats(trial(500, 100, 100), slow));
  check(beats(trial(450, 100, 100), slow));
  check(!beats(trial(100, 100, 2050), trial(1900, 1400, 300)));
});
