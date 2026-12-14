// Round 5 panel. One job per line of `--list`.
//   deno run --no-lock --allow-read docs/emergence/rounds/05/run.ts --list
//   deno run --no-lock --allow-read docs/emergence/rounds/05/run.ts solo cling 501
//   deno run --no-lock --allow-read docs/emergence/rounds/05/run.ts planted cling 1 8 8 50
//   node docs/emergence/tools/panel.mjs docs/emergence/rounds/05/run.ts out.jsonl "" --rehearsal
// Normally run through docs/emergence/tools/panel.mjs. Each job grows one
// tank and prints one line. Everything is tallied by day, because the late
// window (median generation 450 to 500) is only known once a tank has run.
// Rules: PLAN.md, written before this file.
import {
  FOODS,
  FOUNDER,
  WEIGHTS,
  feeding,
  world,
  type Arm,
  type Body,
  type Genome,
} from "../../../../apps/lab/src/emergence/r05/model.ts";
import { DAY, H, key } from "../../../../apps/lab/src/tidepool/water.ts";

// A rehearsal of the whole pipeline on development seeds is asked for by
// name: `--rehearsal` as the first argument, and its sizes in rehearsal.json
// beside this file. Without the flag the file is never read.
const ARGS = [...Deno.args];
const rehearsal: Record<string, number | number[]> | null = (() => {
  if (ARGS[0] !== "--rehearsal") return null;
  ARGS.shift();
  const sizes = JSON.parse(Deno.readTextFileSync(new URL("rehearsal.json", import.meta.url)));
  if (sizes === null || typeof sizes !== "object" || Array.isArray(sizes)) throw Error("rehearsal.json must hold an object of sizes");
  return sizes;
})();
export const REHEARSAL = rehearsal !== null;
const set = <T>(name: string, value: T) => (rehearsal?.[name] as T | undefined) ?? value;
export const SEEDS = set("seeds", Array.from({ length: 12 }, (_, i) => 501 + i));
export const TARGET = set("target", 500); // the median generation a long arm runs to
export const CAP = set("cap", 2400); // and the day it stops at if it has not reached it
export const SHORT = set("short", 400); // the day the short arms stop, and the least a long arm runs
export const LONG: Arm[] = ["cling", "shadow", "nip", "ride"];
export const BRIEF: Arm[] = ["scramble", "any", "weed"];
export const ONE_IN = 16; // one hold in this many has its host followed

// Veer's forms, read from the two inherited numbers that set the mouth.
// 0: small, a particle never slips from it. 1: middle. 2: large. Small
// against the other two together is the line every claim uses.
export const typeOf = (g: Genome) => {
  const f = feeding(g);
  return f <= 32 ? 0 : f <= 40 ? 1 : 2;
};
export const large = (g: Genome) => +(feeding(g) > 32);
// A way of living, from what a body has kept since its own birth
// (particles, bodies swallowed whole, mouthfuls off bodies, mouthfuls of
// leaf). 0: half or more from the named source. 1: under a tenth. 2: between.
// 3: fewer than 8 units kept, so not classed.
export const BITER = 0,
  NON = 1,
  MIXED = 2,
  UNCLASSED = 3;
export const classify = (kept: number[], source = 2) => {
  const total = kept[0] + kept[1] + kept[2] + kept[3];
  if (total < 8) return UNCLASSED;
  const part = kept[source];
  return 2 * part >= total ? BITER : 10 * part < total ? NON : MIXED;
};
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const fix = (x: number, d = 3) => +x.toFixed(d);
const grid = (rows: number, cols: number) => Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
// The middle value, or the mean of the two middle values.
const median = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
// The checkout the panel was run from, handed down by panel.mjs.
const SOURCE = (() => {
  try {
    return Deno.env.get("PANEL_SOURCE") ?? "unknown";
  } catch {
    return "unknown";
  }
})();
const layer = (y: number) => Math.min(6, Math.floor((7 * y) / H));

// How a hold ended. A host that left the tank is named by how it died.
export const ENDS = ["let go", "holder died", "host starved", "host swallowed", "host drained", "host gone"] as const;
// What became of a followed body one day on.
const ALIVE = 0,
  DIVIDED = 1,
  DEAD = 2;

