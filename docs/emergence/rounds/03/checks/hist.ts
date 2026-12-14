import { feeding } from "/Users/nicholas/develop/browser-life-emergent/apps/lab/src/emergence/r03/model.ts";
const rows = Deno.readTextFileSync("/Users/nicholas/develop/browser-life-emergent/docs/emergence/rounds/03/panel.jsonl").trim().split("\n").map((l) => JSON.parse(l));
for (const arm of ["gape", "no-slip", "no-prey"]) {
  const h: Record<number, number> = {};
  let n = 0;
  for (const r of rows.filter((r) => r.job === "panel" && r.arm === arm)) for (const [k, c] of Object.entries(r.lists["200"])) {
    const [adult, mouth] = k.split(",").map(Number);
    const g = feeding({ frame: 0, adult, pace: 4, mark: 32, mouth });
    h[g] = (h[g] || 0) + (c as number);
    n += c as number;
  }
  const ks = Object.keys(h).map(Number).sort((a, b) => a - b);
  console.log(arm, "n", n, ks.map((k) => k + ":" + h[k]).join(" "));
  const between = ks.filter((k) => k >= 33 && k <= 41).reduce((a, k) => a + h[k], 0);
  console.log("  at most 32:", ks.filter((k) => k <= 32).reduce((a, k) => a + h[k], 0), " 33 to 40:", ks.filter((k) => k >= 33 && k <= 40).reduce((a, k) => a + h[k], 0), " over 40:", ks.filter((k) => k > 40).reduce((a, k) => a + h[k], 0), " 33 to 41:", between);
}
