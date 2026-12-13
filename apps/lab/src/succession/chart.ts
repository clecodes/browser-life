import data from "./evidence.json";
export function chart() {
  const e = (id: string) => document.getElementById(id)!;
  const metric = (e("metric") as HTMLSelectElement).value;
  const panel = e("chart");
  panel.replaceChildren();
  const labels = (title: string, n: number, summary: string) => {
    e("question").textContent = title;
    e("sample").textContent = n + " starting worlds";
    e("summary").textContent = summary;
  };
  function bar(name: string, a: number, max: number, b?: number, pct = false) {
    const row = document.createElement("div");
    row.className = "meter";
    const label = document.createElement("span");
    label.textContent = name;
    const graph = document.createElement("div");
    const text = document.createElement("b");
    const values = b === undefined ? [a] : [a, b];
    if (b !== undefined) graph.className = "pair";
    for (const v of values) {
      const ink = document.createElement("i");
      ink.style.width = (100 * v) / max + "%";
      graph.append(ink);
    }
    text.textContent = values
      .map((x) => (pct ? x.toFixed(1) + "%" : x.toLocaleString("en-US")))
      .join(" / ");
    row.append(label, graph, text);
    panel.append(row);
  }
  if (metric === "yield") {
    labels(
      "Late ring copies",
      320,
      "Allowing inherited mutations produced more late copies than blocking new links or erasing inherited traits once. Always-on adhesion and fresh random traits gave similar totals.",
    );
    const names = [
      "Inherited mutations",
      "Joining blocked",
      "One-use mutations",
      "Reset at tick 1,024",
      "Frozen after tick 480",
      "Shuffled at tick 1,024",
      "Random at birth",
      "Always adhesive",
    ];
    data.yield.forEach((n, i) => bar(names[i], n, Math.max(...data.yield)));
  } else if (metric === "genes") {
    labels(
      "Active links at equal depth",
      576,
      "Green allows joining. Orange blocks it. Each row averages three successive transfer depths. The first 320 worlds vary links independently. In the other 256, signals arriving together share a mutation draw.",
    );
    const names = [
      "Independent · 4–6",
      "Independent · 7–9",
      "Shared · 4–6",
      "Shared · 7–9",
    ];
    data.genes.forEach(([v, w], i) => bar(names[i], v, 100, w, true));
  } else if (metric === "conditions") {
    labels(
      "Where does joining help?",
      96,
      "Late copies with joining allowed in green and blocked in orange. Without storms, or with full background growth, the direction of the effect reverses.",
    );
    const names = [
      "Standard water",
      "Faster storms",
      "No storms",
      "Full agitation",
      "No split signals",
    ];
    data.conditions.forEach(([v, w], i) =>
      bar(names[i], v, Math.max(...data.conditions.flat()), w),
    );
  } else {
    labels(
      "What did descendants build?",
      320,
      "Each row counts events. A repair can also be a rediscovery. In 47 worlds the same pair of lineages recovered from separate storms and then fired together again on fresh grains.",
    );
    const names = [
      "Repairs",
      "Rediscoveries",
      "With a joint next copy",
      "Repeat recoveries",
      "Extensions",
      "With all three copied",
    ];
    data.building.forEach((n, i) =>
      bar(names[i], n, Math.max(...data.building)),
    );
  }
}
