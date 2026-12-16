// The tank's own record, drawn beside it: grown hunters and grown sippers
// on each day so far. Two lines on one axis of bodies, a mark on the first
// day with ten hunters, a readout under the pointer, and the same numbers
// as a table. Nothing here reads anything but the list it is given.
export interface Day {
  day: number;
  hunters: number;
  sippers: number;
}
const NS = "http://www.w3.org/2000/svg";
const W = 320,
  Ht = 132,
  L = 30,
  R = 8,
  T = 8,
  B = 22;
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string) => {
  const node = document.createElementNS(NS, tag);
  for (const k in attrs) node.setAttribute(k, String(attrs[k]));
  if (text !== undefined) node.textContent = text;
  return node;
};
const nice = (v: number) => {
  for (const s of [20, 50, 100, 150, 200, 300, 400, 600, 800, 1200]) if (v <= s) return s;
  return Math.ceil(v / 500) * 500;
};
const span = (days: number) => {
  for (const s of [50, 100, 200, 300, 400, 600, 800, 1200, 1600, 2400]) if (days <= s) return s;
  return Math.ceil(days / 1000) * 1000;
};

export function chart(host: HTMLElement | null) {
  if (!host) return () => {};
  host.replaceChildren();
  const fig = svg("svg", { viewBox: "0 0 " + W + " " + Ht, role: "img", tabindex: 0, "aria-label": "Grown hunters and grown sippers in this tank on each day so far. Left and right arrows read a day." });
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  const table = document.createElement("table");
  const fold = document.createElement("details");
  const sum = document.createElement("summary");
  sum.textContent = "The same numbers as a table";
  fold.append(sum, table);
  const key = document.createElement("p");
  key.className = "key";
  host.append(key, fig, tip, fold);

  let rows: Day[] = [],
    drawn = -1,
    at = -1,
    xMax = 50,
    yMax = 20;
  const x = (day: number) => L + ((W - L - R) * day) / xMax;
  const y = (v: number) => Ht - B - ((Ht - T - B) * v) / yMax;
  const row = (label: string, value: string, cls: string) => {
    const line = document.createElement("span");
    const mark = document.createElement("i");
    mark.className = cls;
    const strong = document.createElement("b");
    strong.textContent = value;
    line.append(mark, strong, " " + label);
    return line;
  };

  function readout() {
    const hair = fig.querySelector(".hair");
    if (at < 0 || !rows.length) {
      tip.hidden = true;
      hair?.setAttribute("visibility", "hidden");
      return;
    }
    const d = rows[Math.min(at, rows.length - 1)];
    hair?.setAttribute("visibility", "visible");
    hair?.setAttribute("x1", String(x(d.day)));
    hair?.setAttribute("x2", String(x(d.day)));
    tip.replaceChildren();
    const head = document.createElement("span");
    head.textContent = "Day " + d.day;
    tip.append(head, row("hunters", String(d.hunters), "h"), row("sippers", String(d.sippers), "s"));
    tip.hidden = false;
    tip.style.left = Math.min(72, Math.max(0, (100 * x(d.day)) / W - 14)) + "%";
  }

  function draw(days: Day[], tenAt: number) {
    rows = days;
    if (days.length === drawn) return;
    drawn = days.length;
    const last = days[days.length - 1];
    xMax = span(last?.day ?? 0);
    yMax = nice(days.reduce((m, d) => Math.max(m, d.hunters, d.sippers), 0));
    fig.replaceChildren();
    // Grid and axes, recessive.
    for (const v of [0, yMax / 2, yMax]) {
      fig.append(svg("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v ? "grid" : "axis" }), svg("text", { x: L - 5, y: y(v) + 3.5, "text-anchor": "end", class: "tick" }, String(v)));
    }
    for (const d of [0, xMax / 2, xMax]) fig.append(svg("text", { x: x(d), y: Ht - 7, "text-anchor": d === 0 ? "start" : d === xMax ? "end" : "middle", class: "tick" }, d === 0 ? "day 0" : String(d)));
    if (tenAt) {
      fig.append(svg("line", { x1: x(tenAt), x2: x(tenAt), y1: T, y2: Ht - B, class: "mark" }));
      const right = x(tenAt) < W - 110;
      fig.append(svg("text", { x: x(tenAt) + (right ? 4 : -4), y: T + 8, "text-anchor": right ? "start" : "end", class: "note" }, "ten hunters, day " + tenAt));
    }
    // At most about 600 points a line, however long the tank has run.
    const every = Math.max(1, Math.ceil(days.length / 600));
    const path = (pick: (d: Day) => number) =>
      days
        .filter((_, i) => i % every === 0 || i === days.length - 1)
        .map((d) => x(d.day).toFixed(1) + "," + y(pick(d)).toFixed(1))
        .join(" ");
    fig.append(svg("polyline", { points: path((d) => d.sippers), class: "line s" }), svg("polyline", { points: path((d) => d.hunters), class: "line h" }));
    fig.append(svg("line", { x1: 0, x2: 0, y1: T, y2: Ht - B, class: "hair", visibility: "hidden" }));
    // The legend carries the latest values, so each line is named in words.
    key.replaceChildren(row("grown hunters", String(last?.hunters ?? 0), "h"), row("grown sippers", String(last?.sippers ?? 0), "s"));
    // The table: about twelve rows spread over the days so far.
    table.replaceChildren();
    const head = table.insertRow();
    for (const t of ["Day", "Hunters", "Sippers"]) {
      const th = document.createElement("th");
      th.textContent = t;
      head.append(th);
    }
    const step = Math.max(1, Math.ceil(days.length / 12));
    days.forEach((d, i) => {
      if (i % step && i !== days.length - 1) return;
      const tr = table.insertRow();
      for (const v of [d.day, d.hunters, d.sippers]) tr.insertCell().textContent = String(v);
    });
    readout();
  }

  const find = (e: PointerEvent) => {
    if (!rows.length) return;
    const box = fig.getBoundingClientRect();
    const day = (((e.clientX - box.left) / box.width) * W - L) / ((W - L - R) / xMax);
    at = Math.max(0, Math.min(rows.length - 1, Math.round(day) - rows[0].day));
    readout();
  };
  fig.addEventListener("pointermove", find);
  fig.addEventListener("pointerdown", find);
  fig.addEventListener("pointerleave", () => {
    at = -1;
    readout();
  });
  fig.addEventListener("blur", () => {
    at = -1;
    readout();
  });
  fig.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.stopPropagation();
    if (!rows.length) return;
    at = at < 0 ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, at + (e.key === "ArrowLeft" ? -1 : 1)));
    readout();
  });
  return draw;
}
