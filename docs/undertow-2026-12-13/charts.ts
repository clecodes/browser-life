import { report } from "./report.ts";
const scores = (file: string) => {
  const text = Deno.readTextFileSync(new URL(file + ".jsonl", import.meta.url));
  const { totals } = report(
    text.trim().split("\n").map((line) => JSON.parse(line)),
  );
  return Object.fromEntries(
    Object.entries(totals).map(([k, m]) => [k, m.rims]),
  );
};
console.log(
  JSON.stringify(
    {
      main: scores("main"),
      fork: scores("fork"),
      transfer: scores("transfer"),
    },
    null,
    2,
  ),
);
