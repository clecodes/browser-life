#!/usr/bin/env bash
set -euo pipefail

# Build a completely offline, zero-server downloadable bundle of the
# "From Shallows to Emergent Ecology" 20-round research programme (Phases I & II).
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
)

echo "Building offline ecology bundle in $OUT ..."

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

echo "  copying showcase evidence screenshots ..."
cp "$ROOT/docs/ecology/evidence/"*.png "$OUT/evidence/"

cat > "$OUT/README.txt" <<'EOF'
From Shallows to Emergent Ecology — Offline Interactive Bundle
==============================================================

Open index.html directly in any modern browser (no local server required) to
browse the 20-round research gallery (Phases I & II), compare any two worlds
side-by-side, and launch Shallows plus all 20 emergent worlds offline:

  - shallows.html  (Round 0 reference)
  - strata.html    (Round 1: ecological specialization & minimal heredity)
  - propel.html    (Round 2: embodied propulsion & substrate contact)
  - troph.html     (Round 3: emergent metabolism & trophic webs)
  - morph.html     (Round 4: articulated capsule morphogenesis)
  - ontogeny.html  (Round 5: variable-clutch life history & metamorphosis)
  - sense.html     (Round 6: zero-oracle local sensing & control)
  - web.html       (Round 7: ecological relationships, wakes & cross-feeding)
  - engineer.html  (Round 8: ecosystem engineering & dynamic flora)
  - colony.html    (Round 9: major transitions & coloniality)
  - pelagic.html   (Round 10: Phase I unified zero-oracle ecology)
  - plume.html     (Round 11: sub-cell sensory plumes & sunlit shafts)
  - drift.html     (Round 12: sub-cell hydrodynamic wake puffs & drafting)
  - burrow.html    (Round 13: anonymous calcified micro-shelters & holdfasts)
  - gape.html      (Round 14: gape-limited predation & colonial size refuge)
  - larva.html     (Round 15: disturbance-reset oases & cue-gated metamorphosis)
  - venom.html     (Round 16: lock-and-key chemical ecology & Red Queen test)
  - gait.html      (Round 17: multi-actuator fin/jet/leg locomotion simplex)
  - devnet.html    (Round 18: variable-length acyclic modular developmental grammar)
  - symbio.html    (Round 19: anonymous partner tethers & conserved E↔N exchange)
  - biosphere.html (Round 20: Phase II unified open-ended biosphere)
EOF

echo "Done! Offline bundle ready at: $OUT"
ls -lh "$OUT"/*.html
