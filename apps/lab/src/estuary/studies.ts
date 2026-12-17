export const studies = [
  {
    round: 42,
    name: "Confluence",
    question: "Can passive cells separate by diet?",
    arms: ["Inherited", "Masked", "No edits", "Donor"],
    seed: 4201,
    tick: 2071,
    follow: 72,
    caption: "A gold cell appears at the green tip of 72 in open water.",
    result:
      "Meal heights separated in three tanks. Home ranges did not separate reliably.",
  },
  {
    round: 43,
    name: "Tide switch",
    question: "Can food reverse the height split?",
    arms: ["Unchanged", "Reverse drift", "Reverse conversion", "Reverse both"],
    seed: 4301,
    tick: 3990,
    follow: 167,
    caption:
      "Watch a new blue cell appear in the thickening tower just after the switch.",
    result: "No tank passed the reversal and persistence tests.",
  },
  {
    round: 44,
    name: "Ripple",
    question: "Can a meal launch a useful wave?",
    arms: ["Pulse and drag", "Passive", "Paid signal", "Constant drag"],
    seed: 4401,
    tick: 949,
    follow: 55,
    caption: "55 and 73 flash in the upper knot of the chain.",
    result:
      "More meals and new cells in every pair. No movement advantage at the declared scale.",
  },
  {
    round: 45,
    name: "Reliquary",
    question: "Can the remains of a cell shelter the next generation?",
    arms: ["Porous shells", "Transparent", "Shifted drag", "Dissolve"],
    seed: 4501,
    tick: 8653,
    follow: 193,
    caption: "193 buds into the gap between hollow teal rosettes.",
    result: "Fewer births among the old shells in every tank.",
  },
  {
    round: 46,
    name: "Gyre",
    question: "Can the tide carry several living ribbons through the centre?",
    arms: ["Turning rolls", "Ocean slice", "Fixed rolls", "Tile centres"],
    seed: 4601,
    tick: 3139,
    follow: 87,
    caption:
      "A blue cell gains a violet neighbour in the centre. Watch the rows at the glass.",
    result: "More tiles occupied, yet 96–100% of late samples were near glass.",
  },
  {
    round: 47,
    name: "Slip",
    question: "Does inertia pin life to the glass?",
    arms: [
      "Direct midpoint",
      "Lagged start",
      "Direct start",
      "Lagged midpoint",
    ],
    seed: 4701,
    tick: 7693,
    follow: 123,
    caption: "An orange tip at 123 acquires a red neighbour mid-channel.",
    result:
      "Removing lag freed the tracers and cells, but exposed a food shortage.",
  },
  {
    round: 48,
    name: "Antler",
    question: "Can a well-fed middle cell sustain a fork?",
    arms: ["Neutral forks", "Neutral chains", "Drift forks", "Drift chains"],
    seed: 4801,
    tick: 7850,
    follow: 174,
    caption:
      "174 grew sideways from 54. Now it produces a blue lateral bud of its own.",
    result:
      "Neutral grains restored open-water feeding. Branching beat both controls just once.",
  },
  {
    round: 49,
    name: "Capillary",
    question: "Can neighbours keep a hungry tip alive?",
    arms: ["Inherited pores", "Sealed", "Fully open", "Donor pores"],
    seed: 4903,
    tick: 5913,
    follow: 159,
    caption:
      "Follow 159 as its neighbour 178 feeds it. Amber joints conduct. Blue bars are closed.",
    result:
      "One tip survived an extra day with its link open. No population passed the inheritance test.",
  },
  {
    round: 50,
    name: "Daybreak",
    question: "Which branches survive two days without fresh charge?",
    arms: ["Inheritance", "Seal after 12d", "Freeze edits", "Donor traits"],
    seed: 5001,
    tick: 25998,
    follow: 601,
    caption:
      "After two days without new charge, cell 601 grows a blue fork. Follow the small amber joint.",
    result:
      "All four populations recovered. Inherited pores beat both alternatives on living mass and births in one tank.",
  },
  {"round":51,"name":"Lace","question":"What happens when strangers can join?","arms":["Mutual contact","No joins","Inert contact","Sealed seam"],"seed":5101,"tick":4001,"follow":39,"caption":"39 and 159 clasp over the coral. Their original families are 37 and 4.","result":"Mixed groups occupied 51–62% of late cell observations. All four lost mass to free chains."},
  {"round":52,"name":"Second bite","question":"Does the residue of a meal help a linked neighbour?","arms":["Neighbour","Discard","Same eater","Eater chemistry"],"seed":5201,"tick":3981,"follow":159,"caption":"Cell 159 feeds. Ten remaining units reach 60.","result":"Reprocessing raised mass and lowered births against discard in all four tanks. Yield lagged the randomized expectation."},
];
