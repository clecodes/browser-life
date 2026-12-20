import { H, cos } from "../../apps/lab/src/tidepool/water.ts";
import type { Body } from "../../apps/lab/src/neritic/model.ts";

export function neighbors() {
  const out = {
    near: 0,
    far: 0,
    n: 0,
    f: 0,
    enter: 0,
    turn: 0,
    bins: Array.from({ length: 16 }, () => [0, 0]),
  };
  let last = new Map<string, number>();
  function sample(bodies: Body[]) {
    const now = new Map<string, number>();
    for (const [i, a] of bodies.entries())
      for (let j = 0; j < i; j++) {
        const b = bodies[j],
          depth = Math.floor((a.y * 4) / H);
        if (a.family === b.family || depth !== Math.floor((b.y * 4) / H))
          continue;
        const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
        const angle = cos(a.heading - b.heading) / 1024;
        const id = a.id + "/" + b.id;
        if (d < 600 ** 2) {
          out.n++;
          out.near += angle;
          const before = last.get(id);
          if (before !== undefined) {
            const bin =
              out.bins[depth * 4 + Math.min(3, Math.floor((1 + before) * 2))];
            bin[0]++;
            bin[1] += angle - before;
            out.enter++;
            out.turn += angle - before;
          }
        } else {
          now.set(id, angle);
          if (d > 1200 ** 2) {
            out.f++;
            out.far += angle;
          }
        }
      }
    last = now;
  }
  return { out, sample };
}
