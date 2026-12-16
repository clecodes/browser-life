import data from "./evidence.json";
type Plot = [string, number, Record<string, number>, string];
const common = (u: typeof data.transfer) => ({
  Inherited: u.inherit,
  "Always willing": u.always,
  "Paid actions blocked": u.blocked,
  "Fixed rough response": u.switch,
  "Shifted senses": u.shifted,
});
const f = data.fork;
const plots: Record<string, Plot> = {
  main: [
    "Late ring copies",
    256,
    {
      ...common(data.main),
      "Join and brace always": data.main.brace,
      "Mutations stop at 480": data.main.freeze,
      "Smooth response only": data.main.smoothRow,
      "Rough response only": data.main.roughRow,
    },
    "Inheritance beat blocking by 1.03 late copies per world (95% interval 0.40 to 1.65). Its lead over always joining was uncertain (−0.62 to 2.02). The fixed response offers and reinforces only in rough water.",
  ],
  fork: [
    "Does sensing help?",
    128,
    { "Accurate senses": f.normal, "Inverted senses": f.invert },
    "Both worlds freeze mutation after tick 1,200. Reversing the sensor from then on made little difference to total late copies. The paired interval runs from −0.46 to 0.59 copies per world.",
  ],
  cross: [
    "Always join or stay apart?",
    128,
    {
      "Smooth · always": f.alwaysS,
      "Smooth · blocked": f.blockedS,
      "Rough · always": f.alwaysR,
      "Rough · blocked": f.blockedR,
    },
    "After the same 1,200 ticks, always joining outproduced blocking in both environments. The advantage was larger in smooth water. This removes one reason to expect a switch between opposite choices.",
  ],
  transfer: [
    "Twice as fast, in reverse",
    96,
    common(data.transfer),
    "In these new worlds the current reverses direction and moves twice as fast. The comparison with blocking is uncertain (−0.69 to 1.19 late copies per world).",
  ],
};
export function chart() {
  const by = (id: string) => document.getElementById(id)!;
  const [title, n, series, text] =
    plots[(by("metric") as HTMLSelectElement).value];
  by("question").textContent = title;
  by("sample").textContent = n + " held-out worlds";
  by("summary").textContent = text;
  const target = by("chart");
  target.replaceChildren();
  for (const [label, count] of Object.entries(series)) {
    const line = document.createElement("div");
    line.className = "meter";
    const track = document.createElement("div");
    const bar = document.createElement("i");
    bar.style.width = (count / Math.max(...Object.values(series))) * 100 + "%";
    track.append(bar);
    const total = document.createElement("b");
    total.textContent = count.toLocaleString("en-US");
    line.append(label, track, total);
    target.append(line);
  }
}
