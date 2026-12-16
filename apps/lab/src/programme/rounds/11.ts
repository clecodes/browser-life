import { type Copy, type Frame, mobile } from "./06.ts";
import { schedule } from "./07.ts";
import { arms, type Relay, type Span, type Worksite } from "../relay-types.ts";
import { EAST, FORK, spaces, surface } from "../surface.ts";
import type { Spec } from "../measure.ts";

export const DEADLINE = 7680;
const fresh = (job: Worksite, ids: number[]) =>
  ids.every(
    (g) => !job.left.grains.includes(g) && !job.right.grains.includes(g),
  );

// This observer sees addresses at formation, not just the current location of
// a moving fragment. It never feeds back into either contact rule.
export function monitor(bed: ReturnType<typeof surface>) {
  const jobs = new Map<number, Worksite>();
  const active = new Map<Span, Worksite>();
  const qualified = new Map<number, Array<[Span, Worksite]>>();
  function start(f: Frame, a: number) {
    const b = f.east[a],
      d = f.east[b];
    if (!d || f.birth[a] <= FORK || f.birth[b] <= FORK) return;
    const i = bed.at().pos[a],
      job = jobs.get(i);
    if (!job || bed.bornAt[a] !== i || bed.bornAt[b] !== EAST[i]) return;
    const ids = [a, b, d];
    if (!fresh(job, ids)) return;
    const s = {
      ids,
      births: [f.birth[a], f.birth[b]],
      built: f.t,
      assisted:
        bed.assistedBy[a] === job.left.id && bed.assistedBy[b] === job.right.id,
    };
    job.spans.push(s);
    active.set(s, job);
  }
  function inspect(f: Frame) {
    const t = f.t;
    if (t % 192 === 0) bed.account();
    if (t === FORK) {
      bed.freeze();
      for (const j of bed.targets) jobs.set(j.site, j);
    }
    if (t <= FORK) return;
    if (t <= DEADLINE) {
      for (const u of f.recent) {
        start(f, u);
        // If both bonds were born this tick the western one visits the span.
        if (f.west[u] && f.birth[f.west[u]] !== t) start(f, f.west[u]);
      }
    }
    const pos = bed.at().pos;
    for (const [s, j] of active) {
      const [a, b, d] = s.ids;
      if (
        f.east[a] !== b ||
        f.east[b] !== d ||
        s.births[0] !== f.birth[a] ||
        s.births[1] !== f.birth[b]
      ) {
        s.ended = t;
        active.delete(s);
        continue;
      }
      if (s.departed || t > DEADLINE) continue;
      const loc = spaces(j.site);
      if (s.ids.some((g) => loc.includes(pos[g]))) {
        s.left = undefined;
        continue;
      }
      s.left ??= t;
      if (t - s.left === 23) {
        s.departed = t;
        const list = qualified.get(a) ?? [];
        list.push([s, j]);
        qualified.set(a, list);
      }
    }
  }
  function onCopy(x: Copy) {
    const mom = x.ids.slice(-6, -3),
      kid = x.ids.slice(-3);
    for (const [s, j] of qualified.get(mom[0]) ?? []) {
      if (
        s.copied ||
        !s.ids.every((u, i) => u === mom[i]) ||
        (s.ended && s.ended <= x.formed)
      )
        continue;
      if (!x.first || x.first <= s.departed! || !fresh(j, kid)) continue;
      const loc = spaces(j.site);
      if (
        kid
          .slice(0, 2)
          .some(
            (u) =>
              loc.includes(bed.bornAt[u]) || loc.includes(EAST[bed.bornAt[u]]),
          )
      )
        continue;
      s.copied = x.released;
      s.child = kid;
      s.childBirths = kid.slice(0, 2).map((u) => bed.at().birth[u]);
    }
  }
  return { inspect, onCopy };
}
export function outcomes(targets: Worksite[]) {
  let departed = 0,
    assisted = 0,
    copied = 0,
    assistedCopies = 0,
    spans = 0,
    reused = 0;
  for (const j of targets) {
    spans += j.spans.length;
    const lines = j.spans.filter((s) => s.departed);
    if (lines.length) departed++;
    if (lines.some((s) => s.assisted)) assisted++;
    if (lines.some((s) => s.copied)) copied++;
    if (lines.some((s) => s.assisted && s.copied)) assistedCopies++;
    if (
      lines.some((s) =>
        lines.some(
          (b) =>
            b.births.every((t) => t > s.departed!) &&
            b.ids.every((g) => !s.ids.includes(g)),
        ),
      )
    )
      reused++;
  }
  return { spans, departed, assisted, copied, assistedCopies, reused };
}

export function relay(
  seed: number,
  arm: string,
  only?: number,
  audit?: (state: string) => void,
): Relay {
  if (!arms.some((a) => a === arm)) throw Error("Unknown Relay policy");
  const end = 9600,
    r = schedule(seed, "periodic", end),
    bed = surface(seed, arm, only, audit);
  const loss = new Uint8Array(385).fill(5);
  const sim = mobile(seed, {
    end,
    loss: () => loss,
    rung: (_, t) => r[t],
    surface: bed.rules,
    audit: audit ? { tick: FORK, snapshot: audit } : undefined,
    ...monitor(bed),
  });
  return {
    ...sim,
    types: sim.types!,
    rails: bed.rails,
    targets: bed.targets,
    check() {
      sim.check();
      bed.account();
    },
    extras() {
      const first = bed.targets[0],
        single = outcomes(first ? [first] : []);
      return {
        ...sim.extras!(),
        ...bed.account(),
        ...outcomes(bed.targets),
        firstSite: first?.site ?? -1,
        firstDeparted: single.departed,
        firstCopied: single.copied,
      };
    },
  };
}
// Supplemental intervention for a replay. Passive weather, stored charge
// and the counter draw are untouched. Only the catalytic benefit is lost.
export function missPayment(sim: Relay, site: number) {
  const rail = sim.rails.get(site);
  if (!rail || rail.muted) throw Error("Expected an active deposit");
  const before = rail.energy;
  rail.muted = true;
  try {
    sim.step();
    return { before, after: rail.energy };
  } finally {
    rail.muted = false;
  }
}

export const spec: Spec = {
  name: "Relay",
  question:
    "Can two vanished structures leave a site where fresh pieces build and depart together?",
  arms: [...arms],
  contrasts: arms.slice(1).map((a) => ["intact", a]),
  first: 31001,
  n: 48,
  create: relay,
};
