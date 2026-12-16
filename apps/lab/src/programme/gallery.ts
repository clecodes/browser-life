import "../theme-core.ts";
import index from "../../../../docs/programme/index.json";

type Entry = (typeof index)[number];
const baseline: Entry = {
  number: 0,
  slug: "credence",
  name: "Credence",
  question: "When should descendants trust inherited experience?",
  finding:
    "Quick learners gained more copies in shifting water when every link used that rule. The evolving populations showed no clear home advantage.",
  image: "credence-1200.png",
};
const rounds = [...index].sort((a, b) => a.number - b.number);
const choices = [baseline, ...rounds];
const offline = document.documentElement.dataset.bundled?.split(" ");
const images = import.meta.env.DEV
  ? import.meta.glob<string>("../../../../docs/programme/evidence/*.png", {
      eager: true,
      query: "?url",
      import: "default",
    })
  : {};
const source = (e: Entry) =>
  offline
    ? "./evidence/" + encodeURIComponent(e.image)
    : images["../../../../docs/programme/evidence/" + e.image];
const number = (e: Entry) => String(e.number).padStart(2, "0");
const href = (slug: string) =>
  offline ? "./" + slug + ".html" : "/" + slug + "/";

document.querySelector<HTMLAnchorElement>("#aquarium")!.href = href("shallows");

function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function link(slug: string, label: string) {
  const a = node("a", label);
  a.href = href(slug);
  return a;
}
const dialog = document.querySelector("dialog")!;
dialog.querySelector("button")!.onclick = () => dialog.close();
function preview(e: Entry) {
  const b = node("button");
  b.type = "button";
  b.className = "frame";
  b.setAttribute("aria-label", "Enlarge " + e.name + " image");
  const img = node("img");
  img.src = source(e);
  img.alt = e.name + " simulation";
  b.append(img);
  b.onclick = () => {
    dialog.querySelector("h2")!.textContent = e.name;
    const large = dialog.querySelector("img")!;
    large.alt = img.alt;
    large.src = img.src;
    dialog.showModal();
  };
  return b;
}

function chooser(label: string) {
  const article = node("article");
  const select = node("select");
  select.setAttribute("aria-label", label + " experiment");
  for (const e of choices)
    select.add(
      new Option((e.number ? number(e) : "Earlier") + " · " + e.name, e.slug),
    );
  const body = node("div");
  body.setAttribute("aria-live", "polite");
  article.append(select, body);
  document.querySelector(".pair")!.append(article);
  return {
    select,
    show: (e: Entry) => {
      select.value = e.slug;
      const play =
        e === baseline && offline && !offline.includes(e.slug)
          ? node("span", "Archive image")
          : link(e.slug, "Play " + e.name + " →");
      body.replaceChildren(
        preview(e),
        node("h3", e.question),
        node("p", e.finding),
        play,
      );
    },
  };
}

const left = chooser("First"),
  right = chooser("Second");
let a = choices.find((entry) => entry.slug === "rhythm") ?? choices.at(-2)!,
  b = choices.find((entry) => entry.slug === "fledge") ?? choices.at(-1)!;
function showPair(first: Entry, second: Entry) {
  a = first;
  b = second;
  left.show(a);
  right.show(b);
}
function swap() {
  showPair(b, a);
}
left.select.onchange = () => {
  const next = choices[left.select.selectedIndex];
  if (next === b) swap();
  else showPair(next, b);
};
right.select.onchange = () => {
  const next = choices[right.select.selectedIndex];
  if (next === a) swap();
  else showPair(a, next);
};
document.querySelector<HTMLButtonElement>("#swap")!.onclick = swap;
if (rounds.length) showPair(a, b);
else document.getElementById("compare")!.hidden = true;

for (const [i, e] of rounds.entries()) {
  const li = node("li");
  const copy = node("div");
  const title = node("h3");
  title.append(node("span", number(e)), link(e.slug, e.name));
  copy.append(title, node("strong", e.question), node("p", e.finding));
  const actions = node("div");
  actions.className = "actions";
  const compare = node("button", "Compare");
  compare.setAttribute(
    "aria-label",
    "Compare " + e.name + " with the previous world",
  );
  compare.onclick = () => {
    showPair(choices[i], e);
    left.select.focus({ preventScroll: true });
    document.getElementById("compare")!.scrollIntoView();
  };
  actions.append(link(e.slug, "Play →"), compare);
  li.append(preview(e), copy, actions);
  document.querySelector("#experiments ol")!.append(li);
}

const earlier = [
  "Resonance",
  "Countercurrent",
  "Recursive",
  "Loom",
  "Tidepool",
  "Nacre",
  "Wake",
  "Haven",
  "Endowment",
  "Confluence",
  "Succession",
  "Undertow",
  "Imprint",
  "Credence",
];
const nav = document.querySelector("#earlier nav")!;
for (const name of earlier) {
  const slug = name.toLowerCase(),
    title = slug === "recursive" ? "Recursive dynamics" : name;
  nav.append(
    !offline || offline.includes(slug)
      ? link(slug, title)
      : node("span", title),
  );
}
if (offline && earlier.some((name) => !offline.includes(name.toLowerCase()))) {
  document.querySelector("#earlier p")!.textContent =
    "These experiments led to the current series. Underlined worlds are included in this offline collection.";
}

import observation from "../../../../docs/programme/long.jsonl?raw";
type Epoch = {
  through: number;
  serial: number;
  exact: number;
  top: { sequences: string[]; released: number; ids: number[] };
};
const epochs: Epoch[] = observation
  .trim()
  .split("\n")
  .map((row) => JSON.parse(row));
const graph = document.querySelector("#epochs")!;
const line = document.querySelector<HTMLOutputElement>("#line")!;
const peak = Math.max(...epochs.map((e) => e.serial));
epochs.forEach((e, i) => {
  const bar = node("button", String(e.serial));
  bar.style.height = (e.serial / peak) * 100 + "%";
  bar.title = bar.ariaLabel =
    "Through tick " +
    e.through.toLocaleString("en-US") +
    " · " +
    e.serial +
    " repeat handoffs";
  bar.setAttribute("aria-pressed", "false");
  bar.onclick = () => {
    for (const sibling of graph.children)
      sibling.setAttribute("aria-pressed", String(sibling === bar));
    const fmt = (x: number) => x.toLocaleString("en-US");
    line.replaceChildren(
      node("strong", e.top.sequences.join(" → ")),
      node(
        "span",
        "At tick " + fmt(e.top.released) + " · " + e.top.ids.join(", "),
      ),
      node(
        "span",
        "Ticks " +
          fmt(e.through - 101375) +
          "–" +
          fmt(e.through) +
          " · " +
          fmt(e.serial) +
          " of " +
          fmt(e.exact) +
          " exact releases continued a line.",
      ),
    );
  };
  graph.append(bar);
  if (i === epochs.length - 1) bar.click();
});
