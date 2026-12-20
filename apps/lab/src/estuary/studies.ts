import { DAY } from "../tidepool/water.ts";

// The first four days precede the intervention in these studies.
const intervention = 4 * DAY;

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
  {
    round: 51,
    name: "Lace",
    question: "What happens when strangers can join?",
    arms: ["Mutual contact", "No joins", "Inert contact", "Sealed seam"],
    seed: 5101,
    tick: 4001,
    follow: 39,
    caption:
      "39 and 159 clasp over the coral. Their original families are 37 and 4.",
    result:
      "Mixed groups occupied 51–62% of late cell observations. All four lost mass to free chains.",
  },
  {
    round: 52,
    name: "Second bite",
    question: "Does the residue of a meal help a linked neighbour?",
    arms: ["Neighbour", "Discard", "Same eater", "Eater chemistry"],
    seed: 5201,
    tick: 3981,
    follow: 159,
    caption: "Cell 159 feeds. Ten remaining units reach 60.",
    result:
      "Reprocessing raised mass and lowered births against discard in all four tanks. Yield lagged the randomized expectation.",
  },
  {
    round: 53,
    name: "Spill",
    question: "Can a packed fork renew itself by releasing a branch?",
    arms: ["Longest link", "Stop", "Free bud", "Random link"],
    seed: 5302,
    tick: 5926,
    follow: 40,
    caption: "At 5941 cell 40 loses a link to 41. Six cells become separate.",
    result:
      "Only one tank beat all controls on subsequent parenthood and mass. Most cuts opened loops.",
  },
  {
    round: 54,
    name: "Sutures",
    question: "Can a bond persist by carrying fuel?",
    arms: ["Traffic", "Fixed life", "Random refresh", "No contact"],
    seed: 5401,
    tick: 6753,
    follow: 188,
    caption: "A transfer from 188 to 191 extends their contact.",
    result:
      "Only two cross-family links lasted half a day under renewal. No tank passed the joint test.",
  },
  {
    round: 55,
    name: "Flare",
    question: "Can a burst at a feeding end tow a chain to fresh food?",
    arms: ["Outward", "Passive", "Pay only", "Inward"],
    seed: 5501,
    tick: intervention + 69,
    follow: 153,
    caption: "Watch blue cell 153 at the tip when it fires.",
    result:
      "Outward bursts led in births in all four tanks. They lost on intake per cell to the paid sham every time.",
  },
  {
    round: 56,
    name: "Helm",
    question: "Which way will a tip push when either direction is possible?",
    arms: ["Inherited", "Masked", "Pay only", "Donor"],
    seed: 5601,
    tick: 4788,
    follow: 140,
    caption: "An outward tip on 140 flashes over the blue neighbour.",
    result:
      "Only one tank cleared the outward-frequency test. All four had less mass than the silent control.",
  },
  {
    round: 57,
    name: "Regatta",
    question: "Which tips persist through a shared contest?",
    arms: ["Placement A", "Placement B", "Placement C", "Paid sham A"],
    seed: 5701,
    tick: intervention + 66,
    follow: 90,
    caption:
      "The pink trace on 90 marks inward thrust. Track the adjacent cluster as it parts.",
    result:
      "Silent cells held more late mass than outward cells, which exceeded inward cells in all 12 placements.",
  },
  {
    round: 58,
    name: "Afterimage",
    question: "Does sensing a decline in light make a burst worthwhile?",
    arms: ["Local decline", "Silent", "Dimmest", "Scrambled"],
    seed: 5801,
    tick: 5793,
    follow: 175,
    caption:
      "Cell 175 fires as local light drops below its own recent average.",
    result:
      "History led both alternative cues in mass in every tank. Silence beat history in three.",
  },
  {
    round: 59,
    name: "Ransom",
    question: "Who gets the stored grain when two bodies collide?",
    arms: ["Both", "Stroke only", "Stripping only", "Neither"],
    seed: 5901,
    tick: 4821,
    follow: 149,
    caption: "At 4836 a unit passes from 149 to 174 by the coral.",
    result:
      "Contests raised nonzero stroke frequency in three pairs. Two beat silent contests on mass.",
  },
  {
    round: 60,
    name: "Sounding",
    question: "Can a stroke pay for itself when stored food is contested?",
    arms: ["Living estuary", "No stripping", "Silent", "Coin receiver"],
    seed: 6001,
    tick: 17435,
    follow: 456,
    caption:
      "At 17450 two green cells meet. The upper one loses a stored unit. Follow 456 through its next bud.",
    result:
      "Contests raised active settings in six of eight environments. None passed all the controls.",
  },
  {
    round: 61,
    name: "Meadow",
    question: "Can a patch of food change where families grow?",
    arms: [
      "Rooted · soft walls",
      "Drifting · soft walls",
      "Rooted · glass",
      "Drifting · glass",
    ],
    seed: 6101,
    tick: 3918,
    follow: 124,
    caption:
      "Look in the middle grove. Cell 124 grazes a blade at tick 3933 and grows bud 189 sixteen ticks later.",
    result:
      "In all eight environments, more buds born in the planting zones went on to bud themselves. The effect held under both wall conditions after accounting for time spent there. Moving the groves moved the advantage in eight fresh pairs.",
  },
];
