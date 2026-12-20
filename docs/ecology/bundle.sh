#!/usr/bin/env bash
set -euo pipefail

# Build a completely offline, zero-server downloadable bundle of the
# "From Shallows to Emergent Ecology" 40-round research programme + Bioscape + MorphoLab + Genesis + Morphogen (45 playable worlds).
#
# Usage:
#   bash docs/ecology/bundle.sh [output_dir]
# Default output_dir: dist/ecology-bundle

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${1:-$ROOT/dist/ecology-bundle}"

mkdir -p "$OUT/evidence"

SLUGS=(
  shallows
  strata
  propel
  troph
  morph
  ontogeny
  sense
  web
  engineer
  colony
  pelagic
  plume
  drift
  burrow
  gape
  larva
  venom
  gait
  devnet
  symbio
  biosphere
  holdfast
  endo
  brood
  biofilm
  holobiont
  reynolds
  cilia
  giant
  pelagobenthic
  gaitscale
  chemnet
  armsrace
  signaling
  reggraph
  brain
  nicheweb
  accelerator
  paleo
  archipelago
  gaia
  bioscape
  morpholab
  genesis
  morphogen
)

echo "Building offline 45-world ecology bundle (Shallows + R1–R40 + Bioscape + MorphoLab + Genesis + Morphogen) in $OUT ..."

for slug in "${SLUGS[@]}"; do
  echo "  bundling ${slug}.html ..."
  node "$ROOT/docs/programme/standalone.mjs" "$OUT/${slug}.html" "$slug"
done

echo "  bundling offline gallery index.html ..."
node "$ROOT/docs/programme/standalone.mjs" "$OUT/index.html" ecology

# Mark gallery HTML as offline so gallery.ts resolves ./<slug>.html and ./evidence/*.png
node -e '
  const fs = require("node:fs");
  const p = process.argv[1];
  const s = fs.readFileSync(p, "utf8").replace("<html lang=\"en\">", "<html lang=\"en\" data-offline=\"1\">");
  if (!s.includes("data-offline=\"1\"")) throw new Error("Failed to set data-offline=1");
  fs.writeFileSync(p, s);
' "$OUT/index.html"

# Rewrite Bioscape, MorphoLab, Genesis & Morphogen cross-links to relative ./<page>.html in offline bundle
node -e '
  const fs = require("node:fs");
  for (const p of process.argv.slice(1)) {
    const s = fs.readFileSync(p, "utf8")
      .replaceAll("href=\"/ecology/\"", "href=\"./index.html\"")
      .replaceAll("href=\"/worlds/\"", "href=\"./index.html\"")
      .replaceAll("href=\"/bioscape/\"", "href=\"./bioscape.html\"")
      .replaceAll("href=\"/morpholab/\"", "href=\"./morpholab.html\"")
      .replaceAll("href=\"/genesis/\"", "href=\"./genesis.html\"")
      .replaceAll("href=\"/morphogen/\"", "href=\"./morphogen.html\"");
    fs.writeFileSync(p, s);
  }
' "$OUT/bioscape.html" "$OUT/morpholab.html" "$OUT/genesis.html" "$OUT/morphogen.html"

echo "  copying showcase evidence screenshots ..."
cp "$ROOT/docs/ecology/evidence/"*.png "$OUT/evidence/"

cat > "$OUT/README.txt" <<'EOF'
From Shallows to Emergent Ecology — Offline Interactive Bundle (44 Worlds)
==========================================================================

Open index.html directly in any modern browser (no local server required) to
browse the 40-round research gallery (Phases I, II & III), compare any two
worlds side-by-side, and launch Shallows plus all 40 emergent worlds offline:

Phase I — Foundations & Zero-Oracle Ecology (Rounds 0–10):
  - shallows.html      (Round 0 reference)
  - strata.html        (Round 1: ecological specialization & minimal heredity)
  - propel.html        (Round 2: embodied propulsion & substrate contact)
  - troph.html         (Round 3: emergent metabolism & trophic webs)
  - morph.html         (Round 4: articulated capsule morphogenesis)
  - ontogeny.html      (Round 5: variable-clutch life history & metamorphosis)
  - sense.html         (Round 6: zero-oracle local sensing & control)
  - web.html           (Round 7: ecological relationships, wakes & cross-feeding)
  - engineer.html      (Round 8: ecosystem engineering & dynamic flora)
  - colony.html        (Round 9: major transitions & coloniality)
  - pelagic.html       (Round 10: Phase I unified zero-oracle ecology)

