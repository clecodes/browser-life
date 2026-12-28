// The site's chrome (src/site-chrome.ts): one header, footer and story trail for every public page, so the navigation
// cannot drift from page to page again (29 Nov 2026 audit).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HERE, REACHES, RUNGS } from "../src/story/ladder.ts";
import { PRESETS } from "@bl/schema";
import { CHAPTERS, FULL_SCREEN, LABEL_KEY, LAB_WORLDS, NAV, WORLD_PAGES, currentSection, glossary, labShelf, labWorldFor, onward, pagePath, readingKey, rungLine, siteHeader, storyWorlds, trail, withChrome, worldBar } from "../src/site-chrome.ts";
import { START_HERE } from "../src/worlds.ts";
import { SOFT_STARTS } from "../src/softroam/view.ts";
import { GENE_CHOICES } from "../src/dropgenes/viewer-core.ts";
import { applyToSelects, linkChoices } from "../src/setup-link.ts";

const lab = new URL("../", import.meta.url).pathname;
const read = (p: string) => readFileSync(`${lab}${p}`, "utf8");
const routes = [...read("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const story = read("story/index.html");

/** Full-screen pages without the site header (DESIGN.md, Kin). Growing an Aquarium ships as pinned bytes from public/. */
const STANDALONE = ["/kin/", "/growing-an-aquarium/"];

describe("site chrome", () => {
  it("a full-screen tank has its own way back to the site, and is not a world page", () => {
    const html = read("kin/index.html");
    expect(html).not.toContain("<!--site:");
    for (const href of ["/", "/story/#chapter-11", "/research/"]) expect(html).toContain(`href="${href}"`);
    for (const path of STANDALONE) {
      expect(routes).toContain(path);
      expect(WORLD_PAGES.some((w) => w.path === path), path).toBe(false);
    }
  });

  it("has four places, story first, and Lab opens the world picker", () => {
    expect(NAV.map((n) => n.label)).toEqual(["Story", "Lab", "Journal", "Join in"]);
    expect(NAV.find((n) => n.label === "Lab")?.href).toBe("/worlds/");
    expect(currentSection("/lab/")).toBe("/worlds/");
    expect(siteHeader("/worlds/")).toContain('<a href="/worlds/" aria-current="page">Lab</a>');
  });

  it("every page the sitemap lists wears the shared header or the lab's own nav", () => {
    for (const route of routes) {
      if (STANDALONE.includes(route)) continue;
      const html = read(`${route.slice(1)}index.html`);
      if (route === "/lab/") { expect(html, route).toContain("<!--site:nav-->"); continue; }
      expect(html, route).toContain("<!--site:header-->");
      expect(html, route).toContain("<!--site:footer-->");
      expect(html, route).not.toMatch(/<header class="site-header">/);
    }
  });

  it("every world page has its trail and onward links, and exists", () => {
    for (const w of WORLD_PAGES) {
      expect(existsSync(`${lab}${w.path.slice(1)}index.html`), w.path).toBe(true);
      const html = read(`${w.path.slice(1)}index.html`);
      expect(html, w.path).toContain("<!--site:trail-->");
      expect(html, w.path).toContain("<!--site:onward-->");
    }
  });

  it("names chapters as the story does, and every chapter it links exists there", () => {
    for (const c of CHAPTERS) {
      expect(story, c.id).toContain(`id="${c.id}"`);
      const [n, name] = c.label.split(" · ");
      expect(story, c.label).toMatch(new RegExp(`${n} · ${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    }
    for (const w of WORLD_PAGES) if (w.chapter) expect(CHAPTERS.some((c) => c.id === w.chapter), w.path).toBe(true);
  });

  it("the story's chapter list points at sections that exist", () => {
    const toc = story.slice(story.indexOf('<nav class="story-toc"'), story.indexOf("</nav>", story.indexOf('<nav class="story-toc"')));
    const ids = [...toc.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) expect(story, id).toContain(`id="${id}"`);
  });

  it("marks where a page belongs", () => {
    expect(pagePath("/story/index.html")).toBe("/story/");
    expect(siteHeader("/story/index.html")).toContain('<a href="/story/" aria-current="page">Story</a>');
    expect(currentSection("/experiments/")).toBe("/research/");
    expect(currentSection("/bodies/")).toBe("/story/");
    expect(currentSection("/matter/")).toBe("/worlds/");
    expect(siteHeader("/")).toContain('href="/" aria-current="page"');
  });

  it("gives a world page its chapter and the next world, and a sketch its way back to the Worlds page", () => {
    expect(trail("/bodies/")).toContain('href="/story/#chapter-8"');
    expect(onward("/bodies/")).toContain('href="/vesicle/"');
    expect(trail("/particles/picker/")).toContain('href="/particles/"');
    expect(trail("/matter/")).toContain('href="/worlds/#sketches"');
    expect(trail("/about/")).toBe("");
    expect(labShelf()).toContain('id="sketches"');
  });

  it("fills no page with a word it must never show", () => {
    // As oligomer-droplet-viewer.test.ts reads it: the select's one element id is code, not words on the page.
    for (const w of WORLD_PAGES) if (w.never) expect(withChrome(read(`${w.path.slice(1)}index.html`), w.path).replace('id="start-droplets"', "").toLowerCase(), w.path).not.toContain(w.never);
    expect(onward("/oligomer/")).toContain('href="/fold/"');
    expect(trail("/fold/")).toContain('href="/story/#chapter-8"');
    expect(labShelf().slice(labShelf().indexOf('id="sketches"'))).not.toContain('href="/fold/"');
    // Every story world is some page's next world: none is skipped (Droplet genes was, until it moved ahead of the oligomer page).
    const cited = WORLD_PAGES.filter((w) => w.chapter);
    for (const w of cited.slice(1)) expect(cited.some((x) => onward(x.path).includes(`class="onward-next" href="${w.path}"`)), w.path).toBe(true);
  });

  it("the home page's written headings agree with the ladder they sit over", () => {
    const home = read("index.html");
    const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const nth = ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth"];
    expect(home).toContain(`${words[RUNGS.length][0].toUpperCase()}${words[RUNGS.length].slice(1)} rungs to open-ended life. We are on the ${nth[HERE]}.`);
    expect(home).toContain(`${words[REACHES.length][0].toUpperCase()}${words[REACHES.length].slice(1)} kinds of world`);
  });

  it("a shelf world's page says its rung in the ladder's words, and no other page does", () => {
    for (const r of REACHES) {
      const line = rungLine(r.href!);
      expect(line, r.href).toContain(`${r.now ? "working on" : "stopped at"} rung ${r.rung} of ${RUNGS.length}, “${RUNGS[r.rung - 1].name}”, ${r.now ? "which does not hold yet" : "without clearing it"}. `);
      expect(line, r.href).toContain(r.stopped.replace(/^Where we are\. /, "").replace(/&/g, "&amp;"));
      if (r.href !== "/lab/") expect(trail(r.href!), r.href).toContain(line);
    }
    for (const path of ["/fern/", "/softroam3d/", "/oligomer/", "/fold/", "/about/"]) expect(rungLine(path), path).toBe("");
  });

  it("the journal's label key is the story's, word for word, and both pages carry the glossary", () => {
    expect(story).toContain(LABEL_KEY);
    expect(readingKey()).toContain(LABEL_KEY);
    expect(readingKey()).toContain(glossary());
    // The filled pages carry them: the markers are replaced, not left as comments.
    const filledStory = withChrome(story, "/story/"), filledJournal = withChrome(read("research/index.html"), "/research/");
    expect(filledStory).not.toContain("<!--site:");
    expect(filledJournal).not.toContain("<!--site:");
    expect(filledStory.split(glossary())).toHaveLength(2);
    expect(filledJournal.split(readingKey())).toHaveLength(2);
    expect(readingKey()).toMatch(/<strong>Seen<\/strong> marks something we watched/);
    for (const label of ["Confirmed", "Negative", "Measured", "Exploratory", "Open", "Unclear", "Not yet measured"]) expect(readingKey(), label).toContain(`<strong>${label}</strong>`);
  });

  it("lists a full-screen page the story cites in the picker, under its chapter", () => {
    expect(FULL_SCREEN.map((w) => w.path)).toEqual(["/kin/"]);
    for (const w of FULL_SCREEN) {
      const group = storyWorlds().split('<div class="sw-group">').filter((g) => g.includes(`href="/story/#${w.chapter}"`));
      expect(group, w.path).toHaveLength(1);
      expect(group[0].split(`<a href="${w.path}">${w.name}</a>`), w.path).toHaveLength(2);
      expect(STANDALONE).toContain(w.path);
      expect(read(`${w.path.slice(1)}index.html`)).toContain(`href="/story/#${w.chapter}"`);
      expect(storyWorlds()).toContain(`<a href="${w.path}">${w.name}</a>`);
    }
  });

  it("never links the unlisted /roam/ page", () => {
    for (const w of WORLD_PAGES) expect(w.path).not.toBe("/roam/");
    expect(withChrome("<!--site:header--><!--site:footer-->", "/")).not.toContain('"/roam/"');
  });
});

// The lab as a world selector (docs/lab-world-selector-2026-12-03.md): the seven worlds, their setups and the bar.
describe("lab worlds", () => {
  it("are the story ladder's seven, in its order", () => {
    expect(LAB_WORLDS.map((w) => w.path)).toEqual(REACHES.map((r) => r.href));
    expect(LAB_WORLDS).toHaveLength(7);
  });

  it("each offers a few setups, every one a link into its own page", () => {
    for (const w of LAB_WORLDS) {
      expect(w.setups.length, w.path).toBeGreaterThanOrEqual(2);
      expect(w.setups.length, w.path).toBeLessThanOrEqual(6);
      expect(new Set(w.setups.map((s) => s.href)).size, w.path).toBe(w.setups.length);
      // The world's own page with choices after it, never another page under the same path.
      for (const s of w.setups) expect(s.href.startsWith(`${w.path}${w.path === "/lab/" ? "?world=" : "#"}`), s.href).toBe(true);
    }
  });

  // Held here: every choice a link names is one the page's markup offers, under a key the page hands to the reader.
  // That the page then shows that world is the browser test's to hold (tests/e2e/setup-links.spec.ts).
  it("a setup link names only choices its page offers, under keys the page reads", () => {
    // The pages that take a setup through setup-link.ts, and where each key's values are written down.
    const drop: Record<string, string[]> = { genes: GENE_CHOICES.map(String), gate: ["on", "off"], parasite: ["on", "off"], size: ["large", "default"] };
    for (const path of ["/soup/", "/mycelium/", "/bodies/", "/vesicle/", "/dropgenes/"]) {
      const w = LAB_WORLDS.find((x) => x.path === path)!;
      const html = read(`${path.slice(1)}index.html`), code = read(`src${path}page.ts`);
      expect(code, path).toMatch(/applyToSelects\(location\.hash|linkChoices\(location\.hash/);
      for (const s of w.setups) {
        const hash = s.href.slice(path.length);
        expect(hash, s.href).toMatch(/^#[a-z]+=/);
        const q = new URLSearchParams(hash.slice(1));
        expect([...q.keys()].length, s.href).toBeGreaterThan(0);
        for (const [key, value] of q) {
          if (path === "/dropgenes/") { expect(drop[key], `${s.href} ${key}`).toContain(value); continue; }
          const select = new RegExp(`<select id="${key}"[^>]*>([\\s\\S]*?)</select>`).exec(html)?.[1];
          expect(select, `${s.href} ${key}`).toBeDefined();
          expect(select, `${s.href} ${key}=${value}`).toContain(`<option value="${value}"`);
          // The page hands this select to the link reader under this key.
          expect(code, `${s.href} ${key}`).toMatch(new RegExp(`applyToSelects\\(location\\.hash, \\{[^}]*\\b${key}:`));
        }
      }
    }
  });

  it("the link reader takes only offered choices and leaves a plain fragment alone", () => {
    const allowed = { start: ["garden", "wild"], rules: ["1", "2"] };
    expect(linkChoices("#start=wild&rules=2", allowed)).toEqual({ start: "wild", rules: "2" });
    expect(linkChoices("#start=nope&rules=1&other=x", allowed)).toEqual({ rules: "1" });
    expect(linkChoices("#main", allowed)).toEqual({});
    expect(linkChoices("", allowed)).toEqual({});
    expect(linkChoices("#start=constructor", allowed)).toEqual({});
  });

  it("the reader sets a select only to an option it has enabled, and says whether anything changed", () => {
    const select = (value: string, options: [string, boolean?][]) =>
      ({ value, options: options.map(([v, disabled = false]) => ({ value: v, disabled })) }) as unknown as HTMLSelectElement;
    const start = select("garden", [["garden"], ["wild"], ["locked", true]]), rules = select("2", [["1"], ["2"]]);
    expect(applyToSelects("#start=wild&rules=2", { start, rules })).toBe(true);
    expect([start.value, rules.value]).toEqual(["wild", "2"]);
    expect(applyToSelects("#start=wild", { start, rules })).toBe(false);
    expect(applyToSelects("#start=locked&rules=9", { start, rules })).toBe(false);
    expect([start.value, rules.value]).toEqual(["wild", "2"]);
    expect(applyToSelects("#main", { start, rules })).toBe(false);
  });

  it("the jar's setups are the catalogue's Start here, by name and reason", () => {
    const jar = LAB_WORLDS.find((w) => w.path === "/lab/")!;
    expect(jar.setups).toEqual(START_HERE.map((s) => ({ name: PRESETS.find((p) => p.id === s.id)!.name, href: `/lab/?world=${s.id}`, why: s.why })));
  });

  it("Soft Roam's setups name a start the page has, under the page's own name for it", () => {
    const soft = LAB_WORLDS.find((w) => w.path === "/softroam/")!;
    const page = read("softroam/index.html");
    for (const s of soft.setups) {
      // A link with settings but no start is read as an old garden link (softroam/dials.ts linkSwitches).
      const start = /^\/softroam\/#start=([a-z-]+)$/.exec(s.href)?.[1];
      expect(start, s.href).toBeDefined();
      expect(Object.hasOwn(SOFT_STARTS, start!), s.href).toBe(true);
      expect(page, s.name).toMatch(new RegExp(`<option value="${start}"[^>]*>${s.name}</option>`));
    }
  });

  it("every world page has one home: a shelf world, a view of one, a story page or a sketch", () => {
    const shelf = new Set(LAB_WORLDS.map((w) => w.path)), views = LAB_WORLDS.flatMap((w) => w.also);
    expect(new Set(views).size).toBe(views.length);
    for (const v of views) {
      expect(WORLD_PAGES.some((w) => w.path === v), v).toBe(true);
      expect(shelf.has(v), v).toBe(false);
    }
    const listed = storyWorlds(), picker = labShelf();
    for (const w of WORLD_PAGES) {
      const onShelf = shelf.has(w.path) || views.includes(w.path);
      if (onShelf) expect(w.chapter, w.path).toBeDefined();
      // On the picker exactly once: the shelf (with the sketches) or the story's list, not both.
      expect(picker.includes(`href="${w.path}"`), w.path).toBe(onShelf || !w.chapter);
      expect(listed.includes(`href="${w.path}"`), w.path).toBe(!onShelf && !!w.chapter);
    }
    // The jar is the one shelf world that is not a world page: it has the lab's own header.
    expect([...shelf].filter((p) => !WORLD_PAGES.some((w) => w.path === p))).toEqual(["/lab/"]);
  });

  it("the bar is on each of the seven and their views, marks where you are, and is nowhere else", () => {
    for (const w of LAB_WORLDS) {
      const bar = worldBar(w.path);
      expect(bar, w.path).toContain(`<a href="${w.path}" aria-current="page">`);
      expect(bar.match(/aria-current/g), w.path).toHaveLength(1);
      for (const v of w.also) expect(worldBar(v), v).toContain(`<a href="${w.path}" aria-current="true">`);
      if (w.path !== "/lab/") expect(trail(w.path), w.path).toContain('class="worldbar shell"');
    }
    expect(read("lab/index.html")).toContain("<!--site:worldbar-->");
    expect(withChrome("<!--site:worldbar-->", "/lab/index.html")).toContain('class="worldbar"');
    expect(labWorldFor("/particles/")).toBeUndefined();
    expect(worldBar("/oligomer/")).toBe("");
    expect(trail("/oligomer/")).not.toContain("worldbar");
  });

  it("the picker page holds the shelf, the story's other pages and the jar's variations, and the lab its setups", () => {
    const page = read("worlds/index.html");
    for (const mark of ["<!--site:lab-shelf-->", "<!--site:story-worlds-->", 'id="worlds-root"']) expect(page).toContain(mark);
    expect(page.indexOf("<!--site:lab-shelf-->")).toBeLessThan(page.indexOf('id="worlds-root"'));
    const shelf = labShelf();
    expect(shelf.match(/class="shelf-card/g)).toHaveLength(7);
    expect(shelf).toContain('id="sketches"');
    for (const r of REACHES) expect(shelf, r.world).toContain(`>${r.world}</a>`);
    const lab = read("lab/index.html");
    expect(lab).toContain('id="setups"');
    expect(lab).toContain('<select id="preset"');
  });
});
