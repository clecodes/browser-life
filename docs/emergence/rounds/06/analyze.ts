// Round 6: the panel's tables, by the rules fixed in PLAN.md.
//   deno run --no-lock --allow-read docs/emergence/rounds/06/analyze.ts docs/emergence/rounds/06/panel.jsonl > docs/emergence/rounds/06/tables.md
// Reads one line per tank. Every count here is decided by a line of the plan;
// nothing is chosen after looking.
// deno-lint-ignore-file no-explicit-any
const file = Deno.args[0];
const lines = Deno.readTextFileSync(file).trim().split("\n").map((l) => JSON.parse(l));
const ARMS = ["bask", "frozen", "free", "bask6"];
const F = 4; // foods: bloom, scrap, light, flesh
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + "%" : "none");
const rehearsal = lines.some((l) => l.rehearsal);
const FORK = Math.min(...lines.filter((l) => l.arm === "frozen").map((l) => l.from), Infinity);

// Day `day` of a tank as an index into its rows, or -1 if it did not run that day.
const ix = (l: any, day: number) => (day > l.from && day - l.from - 1 < l.n.length ? day - l.from - 1 : -1);
// Wide eaters and narrow light-catchers on a day, as the runner counted them.
const eaters = (l: any, day: number) => (ix(l, day) < 0 ? 0 : l.ways[ix(l, day)][0]);
const rest = (l: any, day: number) => (ix(l, day) < 0 ? 0 : l.ways[ix(l, day)][1]);
const both = (l: any, day: number) => eaters(l, day) >= 10 && rest(l, day) >= 10;
// Oil kept over a run of days, by every body: [light, scraps, bodies, all], and by the over-32 band alone.
function kept(l: any, a: number, b: number) {
  const all = [0, 0, 0, 0],
    wide = [0, 0, 0, 0];
  for (let d = a; d <= b; d++) {
    const i = ix(l, d);
    if (i < 0) continue;
    for (let band = 0; band < 3; band++)
      for (let k = 0; k < F; k++) {
        all[k] += l.made[i][band * F + k];
        if (band === 2) wide[k] += l.made[i][band * F + k];
      }
  }
  return { all, wide };
}
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
// Days from 101 on when the tank held bodies and fewer than nine in ten of
// them were in the top tenth of the water: [such days, days with bodies]. A
// `frozen` tank's days up to the fork are its `bask` tank's.
function loose(l: any): [number, number] {
  let bad = 0,
    days = 0;
  const walk = (x: any, a: number, b: number) => {
    for (let d = Math.max(a, 101); d <= b; d++) {
      const i = ix(x, d);
      if (i < 0) continue;
      const n = x.n[i][0] + x.n[i][1] + x.n[i][2];
      if (!n) continue;
      days++;
      if (10 * x.top[i] < 9 * n) bad++;
    }
  };
  const p = pair(l);
  if (p) walk(p, 1, l.from);
  walk(l, l.from + 1, l.to);
  return [bad, days];
}
const out: string[] = [];
const say = (s = "") => out.push(s);
const tanks = (arm: string) => lines.filter((l) => l.arm === arm).sort((a, b) => a.seed - b.seed);
const END = (l: any) => l.to;
// The last hundred days a tank ran (fewer in a rehearsal shorter than that).
const lateOf = (l: any): [number, number] => [Math.max(l.from + 1, l.to - 99), l.to];
const pair = (l: any) => (l.arm === "frozen" ? lines.find((x) => x.arm === "bask" && x.seed === l.seed) : undefined);

say("# Round 6 · Bask: the panel's tables");
say();
say("Made by `analyze.ts` from `" + file.split("/").pop() + "`" + (rehearsal ? " (**a rehearsal on development seeds, not the panel**)" : "") + ". Source: " + [...new Set(lines.map((l) => l.source))].join(", ") + ". Tanks: " + ARMS.map((a) => a + " " + tanks(a).length).join(", ") + ".");
say();
say("Bands are by the grown gape a body inherited: under 16 it can swallow nothing, 16 to 32 it takes a unit particle, over 32 it takes only bodies. A body's way of living is read from what it has kept in its own life, once that is 8 units: an **eater** has at least a fifth of it from other bodies, a **light-catcher** more than four fifths from light. **Wide eaters** are eaters in the over-32 band. **Narrow light-catchers** are light-catchers in the other two bands. \"Ten of each\" means ten wide eaters and ten narrow light-catchers.");

