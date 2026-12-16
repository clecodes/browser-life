import summary from "../../../../docs/credence-2026-12-13/summary.json";
import { assays } from "./assay.ts";
import { regimes } from "./population.ts";
import { el } from "../imprint/rail.ts";

const names: Record<string, string> = {
  cap: "Mean amount accepted from a parent sending a full-strength memory (0–3).",
  fade: "Share that forgets one unit on every second update.",
  gain: "Share that counts a contradiction three times.",
  one: "Share with negative weight after receiving +3 and observing one contradiction, including those that started at zero.",
};
export function chart() {
  const key = el<HTMLSelectElement>("metric").value,
    units = key === "cap" ? 3 : 1;
  const fmt = (n: number) =>
    units === 3 ? n.toFixed(2) : (n * 100).toFixed(1) + "%";
  const mean = (v: number[]) =>
    v.reduce((s, p, i) => s + p * assays[key][i], 0);
  el("explain").textContent =
    names[key] +
    " Each passage gives equal weight to all 128 populations. The silent rule mutates and travels on the same signals, but has no effect on behaviour.";
  el("charts").innerHTML = regimes
    .map((regime) => {
      const rows = summary.passages[regime];
      const last = rows.at(-1)!;
      return (
        `<div><h3>${regime === "steady" ? "Steady" : "Shifting"} water</h3>
   <div class="bars">` +
        rows
          .map(({ active, silent }, i) => {
            const a = mean(active),
              b = mean(silent);
            return `<div title="Passage ${i + 1} · working ${fmt(a)} · silent ${fmt(b)}"><div><i class="real" style="height:${(100 * a) / units}%"></i><i style="height:${(100 * b) / units}%"></i></div>${i + 1}</div>`;
          })
          .join("") +
        `</div><div class="row"><span><i class="real"></i>Working ${fmt(mean(last.active))}</span><span><i></i>Silent ${fmt(mean(last.silent))}</span> at passage 8</div></div>`
      );
    })
    .join("");
  const result = (
    name: string,
    r: { mean: number; low: number; high: number },
    scale: number,
    unit: string,
    details: string,
  ) => {
    const value = (n: number) => (n * scale).toFixed(2);
    return `<div><h3>${name}</h3><strong>${r.mean > 0 ? "+" : ""}${value(r.mean)} ${unit}</strong><p>95% interval from ${value(r.low)} to ${value(r.high)}. ${details}</p></div>`;
  };
  const fixed = summary.transplant.swiftMinusCopy;
  const direction = (n: number) => (n > 0 ? "+" : "") + (n * 100).toFixed(2);
  const uncertain = [
    summary.functional.net.interaction,
    summary.transplant.rims.net.interaction,
  ].every((r) => r.low <= 0 && r.high >= 0);
  el("findings").innerHTML =
    result(
      "Forecast advantage",
      summary.functional.net.interaction,
      100,
      "percentage points",
      "We tested both origins on identical six-observation histories, including errors.",
    ) +
    result(
      "Construction advantage",
      summary.transplant.rims.net.interaction,
      1,
      "late copies",
      "We moved rules into fresh tanks and counted new rings with trust mutations disabled.",
    ) +
    "<div><h3>Did local rules win?</h3><p>Both estimates add the home advantages in the two waters and subtract the same comparison for silent rules. " +
    (uncertain ? "Both intervals include zero. " : "") +
    "With both rules silent the forecast comparison reached " +
    direction(summary.recheck.drift.mean) +
    " points on the forecast test.</p></div>";

  const difference = (n: number) =>
    n > 0
      ? "gained " + (100 * n).toFixed(2)
      : n < 0
        ? "lost " + (-100 * n).toFixed(2)
        : "changed accuracy by 0";
  const copies = fixed.shifting.rims.mean;
  el("fixed").innerHTML =
    "<h3>What if every link used the same rule?</h3><p>Compared with full receipt, a rule with a cap of one, fading and triple weight on contradictions " +
    difference(fixed.shifting.accuracy.mean) +
    " percentage points in shifting water. The average difference was " +
    (copies > 0 ? "+" : "") +
    copies.toFixed(2) +
    " late copies per tank. In steady water the same rule " +
    difference(fixed.steady.accuracy.mean) +
    " points. This comparison tests two fixed strategies. How often either strategy evolves is a separate question.</p>";
}
