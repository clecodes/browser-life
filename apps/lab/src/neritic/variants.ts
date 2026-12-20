export const variants: Record<number, Record<string, string>> = {
  41: {
    live: "Second neighbour",
    off: "Last plate",
    clone: "Random neighbour",
    redraw: "Keep editing",
  },
  31: {
    live: "Second neighbour",
    off: "Terminal copy",
    clone: "Flexible end selects",
    redraw: "Random neighbour",
  },
  32: {
    live: "Pair · second neighbour",
    off: "Single · second neighbour",
    clone: "Pair · last",
    redraw: "Single · last",
  },
  33: {
    live: "Free span",
    off: "Pulled from front",
    clone: "Terminal copy",
    redraw: "Shifted span",
  },
  34: {
    live: "Light ballast",
    off: "Age clock",
    clone: "Rising bloom",
    redraw: "Shuffled motions",
  },
  35: {
    live: "Cargo moment",
    off: "Fixed zero",
    clone: "Running mean",
    redraw: "Rotated pockets",
  },
  36: {
    live: "Paid pitch",
    off: "Fixed zero",
    clone: "Free pitch",
    redraw: "Untilted thrust",
  },
  37: {
    live: "Inherited response",
    off: "Silent gain",
    clone: "Fixed six",
    redraw: "Contemporary donor",
  },
  38: {
    live: "Rare +2",
    off: "All zero",
    clone: "Rare zero",
    redraw: "All +2",
  },
  39: {
    live: "Stroke wake",
    off: "Ambient shear",
    clone: "Reversed wake",
    redraw: "Offset wake",
  },
  40: {
    live: "Afterlight",
    off: "No pitch",
    clone: "Terminal copy",
    redraw: "Freeze on day 13",
  },
};

// Same order in each row as the control panel here, independent of <select> order.
const keyOrder = ["live", "off", "clone", "redraw"];
const detail: Record<number, string[]> = {
  41: [
    "Copy the second-last plate.",
    "Copy the last plate.",
    "Read one of the last two by coin toss.",
    "Keep editing while copying two sites back.",
  ],
  31: [
    "Copy a plate two steps back.",
    "Copy the last plate.",
    "Use the second neighbour only when the end is flexible.",
    "Pick one of the last two plates by coin flip.",
  ],
  32: [
    "Keep two plates and read two back.",
    "Allow a single remnant and read two back.",
    "Keep two and copy the end.",
    "Allow a single remnant and copy the end.",
  ],
  33: [
    "Spread load along the strand.",
    "Use cumulative load from the tail.",
    "Spread load but copy the last plate.",
    "Shift the load profile by one joint.",
  ],
  34: [
    "Grains get heavier in light and lighter in darkness.",
    "Use the earlier age-based flight.",
    "Give every bloom grain upward drift.",
    "Exchange drift values within age and depth groups.",
  ],
  35: [
    "Tilt with moving stores.",
    "Remove tilt from the stores.",
    "Average each chain's tilt targets since separation.",
    "Rotate pocket assignments for the tilt calculation only.",
  ],
  36: [
    "Pay to change pitch.",
    "Keep pitch at zero.",
    "Change pitch without charge.",
    "Pitch the body but omit pitch when projecting thrust.",
  ],
  37: [
    "Copy a signed response with small changes.",
    "Carry the response without using it.",
    "Respond at a fixed strength of six.",
    "Take the response from another body before editing.",
  ],
  38: [
    "Six carriers respond at +2 among thirty at zero.",
    "Only the labels differ. All gains are zero.",
    "Six carriers at zero among thirty at +2.",
    "Only the labels differ. All gains are +2.",
  ],
  39: [
    "Feed opposite endpoint impulses into the next current.",
    "Keep ambient shear alone.",
    "Reverse the wake.",
    "Move the wake six cells across the tank.",
  ],
  40: [
    "Copy from two sites back. Cargo tilts the body at an energy cost.",
    "Keep pitch fixed at zero.",
    "Copy from the last plate with paid pitch.",
    "Stop edits after twelve days. Keep paid pitch.",
  ],
};
export function description(round: number, arm: string, seed: number) {
  const text = detail[round][keyOrder.indexOf(arm)];
  if (round === 41 && arm !== "redraw")
    return text + " Freeze edits and start comparison after day four.";
  if (round <= 33)
    return text + " Changes begin after four days, when edits stop.";
  if (round === 38)
    return (
      text +
      " Frozen starts. Seeds 3811–3814 move the tags in gardens 3801–3804."
    );
  if (round === 40)
    return (
      text +
      (seed >= 4011 && seed <= 4014
        ? " Clear replay of seed " + (seed - 10) + "."
        : " Usable light falls to a quarter on days 19 and 20. Seeds 4011–4014 replay 4001–4004 in clear water.")
    );
  return text;
}
