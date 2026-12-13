import { cap, update } from "./trust.ts";

export type Sign = -1 | 1;
export const histories: Record<"steady" | "shifting", Sign[]> = {
  steady: [1, 1, 1, 1, 1, 1],
  shifting: [1, -1, -1, -1, 1, 1],
};
export function response(code: number, samples: Sign[], sent = 3) {
  return samples.reduce<number[]>(
    (trace, d, index) => {
      trace.push(update(code, trace.at(-1)!, d, index + 1));
      return trace;
    },
    [cap(code, sent)],
  );
}

// Score the forecast of actual water, before learning from that very cue.
// There are 7^k equally likely ways to realise a mask with k clean cues.
// A zero weight guesses by a fair, independent coin. Integrate it out.
export function accuracy(code: number, signs: Sign[]) {
  let total = 0;
  for (let mask = 0; mask < 2 ** signs.length; mask++) {
    let w = cap(code, 3),
      ways = 1,
      points = 0;
    for (const [index, sign] of signs.entries()) {
      const noisy = !!(mask & (1 << index));
      const d = noisy ? (-sign as Sign) : sign;
      if (!noisy) ways *= 7;
      points += w === 0 ? 0.5 : +(Math.sign(w) === d);
      w = update(code, w, d, index + 1);
    }
    total += ways * points;
  }
  return total / (8 ** signs.length * signs.length);
}
const column = (fn: (g: number) => number) =>
  Array.from({ length: 16 }, (_, g) => fn(g));
export const assays: Record<string, number[]> = {
  steady: column((g) => accuracy(g, histories.steady)),
  shifting: column((g) => accuracy(g, histories.shifting)),
  cap: column((g) => g & 3),
  fade: column((g) => (g >> 2) & 1),
  gain: column((g) => g >> 3),
  one: column((g) => +(response(g, [-1])[1] < 0)),
  two: column((g) => +(response(g, [-1, -1])[2] < 0)),
  interruption: column((g) => +(response(g, [1, 1, -1])[3] > 0)),
  repeat: column((g) => +(response(g, [-1, -1, -1])[3] > 0)),
};
