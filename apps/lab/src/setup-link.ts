// Setup links (docs/lab-world-selector-2026-12-03.md): the lab's picker opens a world page already set up, by naming
// choices in the address after the hash (/vesicle/#start=wild). A page reads them once, as it loads, so the first
// world a visitor sees is the one named. Only a choice the page offers is taken; anything else in the address is ignored, and a plain
// fragment (the skip link's #main) is navigation, not settings. Pure apart from `applyToSelects`, which sets selects.

/** The choices an address names, of those in `allowed` (key to the values that key may take). */
export function linkChoices(hash: string, allowed: Record<string, readonly string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!hash.includes('=')) return out;
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  for (const [key, values] of Object.entries(allowed)) {
    const v = q.get(key);
    if (v !== null && values.includes(v)) out[key] = v;
  }
  return out;
}

/** Sets each select to the value the address names for its key, where it has that option enabled. True if any select changed. */
export function applyToSelects(hash: string, selects: Record<string, HTMLSelectElement>): boolean {
  const allowed = Object.fromEntries(Object.entries(selects).map(([key, sel]) => [key, [...sel.options].filter((o) => !o.disabled).map((o) => o.value)]));
  let changed = false;
  for (const [key, v] of Object.entries(linkChoices(hash, allowed))) {
    if (selects[key].value !== v) { selects[key].value = v; changed = true; }
  }
  return changed;
}
