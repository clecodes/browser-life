import { width, gape, fits } from "/Users/nicholas/develop/browser-life-emergent/apps/lab/src/emergence/r03/model.ts";
for (const adult of [16, 24, 28, 32, 34, 44, 46, 54, 62, 70, 76]) {
  const row = [];
  for (const mouth of [8, 9, 10, 11, 12]) {
    const g = gape(adult - 1, mouth);
    // largest and smallest prey oil that fits at full size
    let lo = -1, hi = -1;
    for (let oil = 1; oil < 200; oil++) if (fits(g, width(oil), 2)) { if (lo < 0) lo = oil; hi = oil; }
    // largest own oil at which a particle (width 16) still fits
    let sip = -1;
    for (let oil = 1; oil < adult; oil++) if (fits(gape(oil, mouth), 16, 2)) sip = oil;
    row.push("m" + mouth + ": gape " + g + " prey oil " + lo + "–" + hi + " sips up to own oil " + sip);
  }
  console.log("adult", adult, "width at adult-1", width(adult - 1), "|", row.join(" | "));
}
