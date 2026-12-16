import "../theme-core.ts";
import index from "../../../../docs/emergence/index.json";
import supplied from "../../../../docs/emergence/supplied.json";

type Entry = (typeof index)[number];
const offline = document.documentElement.dataset.bundled?.split(" ");
const images = import.meta.env.DEV
  ? import.meta.glob<string>("../../../../docs/emergence/evidence/*.png", {
      eager: true,
      query: "?url",
      import: "default",
    })
  : {};
const source = (e: Entry) =>
  offline
    ? "./evidence/" + encodeURIComponent(e.image)
    : images["../../../../docs/emergence/evidence/" + e.image];
const href = (slug: string) =>
  offline ? "./" + slug + ".html" : "/" + slug + "/";
for (const [id, slug] of [
  ["last", "kin"],
  ["aquarium", "shallows"],
  ["earlier", "programme"],
]) {
  const a = document.querySelector<HTMLAnchorElement>("#" + id)!;
  if (offline && !offline.includes(slug)) a.remove();
  else a.href = href(slug);
}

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

for (const e of [...index].sort((a, b) => a.number - b.number)) {
  const li = node("li");
  const frame = node("button");
  frame.type = "button";
  frame.className = "frame";
  frame.setAttribute("aria-label", "Enlarge " + e.name + " image");
  const img = node("img");
  img.src = source(e);
  img.alt = e.name + " aquarium";
  frame.append(img);
  frame.onclick = () => {
    dialog.querySelector("h2")!.textContent = e.name;
    const large = dialog.querySelector("img")!;
    large.alt = img.alt;
    large.src = img.src;
    dialog.showModal();
  };
  const copy = node("div");
  const title = node("h3");
  const status = node("span", e.verdict);
  status.className = "status";
  title.append(
    node("span", String(e.number).padStart(2, "0")),
    link(e.slug, e.name),
    status,
  );
  copy.append(title, node("strong", e.question), node("p", e.finding));
  const actions = node("div");
  actions.className = "actions";
  actions.append(link(e.slug, "Open the tank →"));
  li.append(frame, copy, actions);
  document.querySelector("#experiments ol")!.append(li);
}

// Removed: the rule is gone and nothing took its place. Replaced: bodies now
// do it by a mechanism with its own consequences. Still written: an author's
// rule remains, perhaps a simpler one.
const states: Record<string, string> = {
  removed: "Removed",
  replaced: "Replaced by a mechanism",
  kept: "Still written",
  emerged: "Emerged",
};
const body = document.querySelector("#supplied tbody")!;
for (const row of supplied) {
  const tr = node("tr");
  const now = node("td", row.now);
  now.dataset.state = row.state;
  const state = node("td", states[row.state] ?? row.state);
  state.dataset.state = row.state;
  tr.append(node("td", row.behaviour), node("td", row.shallows), now, state);
  body.append(tr);
}
