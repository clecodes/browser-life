// Read after the panel: figures in RESULTS.md that tables.md does not print.
//   deno run --no-lock --allow-read docs/emergence/rounds/10/checks/after.ts > docs/emergence/rounds/10/checks/after.md
// Tanks only (no copies). A day's row in the panel file is the end of that day.
type Line = { arm: string; seed: number; copy: boolean; n: number[]; ways: number[][]; mouth: number[]; adult: number[] };
const file = new URL("../panel.jsonl", import.meta.url);
const lines: Line[] = Deno.readTextFileSync(file).split("\n").filter(Boolean).map((l) => JSON.parse(l));
const WINDOW = [450, 550]; // days 451 to 550, as rows
const first = (v: number[], at: number) => {
  const i = v.findIndex((x) => x >= at);
  return i < 0 ? "never" : "day " + (i + 1);
};
const span = (v: number[]) => Math.min(...v) + " to " + Math.max(...v);
console.log("# Round 10 · Kin: read after the panel\n");
console.log("Worked out by [after.ts](after.ts) from [panel.jsonl](../panel.jsonl). Tanks only. None of this is a name or a forecast.\n");
console.log("| Arm | Seed | Tank's median mouth first at 10 | at 11 | at 12 | Median dividing size on days 100, 300, 550 | Bodies in the window | Hunters in the window | Most hunters on any day | Fewest sippers in the window |");
console.log("|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ["usual", "narrow", "locked", "still"])
  for (const l of lines.filter((l) => l.arm === arm && !l.copy).sort((a, b) => a.seed - b.seed)) {
    const w = (v: number[]) => v.slice(WINDOW[0], WINDOW[1]);
    const hunters = l.ways.map((d) => d[0]);
    const sippers = l.ways.map((d) => d[1]);
    console.log(
      "| `" + arm + "` | " + l.seed + " | " + first(l.mouth, 10) + " | " + first(l.mouth, 11) + " | " + first(l.mouth, 12) + " | " +
        [l.adult[99], l.adult[299], l.adult[549]].join(", ") + " | " + span(w(l.n)) + " | " + span(w(hunters)) + " | " + Math.max(...hunters) + " | " + Math.min(...w(sippers)) + " |",
    );
  }