Phase II — Breaking Phase I Bottlenecks & Unified Biosphere (Rounds 11–20):
  - plume.html         (Round 11: sub-cell sensory plumes & sunlit shafts)
  - drift.html         (Round 12: sub-cell hydrodynamic wake puffs & drafting)
  - burrow.html        (Round 13: anonymous calcified micro-shelters & holdfasts)
  - gape.html          (Round 14: gape-limited predation & colonial size refuge)
  - larva.html         (Round 15: disturbance-reset oases & cue-gated metamorphosis)
  - venom.html         (Round 16: lock-and-key chemical ecology & Red Queen test)
  - gait.html          (Round 17: multi-actuator fin/jet/leg locomotion simplex)
  - devnet.html        (Round 18: variable-length acyclic modular developmental grammar)
  - symbio.html        (Round 19: anonymous partner tethers & conserved E<->N exchange)
  - biosphere.html     (Round 20: Phase II unified open-ended biosphere)

Phase III — Holobionts, Multi-Scale Physics, Deep Ecology & 300-Day Gaia (Rounds 21–40):
  - holdfast.html      (Round 21: sessile anchoring & local reef accretion)
  - endo.html          (Round 22: asymmetric endosymbiosis & size-ratio hosting)
  - brood.html         (Round 23: vertical symbiont brooding & maternal packaging)
  - biofilm.html       (Round 24: benthic extracellular matrix & nutrient trapping)
  - holobiont.html     (Round 25: Arc A synthesis — holobiont + sessile ecosystem engineering)
  - reynolds.html      (Round 26: unified Stokes+inertial Reynolds drag across mass 1..128)
  - cilia.html         (Round 27: cooperative colonial filter-pumping & viscous dead-zone)
  - giant.html         (Round 28: multi-scale 1..128 whole-engulfment vs nipping & colonial gape refuge)
  - pelagobenthic.html (Round 29: disconnected reef mesas & biphasic larval metamorphosis)
  - gaitscale.html     (Round 30: Reynolds-coupled 4-actuator locomotion simplex across 1..128)
  - chemnet.html       (Round 31: conserved 4-species C0..C3 stoichiometry & enzymatic recycling)
  - armsrace.html      (Round 32: high-turnover Red Queen lock-and-key coevolution)
  - signaling.html     (Round 33: zero-oracle aposematic, mimicry & lure signaling)
  - reggraph.html      (Round 34: evolvable gene-regulatory effort switching)
  - brain.html         (Round 35: reward-gated within-lifetime associative reversal learning)
  - nicheweb.html      (Round 36: ecological interaction-graph open-endedness & E1-Direct tournaments)
  - accelerator.html   (Round 37: bit-exact flat-SoA typed-array physics engine)
  - paleo.html         (Round 38: 300-day macro-evolutionary disturbance & guild maintenance)
  - archipelago.html   (Round 39: 3-basin metacommunity & conserved aperture migration)
  - gaia.html          (Round 40: Grand Finale 300-day unified open-ended biosphere benchmark)

Flagship Interactive Synthesis Studio:
  - bioscape.html      (BIOSCAPE: unified 40-round 3-basin reef studio with articulated anatomy,
                        stolon colonies, C0..C3 chemistry, 8-bit venom lock-and-key, 5 X-Ray lenses,
                        conserved sandbox tools, live genome splicing, and paired E1 Era Duels)
  - morpholab.html     (MORPHOLAB: multi-node viscoelastic spring-muscle & Resistive Force Theory
                        emergent morphogenesis sandbox with recursive symmetry graphs, node biting
                        & fragmentation, obligate O2/vent redox, calcifying reefs & live puppet grab)
  - genesis.html       (GENESIS: zero-class WebGPU cellular multicellularity engine with up to 16,384
                        cells, 6 symmetric spring-muscle adhesion bonds, Kuramoto contraction waves,
                        anisotropic drag, 6-role GRN differentiation, obligate O2/anoxic redox,
                        calcifying coral reefs, atomic integer conservation & CPU/Canvas2D fallback)
  - morphogen.html     (MORPHOGEN / GENESIS IV: continuous 6-axis softmax physiology with zero role enums,
                        evolvable 384-bit 6x6 GPU GRN with Ohno gene duplication & 2-morphogen Turing
                        reaction-diffusion, real coupled D2Q9 Lattice-Boltzmann Navier-Stokes fluid
                        with vortex shedding & membrane-sealed gastrulation, signed neural CPGs,
                        and exact atomic Δ0 matter conservation across 7 universal WebGPU storage buffers)
EOF

echo "Done! Offline 45-world bundle ready at: $OUT"
ls -lh "$OUT"/*.html | wc -l
