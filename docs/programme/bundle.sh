#!/usr/bin/env bash
# From the checkout root. Use a dedicated directory for this export.
set -euo pipefail
out=${1:?Supply a directory for the offline gallery}
mkdir -p "$out"
node docs/credence-2026-12-13/export.mjs "$out/credence.html"
node docs/dividend-2026-12-13/export.mjs "$out/dividend.html"
node -p 'require("./docs/programme/index.json").slice(1).map(e=>e.slug).join("\n")' |
while IFS= read -r slug;do
  node docs/programme/standalone.mjs "$out/$slug.html" "$slug"
done
node docs/programme/standalone.mjs "$out/shallows.html" shallows
node docs/programme/export.mjs "$out"
