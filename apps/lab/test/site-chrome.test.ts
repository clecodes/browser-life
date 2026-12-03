// The site's chrome (src/site-chrome.ts): one header, footer and story trail for every public page, so the navigation
// cannot drift from page to page again (29 Nov 2026 audit).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HERE, REACHES, RUNGS } from "../src/story/ladder.ts";
import { CHAPTERS, NAV, WORLD_PAGES, currentSection, onward, pagePath, siteHeader, storyWorlds, trail, withChrome } from "../src/site-chrome.ts";

const lab = new URL("../", import.meta.url).pathname;
const read = (p: string) => readFileSync(`${lab}${p}`, "utf8");
const routes = [...read("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const story = read("story/index.html");

describe("site chrome", () => {
  it("has five places, story first", () => {
    expect(NAV.map((n) => n.label)).toEqual(["Story", "Worlds", "Lab", "Journal", "Join in"]);
  });

  it("every page the sitemap lists wears the shared header or the lab's own nav", () => {
    for (const route of routes) {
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
    expect(storyWorlds()).toContain('id="sketches"');
  });

  it("fills no page with a word it must never show", () => {
    // As oligomer-droplet-viewer.test.ts reads it: the select's one element id is code, not words on the page.
    for (const w of WORLD_PAGES) if (w.never) expect(withChrome(read(`${w.path.slice(1)}index.html`), w.path).replace('id="start-droplets"', "").toLowerCase(), w.path).not.toContain(w.never);
    expect(onward("/oligomer/")).toContain('href="/softroam/"');
  });

  it("the home page's written headings agree with the ladder they sit over", () => {
    const home = read("index.html");
    const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
    const nth = ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth"];
    expect(home).toContain(`${words[RUNGS.length][0].toUpperCase()}${words[RUNGS.length].slice(1)} rungs to open-ended life. We are on the ${nth[HERE]}.`);
    expect(home).toContain(`${words[REACHES.length][0].toUpperCase()}${words[REACHES.length].slice(1)} kinds of world`);
  });

  it("never links the unlisted /roam/ page", () => {
    for (const w of WORLD_PAGES) expect(w.path).not.toBe("/roam/");
    expect(withChrome("<!--site:header--><!--site:footer-->", "/")).not.toContain('"/roam/"');
  });
});
