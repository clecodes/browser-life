// Keys are one-based gallery rounds. Ticks refer to the event itself.
type Episode = { seed: number; tick: number; caption: string };
export const episodes: Partial<Record<number, Episode>> = {
  1: {seed: 104, tick: 2148, caption: "Look for paired rings as one swimmer splits into two."},
  2: {seed: 201, tick: 1988, caption: "Watch a bud separate among the glowing food particles."},
  3: {seed: 301, tick: 11570, caption: "Swimmer 134 buds a stronger rower. Neither carries pigment."},
  4: {seed: 401, tick: 12395, caption: "Swimmer 72 releases a bud with more pigment. Watch its sails grow."},
  5: {seed: 501, tick: 11505, caption: "Look for a tiny drifting pearl as swimmer 82 releases its bud."},
};
