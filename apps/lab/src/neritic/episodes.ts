// Keys are one-based gallery rounds. Ticks refer to the event itself.
type Episode = { seed: number; tick: number; caption: string };
export const episodes: Partial<Record<number, Episode>> = {
  1: {
    seed: 104,
    tick: 2148,
    caption: "Look for paired rings as one swimmer splits into two.",
  },
  2: {
    seed: 201,
    tick: 1988,
    caption: "Watch a bud separate among the glowing food particles.",
  },
  3: {
    seed: 301,
    tick: 11570,
    caption:
      "Swimmer 134 releases a bud with a higher stroke setting. Both lack pigment.",
  },
  4: {
    seed: 401,
    tick: 12395,
    caption:
      "Swimmer 72 releases a bud with more pigment. Compare its sails with nearby vanes.",
  },
  5: {
    seed: 501,
    tick: 11505,
    caption: "Look for a tiny drifting pearl as swimmer 82 releases its bud.",
  },
  6: {
    seed: 601,
    tick: 10504,
    caption:
      "A swept vane intercepts a particle beyond the core. Look for a meal ring behind a swimmer.",
  },
  7: {
    seed: 701,
    tick: 10517,
    caption:
      "Swimmer 132 grazes 112. Look for the donor’s coral flash and the recipient’s red gut.",
  },
};