for (const arm of ARMS) {
  const T = tanks(arm);
  if (!T.length) continue;
  say();
  say("## `" + arm + "`");
  say();
  say("| Seed | Alive at the end | Day " + (arm === "frozen" ? FORK + 1 : FORK) + ": wide eaters, narrow light-catchers (eaters and light-catchers of any band) | First and last day with ten wide eaters | Last hundred days: fewest wide eaters, fewest narrow light-catchers | Ten of each on every one of them | Over-32 band's oil from bodies, last hundred days | All oil: light, scraps, bodies | Bodies in each band at the end | Median adult size in each band |");
  say("|---|---|---|---|---|---|---|---|---|---|");
  for (const l of T) {
    const [a, b] = lateOf(l);
    let lo = Infinity,
      loRest = Infinity,
      every = true,
      first = 0,
      last = 0;
    for (let d = l.from + 1; d <= l.to; d++) {
      if (eaters(l, d) >= 10) {
        if (!first) first = d;
        last = d;
      }
      if (d >= a) {
        lo = Math.min(lo, eaters(l, d));
        loRest = Math.min(loRest, rest(l, d));
        every &&= both(l, d);
      }
    }
    const k = kept(l, a, b);
    const at = arm === "frozen" ? FORK + 1 : FORK;
    const e = ix(l, END(l));
    say(
      "| " + [l.seed, l.empty ? "no (empty on day " + l.empty + ")" : "yes", ix(l, at) < 0 ? "not run" : eaters(l, at) + ", " + rest(l, at) + " (" + l.ways[ix(l, at)][2] + ", " + l.ways[ix(l, at)][3] + ")", first ? first + ", " + last : "never", lo + ", " + loRest, every ? "yes" : "no", pct(k.wide[3], sum(k.wide)), [pct(k.all[2], sum(k.all)), pct(k.all[1], sum(k.all)), pct(k.all[3], sum(k.all))].join(", "), e < 0 ? "none" : l.n[e].join(", "), e < 0 ? "none" : l.adult[e].join(", ")].join(" | ") + " |",
    );
  }
  say();
  say("| Seed | Mouths on day " + FORK + ", in sixteenths (1 to 12) | Mouths at the end | Days from 101 on with fewer than nine in ten bodies in the top tenth of the water | Lowest height that nine in ten bodies sit at or above, over the sampled days (share of the water) | Median of the number for up, last sample" + (T[0].descent ? " | Bodies at the end by the band of their ancestor on day " + FORK + ": under 16, 16 to 32, over 32" : "") + " |");
  say("|---|---|---|---|---|---|" + (T[0].descent ? "---|" : ""));
  for (const l of T) {
    const low = Math.min(...l.sits.map((s: number[]) => s[1]));
    say("| " + [l.seed, ((pair(l) ?? l).mouths[FORK] ?? ["not run"]).join(" "), (l.mouths[l.to] ?? []).join(" "), loose(l).join(" of "), (low / 1000).toFixed(2), l.sits.length ? l.sits[l.sits.length - 1][3] : ""].join(" | ") + (l.descent ? " | " + l.descent.slice(0, 3).join(", ") + (l.descent[3] ? " (" + l.descent[3] + " not traced)" : "") : "") + " |");
  }
}

