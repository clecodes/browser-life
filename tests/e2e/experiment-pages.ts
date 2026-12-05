// Which public pages get the standalone checks (experiment-pages-a11y.spec.ts) rather than the full spec
// (public-a11y.spec.ts). Since 29 Nov 2026 every page wears the site chrome; world pages (those with a story trail) stay
// on the standalone checks, now in Day and Night, unless listed in FULL_SPEC_WORLD_PAGES (see isStandalone).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const lab = fileURLToPath(new URL("../../apps/lab/", import.meta.url));

/** Every page the sitemap lists, as paths. */
export function sitemapRoutes(): string[] {
  return [...readFileSync(`${lab}public/sitemap.xml`, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
}

/**
 * A page without the site header, other than the lab (which has its own full checks). The slab viewer wears the site
 * header but rebuilds its radio groups on every change, which the full spec's keyboard walk cannot follow, so it is
 * checked with the standalone pages until that is fixed.
 */
export function isStandalone(route: string): boolean {
  if (route === "/slab/") return true;
  if (route === "/" || route === "/lab/") return false;
  // Since 29 Nov 2026 every page wears the site header through a marker (site-chrome.ts). A world page (one with a
  // story trail) stays on the standalone checks it was held to before; the two world pages that already wore the site
  // header and passed the full spec stay there. Promoting the rest is follow-up work: their own controls and figures
  // have findings the full spec reports (opacity-dimmed dials, aria-label on plain divs, SVG text on canvases).
  const html = readFileSync(`${lab}${route.slice(1)}index.html`, "utf8");
  if (FULL_SPEC_WORLD_PAGES.has(route)) return false;
  if (html.includes("<!--site:trail-->")) return true;
  return !html.includes("site-header") && !html.includes("<!--site:header-->");
}

/** World pages checked by the full public spec (public-a11y.spec.ts). */
export const FULL_SPEC_WORLD_PAGES = new Set(["/soup/", "/mycelium3d/"]);
