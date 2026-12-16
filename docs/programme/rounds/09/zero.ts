// Marginal world-level gaps against zero using the panel bootstrap.
import { bootstrap, report, type Row } from "../../stats.ts";
import { spec } from "../../../../apps/lab/src/programme/rounds/09.ts";
const rows: Row[] = Deno.readTextFileSync(
  new URL("./panel.jsonl", import.meta.url),
).trim().split("\n").map((x) => JSON.parse(x));
if (!report(spec, rows).complete) throw Error("Incomplete");
const interval = bootstrap(rows.length);
for (const arm of spec.arms) {
  const data = rows.map((row) => row.arms[arm]);
  console.log(
    arm,
    JSON.stringify({
      supported: data.filter((d) => d.support).length,
      gap: interval(data.map((d) => d.gap)),
      adjusted: interval(data.map((d) => d.adjusted)),
    }),
  );
}
