import { key } from "../../wake/water.ts";
import { mobile, type Copy } from "./06.ts";
import type { Spec } from "../measure.ts";
export function schedule(seed: number, arm: string, end: number) {
  const hazard = new Int32Array(end + 1),
    width = arm === "blocks" ? 12 : 1;
  for (let i = 0; i < end; i += 192) {
    const list = Array.from({ length: 192 / width }, (_, j) => j);
    if (arm === "blocks" || arm === "scrambled") {
      const k = (j: number) => key(seed, i, 830000 + j);
      list.sort((a, b) => k(a) - k(b) || a - b);
    }
    list.forEach((v, j) =>
      hazard.fill(
        arm === "constant" ? 100 : v * width >= 144 ? 388 : 4,
        i + 1 + j * width,
        i + 1 + (j + 1) * width,
      ),
    );
  }
  return hazard;
}
export const spec: Spec = {
  name: "Tempering",
  question: "Can a change in the water free a copy to build again?",
  arms: ["periodic", "constant", "scrambled", "blocks", "original", "blind"],
  contrasts: [
    ["periodic", "constant"],
    ["periodic", "scrambled"],
    ["periodic", "blocks"],
    ["periodic", "original"],
    ["periodic", "blind"],
  ],
  first: 27001,
  n: 24,
  create(seed, arm) {
    const end = 9600,
      r = schedule(seed, arm, end);
    let high = 0,
      serial = 0;
    const words = new Set<string>();
    const sim = mobile(seed, {
      end,
      blind: arm === "blind",
      rung: arm === "original" ? undefined : (_, t) => r[t],
      onCopy(x: Copy) {
        if (x.depth >= 2 && x.released > end / 2) {
          serial++;
          if (arm !== "original" && r[x.released] === 388) high++;
          words.add(x.sequences.at(-1)!);
        }
      },
    });
    return {
      ...sim,
      caption: () =>
        (arm === "original"
          ? "Natural heat"
          : "Rung loss " + r[sim.w.sea.t] + " / 1,024") +
        " · " +
        sim.caption!(),
      extras: () => ({
        ...sim.extras!(),
        high,
        words: words.size,
        twice: +(serial >= 2),
      }),
    };
  },
};
