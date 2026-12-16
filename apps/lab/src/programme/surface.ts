import type { Contacts, Surface } from "./rounds/06.ts";
import type { Deposit, Rail, Worksite } from "./relay-types.ts";
import { heat, key, N, points, shift, sun } from "../wake/water.ts";
import { response, rough } from "../undertow/tide.ts";

export const FORK = 5760,
  EAST = points.map((_, i) => shift(i, 0)),
  WEST = points.map((_, i) => shift(i, 3));
export const spaces = (i: number) => [i, EAST[i], EAST[EAST[i]]];
type Contact = [u: number, v: number, birth: number, vertical: boolean];
type Source = Deposit & { bonds: Contact[] };
type Anchor = Rail & { source: Source; supported: boolean };
const SIZE = 385,
  CAP = 192;
export function surface(
  seed: number,
  arm: string,
  only?: number,
  audit?: (state: string) => void,
) {
  let c: Contacts,
    t = 0,
    light = 0;
  const rails = new Map<number, Anchor>(),
    targets: Worksite[] = [];
  const charge = new Uint16Array(SIZE),
    code = new Uint8Array(SIZE),
    until = new Int32Array(SIZE),
    bornAt = new Int32Array(SIZE),
    assistedBy = new Int32Array(SIZE);
  let dose = 0,
    lost = 0,
    paid = 0,
    spent = 0,
    offers = 0,
    inherited = 0,
    mutations = 0,
    forkHash = 0;
  let uses = 0,
    cut = 0,
    braced = 0,
    redirected = 0,
    held = 0;
  const cfg = { seed };
  function row(bits: number, site: number) {
    const cue = rough(cfg, t, site);
    return response(bits, t > FORK && arm === "invert" ? !cue : cue, "inherit");
  }
  // Observer only. Record the whole component at the start of this tick,
  // including weak contacts, with the paying bond first.
  function source(u: number): Source {
    const grains = [u, c.east[u]],
      seen = new Set(grains),
      bonds: Contact[] = [];
    for (const i of grains) {
      const v = c.east[i],
        r = c.pair[i];
      if (v) bonds.push([i, v, c.birth[i], false]);
      if (r > i) bonds.push([i, r, c.weak[i], true]);
      for (const j of [c.west[i], v, r]) {
        if (j && !seen.has(j)) {
          seen.add(j);
          grains.push(j);
        }
      }
    }
    return {
      id: t * SIZE + u,
      site: c.pos[u],
      born: t,
      grains,
      code: code[u],
      bonds,
    };
  }
  function gone(s: Source) {
    return s.bonds.every(([u, v, b, w]) =>
      w
        ? c.pair[u] !== v || c.weak[u] !== b
        : c.east[u] !== v || c.birth[u] !== b,
    );
  }
  function mobileAt(site: number) {
    return c.east[c.grid[site]] !== 0;
  }
  function freeze() {
    // Roots are a pre-intervention sample. No search for successful outcomes.
    const rank = (i: number) => key(seed, FORK, 1400000 + i);
    const order = points
      .map((_, i) => i)
      .sort((a, b) => rank(a) - rank(b) || a - b);
    const used = new Set<number>(),
      occupied = new Set<number>();
    for (const i of order) {
      if (rails.has(i) || mobileAt(i)) {
        occupied.add(i);
        occupied.add(EAST[i]);
      }
    }
    const empty = order.filter(
      (i) => !occupied.has(i) && !occupied.has(EAST[i]),
    );
    const room = (j: number) => !used.has(j) && !used.has(EAST[j]);
    for (const i of order) {
      const a = rails.get(i),
        b = rails.get(EAST[i]);
      if (!a || !b || mobileAt(i) || mobileAt(EAST[i])) continue;
      const left = a.source,
        right = b.source;
      if (left.born === right.born || !gone(left) || !gone(right)) continue;
      const sites = spaces(i);
      if (
        sites.some(
          (j) =>
            used.has(j) ||
            left.grains.includes(c.grid[j]) ||
            right.grains.includes(c.grid[j]),
        )
      )
        continue;
      if (left.grains.some((g) => right.grains.includes(g))) continue;
      const layer = points[i].h;
      const x = empty.find((j) => points[j].h === layer && room(j));
      if (x === undefined) continue;
      const y = empty.find(
        (j) =>
          points[j].h === layer &&
          room(j) &&
          j !== x &&
          WEST[x] !== j &&
          EAST[x] !== j,
      );
      if (y === undefined) continue;
      for (const j of [...sites, x, EAST[x], y, EAST[y]]) used.add(j);
      targets.push({ site: i, left, right, destinations: [x, y], spans: [] });
    }
    const hash = (v: number) => {
      forkHash = Math.imul(forkHash ^ v, 16777619) >>> 0;
    };
    for (let i = 1; i < SIZE; i++) {
      for (const x of [
        c.pos[i],
        c.east[i],
        c.pair[i],
        c.birth[i],
        c.weak[i],
        charge[i],
        code[i],
        until[i],
      ])
        hash(x);
    }
    for (const [i, a] of rails) {
      for (const x of [i, a.energy, +a.hard, a.source.id]) {
        hash(x);
      }
    }
    for (const job of targets) {
      for (const x of [job.site, ...job.destinations]) {
        hash(x);
      }
    }
    // The light-weight panel hash is only a cross-check. Offline audit
    // compares the full contributor graphs, stores, stamps and counters.
    audit?.(
      JSON.stringify({
        seed,
        t,
        light,
        charge,
        code,
        until,
        bornAt,
        assistedBy,
        rails: [...rails],
        targets,
        ledger: account(),
      }),
    );
    for (const job of targets) {
      if (
        only !== undefined &&
        job.site !== (only === -1 ? targets[0]?.site : only)
      )
        continue;
      for (const [k, i] of [job.site, EAST[job.site]].entries()) {
        if (!arm.endsWith(k ? "Right" : "Left") && !arm.endsWith("Both")) {
          continue;
        }
        const a = rails.get(i)!;
        if (arm.startsWith("move")) {
          const j = job.destinations[k];
          if (rails.has(j)) throw Error("Occupied displacement");
          rails.delete(i);
          rails.set(j, a);
        } else if (arm.startsWith("mute")) a.muted = true;
      }
    }
  }
  function remove(i: number, a: Anchor) {
    lost += a.energy;
    rails.delete(i);
  }
  function spend(a: Anchor, amount: number) {
    a.energy -= amount;
    lost += amount;
    spent += amount;
  }
  const rules: Surface = {
    init(data) {
      c = data;
    },
    start(now) {
      t = now;
      light = 1 + Math.min(3, sun(t) >> 8);
      const temp = heat(t);
      // Charge and harden against the same geometry before any weathering.
      for (let u = 1; u < SIZE; u++) {
        if (c.east[u]) {
          const v = Math.min(light, CAP - charge[u]);
          charge[u] += v;
          dose += v;
        }
      }
      for (const [i, a] of rails) {
        const v = Math.min(light, CAP - a.energy);
        a.energy += v;
        dose += v;
        if (
          !a.hard &&
          a.energy === CAP &&
          (a.supported ||
            rails.has(WEST[i]) ||
            rails.has(EAST[i]) ||
            mobileAt(i))
        )
          a.hard = true;
      }
      for (const [i, a] of rails) {
        const wear = a.hard ? 22 + (temp >> 6) : 480 + (temp >> 2);
        if ((key(seed, t, 1410000 + i) & 65535) < wear) {
          remove(i, a);
          continue;
        }
        if (!rough(cfg, t, i) || (key(seed, t, 1420000 + i) & 511) !== 0) {
          continue;
        }
        const choice = row(a.source.code, i) >> 1;
        if (choice === 2 && a.energy >= 16) {
          spend(a, 16);
          braced++;
        } else if (choice === 1 || (key(seed, t, 1430000 + i) & 3) === 0) {
          remove(i, a);
          cut++;
        }
      }
    },
    drop(u) {
      const site = c.pos[u],
        q = charge[u];
      charge[u] = 0;
      until[u] = 0;
      if (q >= 64 && row(code[u], site) & 1 && !rails.has(site)) {
        const supported = !!(c.west[u] || c.east[c.east[u]]);
        rails.set(site, {
          source: source(u),
          energy: q,
          hard: false,
          muted: false,
          supported,
        });
        offers++;
        paid += q;
      } else lost += q;
    },
    held(u) {
      return until[u] > t;
    },
    accept(u, _v, draw, rate) {
      assistedBy[u] = 0;
      until[u] = 0;
      if (draw < rate) return true;
      const i = c.pos[u];
      // Direct contacts have priority. A redirect reaches the next port only.
      let a = rails.get(i);
      if (a && row(a.source.code, i) >> 1 === 3) a = undefined;
      if (!a) {
        const other = rails.get(WEST[i]);
        if (!other || row(other.source.code, WEST[i]) >> 1 !== 3) {
          return false;
        }
        a = other;
      }
      if (a.energy < 32 || draw >= rate + (a.hard ? 192 : 48)) return false;
      spend(a, 32);
      if (a.muted) return false;
      uses++;
      if (a !== rails.get(i)) redirected++;
      assistedBy[u] = a.source.id;
      if (arm !== "noHold" || t <= FORK) {
        until[u] = t + 25;
        held++;
      }
      return true;
    },
    joined(u, template) {
      bornAt[u] = c.pos[u];
      const r = key(seed, t, 1440000 + u);
      if (template) {
        code[u] = code[template];
        inherited++;
        if ((r & 3) === 0) {
          code[u] ^= 1 << ((r >>> 2) % 6);
          mutations++;
        }
      } else code[u] = r & 63;
    },
  };
  function account() {
    let stored = 0,
      hard = 0;
    for (let u = 1; u < SIZE; u++) {
      if (charge[u] > CAP || (!c.east[u] && charge[u])) {
        throw Error("Invalid mobile charge");
      }
      stored += charge[u];
    }
    const ids = new Set<number>();
    for (const [i, a] of rails) {
      if (
        ids.has(a.source.id) ||
        i < 0 ||
        i >= N ||
        a.energy < 0 ||
        a.energy > CAP
      )
        throw Error("Invalid fixed contact");
      ids.add(a.source.id);
      stored += a.energy;
      if (a.hard) hard++;
    }
    const residual = dose - stored - lost;
    if (residual) throw Error("Unbalanced work");
    return {
      dose,
      stored,
      lostCharge: lost,
      spent,
      paid,
      residual,
      rails: rails.size,
      hard,
      offers,
      inherited,
      mutations,
      uses,
      cut,
      braced,
      redirected,
      held,
      targets: targets.length,
      forkHash,
    };
  }
  return {
    rules,
    targets,
    rails,
    account,
    freeze,
    at: () => c,
    bornAt,
    assistedBy,
    // Rhythm pays for timed actions from the same mobile stores, before
    // any remaining work can pass to the fixed layer.
    charge,
    debit(u: number, amount: number) {
      if (!Number.isInteger(amount) || amount <= 0 || !c.east[u] || charge[u] < amount)
        return false;
      charge[u] -= amount;
      lost += amount;
      spent += amount;
      return true;
    },
  };
}
