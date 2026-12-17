import { N, X, cos, sin, clip, type Water } from "../tidepool/water.ts";
import type { Mode } from "./model.ts";

const vector = () => [new Int32Array(N), new Int32Array(N), new Int32Array(N)];
export function yaw(f: Water, i: number, j: number, heading: number) {
  const side =
    (f.w[i] - f.w[j]) * cos(heading) - (f.u[i] - f.u[j]) * sin(heading);
  return clip(Math.round(side / 4096), -5, 5);
}
export function wake(arm: Mode) {
  const pending = vector(),
    last = vector();
  let delivered = 0;
  function pulse(
    front: number,
    tail: number,
    heading: number,
    thrust: number,
    rise: number,
  ) {
    if (arm === "off" || front === tail) return;
    const shift = (i: number) =>
      arm === "redraw" ? i - (i % X) + ((i + 6) % X) : i;
    const i = shift(front),
      j = shift(tail);
    const force = [
      (thrust * cos(heading)) / 1024,
      rise,
      (thrust * sin(heading)) / 1024,
    ];
    for (let k = 0; k < 3; k++) {
      const a = Math.round(force[k] / 3) * (arm === "clone" ? -1 : 1);
      pending[k][i] += a;
      pending[k][j] -= a;
    }
  }
  function apply(f: Water) {
    const current = [f.u, f.v, f.w];
    for (let k = 0; k < 3; k++) {
      let sum = 0;
      for (let i = 0; i < N; i++) {
        const amount = pending[k][i];
        current[k][i] += amount;
        delivered += Math.abs(amount);
        sum += amount;
        last[k][i] = amount;
      }
      if (sum !== 0) throw Error("Unbalanced wake");
      pending[k].fill(0);
    }
  }
  return {
    pending,
    last,
    pulse,
    apply,
    get delivered() {
      return delivered;
    },
  };
}
