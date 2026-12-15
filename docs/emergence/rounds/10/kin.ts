// Which founders can swallow their own kind? Read from the model's own
// integer tables, for a founder's numbers (adult 16) at each mouth.
//   deno run --no-lock --allow-read docs/emergence/rounds/10/kin.ts
// A body of this genome lives between starving (below 4 units of oil) and
// dividing (at 16), and feeds at 4 to 15: at 16 it divides first. Printed: the oils at which it can take a particle, and
// every pair (eater's oil > eaten's oil) of two bodies of the one genome in
// which the eater's mouth fits the eaten.
import { PARTICLE, fits, gape, width } from "../../../../apps/lab/src/emergence/r10/model.ts";

console.log("| Founder mouth | Takes a particle at oils | Pairs of its own kind that fit |");
console.log("|---|---|---|");
for (const mouth of [7, 8, 9, 10, 11, 12]) {
  const particle: number[] = [];
  const kin: string[] = [];
  for (let h = 4; h < 16; h++) {
    const g = gape(h, mouth);
    if (fits(g, PARTICLE)) particle.push(h);
    for (let p = 4; p < h; p++) if (fits(g, width(p))) kin.push(h + ">" + p);
  }
  console.log("| " + mouth + " | " + (particle.length ? particle[0] + " to " + particle[particle.length - 1] : "none") + " | " + (kin.join(" ") || "none") + " |");
}
