import { key } from "../tidepool/water.ts";
import type { Mode } from "./model.ts";
// All final live +2 carriers of 3701..04 in identifier order.
// id, power, weave, contact coefficient, reserve response
export const donors = [
  [
    [126, 10, 4, 10, 2],
    [148, 12, 16, 8, 0],
    [150, 10, 8, 10, 0],
    [156, 10, 12, 8, 0],
    [157, 10, 4, 10, 2],
    [159, 12, 8, 10, 0],
  ],
  [
    [80, 12, 4, 8, 2],
    [138, 12, 4, 6, 2],
    [154, 12, 4, 10, 2],
    [165, 14, 0, 12, 2],
    [212, 12, 4, 10, 2],
    [227, 12, 4, 8, 0],
  ],
  [
    [150, 12, 12, 8, 2],
    [164, 14, 16, 2, 2],
    [173, 12, 12, 8, 0],
    [175, 12, 8, 8, 0],
    [177, 12, 16, 8, 0],
    [185, 8, 8, 4, 4],
  ],
  [
    [155, 12, 8, 4, 2],
    [166, 12, 8, 2, 2],
    [180, 12, 8, 0, 4],
    [181, 8, 12, 8, 0],
    [184, 6, 12, 8, 2],
    [186, 14, 8, 4, 2],
  ],
];
export function planting(seed: number, arm: Mode) {
  const second = seed >= 3811 && seed <= 3814;
  const environment = second ? seed - 10 : seed;
  const source = (environment + 3) % 4;
  const slots = Array.from({ length: 36 }, (_, i) => i).sort(
    (a, b) => key(environment, 381, a) - key(environment, 381, b) || a - b,
  );
  return {
    environment,
    source,
    founders: slots.map((_, i) => {
      const rank = slots.indexOf(i),
        marked = rank % 6 === +second;
      const [id, power, weave, a, b] = donors[source][Math.floor(rank / 6)];
      const gain =
        arm === "off"
          ? 0
          : arm === "redraw"
            ? 2
            : marked === (arm === "live")
              ? 2
              : 0;
      return { marked, id, power, weave, a, b, gain, pigment: 8 };
    }),
  };
}