interface Known {
  parent: number; // id, 0 for a founder
  parentClass: number; // the parent's class when this body was born; 4 for a founder
  parentGraze: number; // the same by mouthfuls of leaf
  parentSmall: boolean;
  parentHost: number; // what the parent was holding when this body was born, or 0
  set: number; // this body's own class once it is set, or -1
  graze: number; // and its class by mouthfuls of leaf
  firstDay: number; // the day of its first hold on a body, or 0
  firstOn: number; // that hold was on: 0 some other body, 1 its parent, 2 what its parent was holding at its birth
}
interface Hold {
  day: number;
  since: number;
  host: number;
  leaf: boolean;
  holder: number; // form of the holder: 0 small, 1 large
  hosted: number; // form of the host
  oil: number; // oil torn from the host in this hold
}
interface Pair {
  day: number;
  due: number;
  form: number;
  ids: [number, number]; // the host, and the unheld body paired with it
  state: [number, number];
}

function grow(arm: Arm, seed: number, opts: { days?: number; founders?: { genome: Genome; count: number }[]; job?: string; extra?: Record<string, unknown> } = {}) {
  const long = LONG.includes(arm) && !opts.days;
  const cap = opts.days ?? (long ? CAP : SHORT);
  let day = 1; // the day being run; day 1 is the first
  // Everything below is one row per day.
  const D = {
    forms: [] as number[][], // bodies of each of Veer's forms
    gen: [] as number[], // median generation
    diet: [] as number[][], // small mouths: biters, non-biters, mixed, unclassed
    dietAll: [] as number[][], // the same over every body
    graze: [] as number[][], // every body, by mouthfuls of leaf
    hold: [] as number[][], // sum of `hold`: small mouths, large mouths
    up: [] as number[][], // sum of the number for up: small mouths, large mouths
    clump: [] as number[][], // bodies holding, held, and holding on to a host that has three or more holders
    ticks: [] as number[][], // body-ticks lived today: small mouths, large mouths
    matter: [] as number[][], // oil swallowed today: [form of eater × food]
    nips: [] as number[][], // mouthfuls today off bodies: [form of biter × form of bitten]
    prey: [] as number[][], // oil torn today in mouthfuls by small-mouthed bodies, off any body: [biter's class now, this mouthful counted × bitten body's class now]
    preyAll: [] as number[][], // the same by every body
    kids: [] as number[][], // bodies classed today, small-mouthed child of small-mouthed parent: [parent's class × own class]
    kidsAll: [] as number[][], // the same over every form
    kidsGraze: [] as number[][], // every form, classes by mouthfuls of leaf: [parent's class × own class]
    first: [] as number[][], // first holds on a body begun today, by the holder's own class once set: [n, on the parent, on what the parent held at its birth]
    holds: [] as number[][], // holds ended today: [form of holder × form of host × (n, ticks, mouthfuls, oil torn, oil saved in 65,536ths: the summed chances of a burn the holder's own steering would have cost)]
    ends: [] as number[][], // holds on bodies ended today, by how
    leafHolds: [] as number[][], // holds on leaves ended today: n, ticks, mouthfuls, oil torn, oil saved (65,536ths), let go, holder died, otherwise
    pairs: [] as number[][], // hosts followed from today: [form × (n, host alive, divided, dead, paired body alive, divided, dead)]
    lost: [] as number[], // holds chosen today for following that had no body to pair
    deaths: [] as number[][], // [form × (starved, swallowed, drained)]
    births: [] as number[][], // [form of parent × form of child]
  };
  const blank = () => ({
    matter: new Array(2 * FOODS.length).fill(0),
    nips: new Array(4).fill(0),
    prey: new Array(16).fill(0),
    preyAll: new Array(16).fill(0),
    kids: new Array(16).fill(0),
    kidsAll: new Array(16).fill(0),
    kidsGraze: new Array(16).fill(0),
    first: new Array(12).fill(0),
    holds: new Array(20).fill(0),
    ends: new Array(ENDS.length).fill(0),
    leafHolds: new Array(8).fill(0),
    ticks: [0, 0],
    pairs: new Array(14).fill(0),
    lost: 0,
    deaths: new Array(6).fill(0),
    births: new Array(4).fill(0),
  });
  // Tallies by the day an event belongs to. Pairs and late-named ends write
  // into an earlier day's row, so rows are kept until the run ends.
  const rows: ReturnType<typeof blank>[] = [blank(), blank()];
  const row = (d: number) => {
    while (rows.length <= d) rows.push(blank());
    return rows[d];
  };

  const known = new Map<number, Known>();
  const open = new Map<number, Hold>();
  const gone = new Map<number, [number, number]>(); // id of a body that died: [how, tick]
  const waiting = new Map<number, number[]>(); // host id: days of holds that ended on a host not yet named dead
  const pairs: Pair[] = [];
  const watched = new Map<number, Pair[]>();
  let unpaired = 0;
  const first = { hold: -1, bite: -1, drained: -1 };

  const classOnce = (b: Body) => {
    const k = known.get(b.id);
    if (!k || k.set >= 0) return k;
    k.set = classify(b.kept);
    k.graze = classify(b.kept, 3);
    if (k.parentClass < 4) {
      const r = row(day);
      r.kidsAll[k.parentClass * 4 + k.set]++;
      r.kidsGraze[k.parentGraze * 4 + k.graze]++;
      if (k.parentSmall && !large(b)) r.kids[k.parentClass * 4 + k.set]++;
    }
    // Its first hold, if it has had one, is counted against its own class,
    // on the day it began.
    if (k.firstDay) {
      const f = row(k.firstDay).first;
      f[k.set * 3]++;
      if (k.firstOn) f[k.set * 3 + k.firstOn]++;
    }
    return k;
  };
  const mark = (id: number, state: number) => {
    for (const p of watched.get(id) ?? []) {
      // The paired body is never the host, so an id is one side of a record.
      const i = p.ids[0] === id ? 0 : 1;
      if (state === DEAD || p.state[i] === ALIVE) p.state[i] = state;
    }
  };

  const tank = world(seed, {
    arm,
    ...(opts.founders ? { founders: opts.founders, mutate: false } : {}),
    probe: {
      bite(b, kind, _at, amount, victim) {
        const r = row(day);
        r.matter[large(b) * FOODS.length + FOODS.indexOf(kind)] += amount;
        if (kind !== "bite" && kind !== "leaf") return;
        const h = open.get(b.id);
        if (h) h.oil += amount;
        if (kind !== "bite") return;
        if (first.bite < 0) first.bite = tank.t;
        if (victim) {
          r.nips[large(b) * 2 + large(victim)]++;
          // Who is bitten: both by what they have kept so far, the biter
          // with this mouthful counted (the model reports a meal once it
          // is digested).
          const at = classify(b.kept) * 4 + classify(victim.kept);
          r.preyAll[at] += amount;
          if (!large(b)) r.prey[at] += amount;
        }
      },
      hold(b, on) {
        if (first.hold < 0) first.hold = tank.t;
        const body = "oil" in on;
        open.set(b.id, { day, since: tank.t, host: on.id, leaf: !body, holder: large(b), hosted: body ? large(on as Body) : 0, oil: 0 });
        const k = known.get(b.id);
        if (k && !k.firstDay && body) {
          k.firstDay = day;
          k.firstOn = k.parent === on.id ? 1 : k.parentHost && k.parentHost === on.id ? 2 : 0;
          // A body classed before it ever held is counted now; one not yet
          // classed is counted when its class is set.
          if (k.set >= 0) {
            const f = row(day).first;
            f[k.set * 3]++;
            if (k.firstOn) f[k.set * 3 + k.firstOn]++;
          }
        }
        if (!body || key(seed ^ 0x5e1f, tank.t, b.id) % ONE_IN) return;
        // The host is followed for a day beside the unheld body of its own
        // form whose oil is nearest (ties to the lower id).
        const host = on as Body,
          form = large(host);
        let best: Body | undefined,
          gap = Infinity;
        for (const q of tank.bodies) {
          if (q.dead || q === host || q === b || q.riders || q.grip || large(q) !== form) continue;
          const d = Math.abs(q.oil - host.oil);
          if (d < gap || (d === gap && q.id < best!.id)) (best = q), (gap = d);
        }
        if (!best) {
          row(day).lost++;
          unpaired++;
          return;
        }
        const p: Pair = { day, due: tank.t + DAY, form, ids: [host.id, best.id], state: [ALIVE, ALIVE] };
        pairs.push(p);
        for (const id of p.ids) watched.set(id, [...(watched.get(id) ?? []), p]);
      },
      release(b, why) {
        const h = open.get(b.id);
        if (!h) throw Error("A hold ended that never began");
        open.delete(b.id);
        const r = row(day);
        if (h.leaf) {
          r.leafHolds[0]++;
          r.leafHolds[1] += tank.t - h.since;
          r.leafHolds[2] += b.nips;
          r.leafHolds[3] += h.oil;
          r.leafHolds[4] += b.saved;
          r.leafHolds[why === "let go" ? 5 : why === "holder gone" ? 6 : 7]++;
          return;
        } else {
          const at = (h.holder * 2 + h.hosted) * 5;
          r.holds[at]++;
          r.holds[at + 1] += tank.t - h.since;
          r.holds[at + 2] += b.nips;
          r.holds[at + 3] += h.oil;
          r.holds[at + 4] += b.saved;
        }
        if (why === "let go") r.ends[0]++;
        else if (why === "holder gone") r.ends[1]++;
        else {
          const how = gone.get(h.host);
          if (how) r.ends[2 + how[0]]++;
          else waiting.set(h.host, [...(waiting.get(h.host) ?? []), day]);
        }
      },
      birth(parent, child) {
        const p = classOnce(parent);
        known.set(child.id, {
          parent: parent.id,
          parentClass: p ? p.set : 4,
          parentGraze: p ? p.graze : 4,
          parentSmall: !large(parent),
          parentHost: parent.grip === 1 ? parent.holds : 0,
          set: -1,
          graze: -1,
          firstDay: 0,
          firstOn: 0,
        });
        row(day).births[large(parent) * 2 + large(child)]++;
        mark(parent.id, DIVIDED);
      },
      death(b, cause) {
        classOnce(b);
        known.delete(b.id);
        const how = cause === "starved" ? 0 : cause === "eaten" ? 1 : 2;
        if (how === 2 && first.drained < 0) first.drained = tank.t;
        row(day).deaths[large(b) * 3 + how]++;
        gone.set(b.id, [how, tank.t]);
        for (const d of waiting.get(b.id) ?? []) row(d).ends[2 + how]++;
        waiting.delete(b.id);
        mark(b.id, DEAD);
      },
    },
  });
  for (const m of tank.bodies) known.set(m.id, { parent: 0, parentClass: 4, parentGraze: 4, parentSmall: !large(m), parentHost: 0, set: -1, graze: -1, firstDay: 0, firstOn: 0 });

  const series = [],
    lists: Record<number, number[][]> = {};
  let extinct = -1,
    reached = -1,
    ran = 0,
    settled = 0;
  const settle = (now: number) => {
    // Pairs come due in the order they were made.
    while (settled < pairs.length && pairs[settled].due <= now) {
      const p = pairs[settled++];
      const r = row(p.day).pairs,
        at = p.form * 7;
      r[at]++;
      r[at + 1 + p.state[0]]++;
      r[at + 4 + p.state[1]]++;
      for (const id of p.ids) {
        const rest = (watched.get(id) ?? []).filter((q) => q !== p);
        if (rest.length) watched.set(id, rest);
        else watched.delete(id);
      }
    }
  };
  for (; day <= cap; day++) {
    row(day);
    const lived = row(day).ticks;
    for (let i = 0; i < DAY && extinct < 0; i++) {
      // A body-tick is a body alive going into a tick: the bodies that could
      // act in it. One born in a tick has not lived it; one that dies in it has.
      for (const m of tank.bodies) lived[large(m)]++;
      tank.step();
      settle(tank.t);
      if (!tank.bodies.length) extinct = tank.t;
      // The names of the dead are only needed by holders that find out a
      // tick late.
      if (gone.size > 4096) for (const [id, [, t]] of gone) if (t < tank.t - 2) gone.delete(id);
    }
    // An empty tank's clock has stopped. What became of the hosts it was
    // following is known all the same, and is settled on the calendar.
    if (extinct >= 0) settle(day * DAY);
    tank.check();
    const b = tank.bodies;
    const forms = [0, 0, 0],
      diet = [0, 0, 0, 0],
      dietAll = [0, 0, 0, 0],
      graze = [0, 0, 0, 0],
      hold = [0, 0],
      up = [0, 0],
      clump = [0, 0, 0];
    for (const m of b) {
      const c = large(m);
      forms[typeOf(m)]++;
      const k = classify(m.kept);
      dietAll[k]++;
      if (!c) diet[k]++;
      graze[classify(m.kept, 3)]++;
      hold[c] += m.hold;
      up[c] += m.up;
      if (m.grip) clump[0]++;
      if (m.riders) clump[1]++;
      if (m.riders >= 3) clump[2] += m.riders;
    }
    D.forms.push(forms);
    D.gen.push(median(b.map((m) => m.gen)));
    D.diet.push(diet);
    D.dietAll.push(dietAll);
    D.graze.push(graze);
    D.hold.push(hold);
    D.up.push(up);
    D.clump.push(clump);
    if (day % 10 === 0) {
      const by = [0, 1].map((c) => b.filter((m) => large(m) === c));
      series.push({
        day,
        bodies: b.length,
        adult: by.map((l) => fix(mean(l.map((m) => m.adult)), 2)),
        mouth: by.map((l) => fix(mean(l.map((m) => m.mouth)), 2)),
        pace: by.map((l) => fix(mean(l.map((m) => m.pace)), 2)),
        weights: by.map((l) => WEIGHTS.map((k) => fix(mean(l.map((m) => m[k])), 2))),
        hold: by.map((l) => fix(mean(l.map((m) => m.hold)), 2)),
        // Height from 0 at the sand to 1 at the surface: the median body, or
        // null where the form has no bodies. Not rounded: the tables take a
        // median over tanks and round that.
        height: by.map((l) => (l.length ? median(l.map((m) => m.y)) / H : null)),
        oil: b.reduce((s, m) => s + m.oil, 0),
        motes: tank.motes.length,
        plants: tank.sites.reduce((s, p) => s + p.mass, 0),
      });
    }
    ran = day;
    if (reached < 0 && D.gen[day - 1] >= TARGET) reached = day;
    const last = long ? day >= cap || (reached > 0 && day >= SHORT) : day >= cap;
    if (day === SHORT >> 1 || day === SHORT || last)
      lists[day] = b.map((m) => [typeOf(m), m.adult, m.mouth, m.pace, m.food, m.small, m.large, m.up, m.roam, m.hold, layer(m.y), m.gen, m.oil, m.grip, m.riders, ...m.kept, m.founder]);
    if (last) break;
  }
  // Holds still open are counted, and so are followed hosts whose day was
  // not over: neither is scored.
  let openHolds = 0,
    openTicks = 0;
  for (const h of open.values()) {
    openHolds++;
    openTicks += tank.t - h.since;
  }
  for (const days of waiting.values()) for (const d of days) row(d).ends[5]++;
  for (let d = 1; d <= ran; d++) {
    const r = row(d);
    D.matter.push(r.matter);
    D.nips.push(r.nips);
    D.prey.push(r.prey);
    D.preyAll.push(r.preyAll);
    D.kids.push(r.kids);
    D.kidsAll.push(r.kidsAll);
    D.kidsGraze.push(r.kidsGraze);
    D.ticks.push(r.ticks);
    D.first.push(r.first);
    D.holds.push(r.holds);
    D.ends.push(r.ends);
    D.leafHolds.push(r.leafHolds);
    D.pairs.push(r.pairs);
    D.lost.push(r.lost);
    D.deaths.push(r.deaths);
    D.births.push(r.births);
  }
  console.log(
    JSON.stringify({
      job: opts.job ?? "run",
      rehearsal: REHEARSAL,
      source: SOURCE,
      arm,
      seed,
      ...opts.extra,
      long,
      target: TARGET,
      cap,
      short: SHORT,
      days: ran,
      reached,
      extinct,
      first,
      daily: D,
      series,
      lists,
      open: { holds: openHolds, ticks: openTicks, pairs: pairs.length - settled, unpaired },
      totalBirths: tank.births,
      totalDeaths: tank.deaths,
      hash: tank.hash(),
    }),
  );
}

if (import.meta.main) {
  const [job, a, b, c, d, e] = ARGS;
  const flag = REHEARSAL ? "--rehearsal " : "";
  if (job === "--list") {
    // The long arms first, seed by seed, so a part of the panel is whole seeds.
    for (const seed of SEEDS) for (const arm of LONG) console.log(flag + "solo " + arm + " " + seed);
    for (const seed of SEEDS) for (const arm of BRIEF) console.log(flag + "solo " + arm + " " + seed);
  } else if (job === "solo") grow(a as Arm, +b, c ? { days: +c } : {});
  else if (job === "planted")
    // The measure's own check (gate 3): half the founders are given a hold
    // and a mouth, half are ordinary, and nothing inherited changes.
    grow(a as Arm, +b, {
      days: +e || 50,
      job: "planted",
      extra: { planted: { hold: +c, mouth: +d } },
      founders: [
        { genome: { ...FOUNDER, hold: +c, mouth: +d }, count: 80 },
        { genome: FOUNDER, count: 80 },
      ],
    });
  else throw Error("Unknown job");
}
