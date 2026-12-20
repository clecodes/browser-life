// Keys are one-based gallery rounds. Ticks refer to the event itself.
type Episode = { seed: number; tick: number; follow?: number; caption: string };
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
    follow: 134,
    caption:
      "Swimmer 134 releases a bud with a higher stroke setting. Both lack pigment.",
  },
  4: {
    seed: 401,
    tick: 12395,
    follow: 72,
    caption:
      "Swimmer 72 releases a bud with more pigment. Compare its sails with nearby vanes.",
  },
  5: {
    seed: 501,
    tick: 11505,
    follow: 82,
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
    follow: 132,
    caption:
      "Swimmer 132 grazes 112. Look for the donor’s coral flash and the recipient’s red gut.",
  },
  8: {
    seed: 801,
    tick: 10501,
    follow: 150,
    caption:
      "Swimmer 150 occupies the garden cell holding unit 8337 from the late swimmer 9. The amber tips show trapped matter.",
  },
  9: {
    seed: 901,
    tick: 11521,
    follow: 12,
    caption:
      "Swimmers 12 and 2 have each passed at least 90 energy to the other. Watch for a glint on their filament.",
  },
  10: {
    seed: 1001,
    tick: 12309,
    follow: 96,
    caption:
      "Swimmer 96 tilts a stroke after a change in light. Notice how much of the activity is already near the bed.",
  },
  11: {
    seed: 1101,
    tick: 8560,
    follow: 97,
    caption:
      "Swimmer 97 releases bud 114. Compare the glinting sand with the lean gaps between the roots.",
  },
  12: {
    seed: 1201,
    tick: 7727,
    follow: 89,
    caption:
      "Swimmer 89 catches grain 8148 just above midwater. A green lens disappears at the meal ring.",
  },
  13: {
    seed: 1301,
    tick: 13615,
    follow: 158,
    caption:
      "Swimmer 158 has built five plates with a turn at the base. Bud 180 inherits the same five instructions. Watch for the small pearl behind the head.",
  },
  14: {
    seed: 1404,
    tick: 7766,
    follow: 63,
    caption:
      "Swimmer 63 reaches plant 24 a second time. At this moment the tip lies within range and both the head and an equally long straight chain would miss.",
  },
  15: {
    seed: 1504,
    tick: 6801,
    follow: 147,
    caption:
      "Chain 147, itself split from 75 on the previous day, releases 156. Three plates carry 12 units of material and 573 of reserve.",
  },
  16: {
    seed: 1601,
    tick: 3962,
    follow: 71,
    caption: "At 3,971 the first plate stays on 71. Two leave together as 95.",
  },
  17: {
    seed: 1701,
    tick: 4708,
    follow: 95,
    caption:
      "At 3,053 swimmer 63 released 95. Here 95 has read three instructions into five plates. At 4,708 those plates leave as 121.",
  },
  18: {
    seed: 1803,
    tick: 9694,
    follow: 159,
    caption:
      "159 visited the lower third at tick 8,983. Watch its high meal at 9,694. It returns to the lower third at 9,885.",
  },
  19: {
    seed: 1903,
    tick: 7817,
    follow: 153,
    caption:
      "153 descends from donor 233 in seed 1803. Its two turns built six plates, released as 169. Swap the starting places in Experiment.",
  },
  20: {
    seed: 2001,
    tick: 39367,
    follow: 676,
    caption:
      "Follow 676. Its four plates have flexible outer joints and two inner joints that can harden. At tick 39,367 it releases 732. Their records match again at 39,865.",
  },
  21: {
    seed: 2104,
    tick: 2252,
    follow: 38,
    caption:
      "A cut leaves one plate on 38. Swimmer 75 receives two. Reading the second plate first predicts the missing joint, but the piece never assembles all three.",
  },
  22: {
    seed: 2203,
    tick: 1851,
    follow: 53,
    caption:
      "A six-plate strand divides after its own release 385 ticks earlier. The four distal plates stay together.",
  },
  23: {
    seed: 2301,
    tick: 1005,
    follow: 16,
    caption:
      "The last plate of 16 catches a meal beyond the front’s reach, high in the water.",
  },
  24: {
    seed: 2404,
    tick: 1640,
    follow: 68,
    caption:
      "At 1640, chain 68 releases 89. Its bent terminal plate reappears at the next release, at 1968.",
  },
  25: {
    seed: 2503,
    tick: 975,
    follow: 17,
    caption:
      "At separation the released three plates hold five, three and one loose units. The first compartment is saturated in the illustration.",
  },
  26: {
    seed: 2604,
    tick: 6553,
    follow: 49,
    caption:
      "A four-plate chain crosses midwater, rising 17 units at this tick. Watch the pink paddles folding.",
  },
  27: {
    seed: 2701,
    tick: 3072,
    follow: 46,
    caption:
      "A three-plate section separates. All twelve tissue units are paddle. This population later disappears.",
  },
  28: {
    seed: 2804,
    tick: 3757,
    follow: 40,
    caption:
      "Chain 40 broke free at 879. Almost three days later it releases 73, with two plates and eight units of cargo.",
  },
  29: {
    seed: 2902,
    tick: 15360,
    follow: 153,
    caption:
      "Watch the two leaves of 153 expand as its fans contract. This is an imposed change. This carrier left no new tagged pieces.",
  },
  30: {
    seed: 3003,
    tick: 18319,
    follow: 89,
    caption:
      "At the sand, 89 releases a three-plate hook as 90. Each plate invests all four units in vanes. A second growing piece carries the same shape away 465 ticks later.",
  },
  31: {
    seed: 3103,
    tick: 8659,
    follow: 90,
    caption: "A stripe returns once. Follow 90 as it sheds 102.",
  },
  32: {
    seed: 3201,
    tick: 6136,
    follow: 46,
    caption:
      "46 divides into two similar pairs. Neither starts a lasting series.",
  },
  33: {
    seed: 3301,
    tick: 7791,
    follow: 60,
    caption: "Six plates part into a hooked doublet and a chain of four.",
  },
  34: {
    seed: 3403,
    tick: 4697,
    follow: 8,
    caption: "Above the canopy, follow the separation of 77 from 8.",
  },
  35: {
    seed: 3504,
    tick: 3083,
    follow: 56,
    caption: "Chain 56 heels over in open water and releases 66.",
  },
  36: {
    seed: 3604,
    tick: 11713,
    follow: 103,
    caption:
      "After travelling upward, 103 releases 104 at the edge of the open band.",
  },
  37: {
    seed: 3703,
    tick: 17337,
    follow: 121,
    caption:
      "A four-plate fragment of 121 leaves with a positive cargo response.",
  },
  38: {
    seed: 3803,
    tick: 2188,
    follow: 43,
    caption:
      "Watch a tagged descendant of 33 release 59 while the plates are still uniform.",
  },
  39: {
    seed: 3901,
    tick: 9428,
    follow: 58,
    caption: "58 releases 85 in a column disturbed by paddle strokes.",
  },
  41: {
    seed: 4101,
    tick: 5762,
    follow: 75,
    caption:
      "75 carries LML. The two plates that leave include an old plate numbered 619.",
  },
  40: {
    seed: 4004,
    tick: 36619,
    follow: 414,
    caption:
      "The three-plate hook on 414 grows, then releases a four-plate hook. Its next descendant will have five plates.",
  },
};