// The plan's counts.
const count = (arm: string, f: (l: any) => boolean) => tanks(arm).filter(f).length + " of " + tanks(arm).length;
const lateBoth = (l: any) => {
  const [a, b] = lateOf(l);
  if (b < a) return false;
  for (let d = a; d <= b; d++) if (!both(l, d)) return false;
  return true;
};
const everTen = (l: any) => {
  for (let d = l.from + 1; d <= l.to; d++) if (eaters(l, d) >= 10) return true;
  return false;
};
// A group of ten outside the over-32 band, on any day.
const film = (l: any) => !l.empty && loose(l)[0] === 0;
// The wide line's fate: bodies on the last day by the band of their ancestor on day FORK.
const fate = (l: any) => {
  if (!l.descent) return "";
  const all = l.descent[0] + l.descent[1] + l.descent[2] + l.descent[3];
  return l.descent[2] === 0 ? "died out" : 2 * l.descent[2] >= all ? "turned to light" : "shrank";
};
say();
say("## The plan's counts");
say();
say("| Line of the plan | Count |");
say("|---|---|");
say("| 1. `bask` tanks with bodies alive at the end | " + count("bask", (l) => !l.empty) + " |");
say("| 2. `bask` tanks with ten of each on day " + FORK + " | " + count("bask", (l) => both(l, FORK)) + " |");
say("| 2. `free` tanks with ten of each on day " + FORK + " | " + count("free", (l) => both(l, FORK)) + " |");
say("| 3. `bask` tanks with ten of each on every one of the last hundred days | " + count("bask", lateBoth) + " |");
say("| 3. `free` tanks with ten of each on every one of the last hundred days | " + count("free", lateBoth) + " |");
say("| 4. `frozen` tanks with ten of each on every one of the last hundred days | " + count("frozen", lateBoth) + " |");
say("| 5. `bask6` tanks that ever had ten wide eaters | " + count("bask6", everTen) + " |");
for (const f of ["turned to light", "shrank", "died out"]) say("| Wide line by the last day of `bask`: " + f + " | " + count("bask", (l) => fate(l) === f) + " |");
for (const arm of ARMS) say("| `" + arm + "` tanks empty before the end | " + count(arm, (l) => !!l.empty) + " |");
for (const arm of ARMS) say("| 6. `" + arm + "` tanks, not empty, where nine in ten bodies sat in the top tenth of the water on every day from 101 | " + count(arm, film) + " |");
// What the plan calls it. Each name needs its count; between the counts there is no name.
const num = (arm: string, f: (l: any) => boolean) => tanks(arm).filter(f).length;
const N = tanks("bask").length;
const hi = (k: number) => 4 * k >= 3 * N, // 6 of 8
  lo = (k: number) => 4 * k <= N; // 2 of 8
say();
say("## What the plan calls it");
say();
if (rehearsal || N !== 8) say("Not named: this is not the panel of eight.");
else {
  const alive = num("bask", (l) => !l.empty),
    day = num("bask", (l) => both(l, FORK)),
    dayFree = num("free", (l) => both(l, FORK)),
    late = num("bask", lateBoth),
    lateFree = num("free", lateBoth),
    cold = num("frozen", lateBoth),
    six = num("bask6", everTen),
    flat = num("bask", film);
  say("- " + (8 * alive >= 7 * N ? "**Lives with no plants and no supplied food**" : "Not named for living without plants") + " (" + alive + " of " + N + ").");
  say("- " + (hi(late) && lo(lateFree) ? "**Two inherited ways of living kept**" : hi(day) && lo(dayFree) && lo(late) ? "**Present together, not kept**" : hi(day) && lo(dayFree) ? "Present together on day " + FORK + "; whether kept is **unclear**" : "No name: the two ways were not shown together") + " (day " + FORK + ": " + day + " of " + N + " in `bask`, " + dayFree + " in `free`; last hundred days: " + late + " in `bask`, " + lateFree + " in `free`).");
  say("- `frozen`: " + (hi(cold) ? "**lasts when nothing can change**" : lo(cold) ? "**lost either way**" : "**unclear**") + " (" + cold + " of " + tanks("frozen").length + ").");
  say("- " + (hi(six) ? "**Eaters invented from light-catchers**" : "Eaters from light-catchers: not shown, left open") + " (" + six + " of " + tanks("bask6").length + ").");
  say("- " + (hi(flat) ? "**A film**" : "Not a film by the plan's line") + " (" + flat + " of " + N + " `bask` tanks).");
}
// Each seed's `bask` tank beside its `frozen` copy.
say();
say("## Each seed, with mutation on and off from day " + FORK);
say();
say("| Seed | `bask`: ten of each on day " + FORK + " | `bask`: on every one of the last hundred days | `frozen`: on every one of the last hundred days | `bask`: fewest wide eaters, last hundred days | `frozen`: the same | Wide line in `bask` |");
say("|---|---|---|---|---|---|---|");
for (const l of tanks("bask")) {
  const f = tanks("frozen").find((x) => x.seed === l.seed);
  const few = (x: any) => { let lo = Infinity; const [a, b] = lateOf(x); for (let d = a; d <= b; d++) lo = Math.min(lo, eaters(x, d)); return lo; };
  say("| " + [l.seed, both(l, FORK) ? "yes" : "no", lateBoth(l) ? "yes" : "no", f ? (lateBoth(f) ? "yes" : "no") : "not run", few(l), f ? few(f) : "", fate(l)].join(" | ") + " |");
}
console.log(out.join("\n"));
