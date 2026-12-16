import index from "../../../../docs/ecology/index.json";

type Entry = (typeof index)[number];

const offline = Boolean(document.documentElement.dataset.offline);
const images = import.meta.env.DEV
  ? import.meta.glob<string>("../../../../docs/ecology/evidence/*.png", {
      eager: true,
      query: "?url",
      import: "default",
    })
  : {};

const imgSrc = (e: Entry) =>
  offline
    ? `./evidence/${encodeURIComponent(e.image)}`
    : images[`../../../../docs/ecology/evidence/${e.image}`] ?? "";

const worldHref = (slug: string) => (offline ? `./${slug}.html` : `/${slug}/`);

const entries = [...index].sort((a, b) => a.round - b.round);
const latest = entries[entries.length - 1];
const latestLink = document.getElementById("open-latest") as HTMLAnchorElement;
latestLink.href = worldHref(latest.slug);
latestLink.textContent = `Open R${latest.round}: ${latest.name} →`;
const morphogenLink = document.getElementById("open-morphogen") as HTMLAnchorElement | null;
if (morphogenLink) morphogenLink.href = worldHref("morphogen");
const genesisLink = document.getElementById("open-genesis") as HTMLAnchorElement | null;
if (genesisLink) genesisLink.href = worldHref("genesis");
const morpholabLink = document.getElementById("open-morpholab") as HTMLAnchorElement | null;
if (morpholabLink) morpholabLink.href = worldHref("morpholab");
const bioscapeLink = document.getElementById("open-bioscape") as HTMLAnchorElement | null;
if (bioscapeLink) bioscapeLink.href = worldHref("bioscape");
const refLink = document.querySelector<HTMLAnchorElement>('.quick a[href="/shallows/"]');
if (refLink) refLink.href = worldHref("shallows");

const dialog = document.getElementById("lightbox") as HTMLDialogElement;
document.getElementById("lb-close")!.onclick = () => dialog.close();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
}

function thumb(e: Entry) {
  const b = el("button");
  b.type = "button";
  b.className = "thumb";
  const img = el("img");
  img.src = imgSrc(e);
  img.alt = `${e.name} aquarium`;
  b.append(img);
  b.onclick = () => {
    document.getElementById("lb-title")!.textContent = `Round ${e.round} · ${e.name}`;
    const big = document.getElementById("lb-img") as HTMLImageElement;
    big.src = img.src;
    big.alt = img.alt;
    dialog.showModal();
  };
  return b;
}

function makeChooser(label: string) {
  const card = el("article");
  const select = el("select");
  select.setAttribute("aria-label", label);
  for (const e of entries) {
    select.add(new Option(`R${String(e.round).padStart(2, "0")} · ${e.name}`, e.slug));
  }
  const body = el("div");
  card.append(select, body);
  document.querySelector(".pair")!.append(card);
  return {
    select,
    show(e: Entry) {
      select.value = e.slug;
      const play = el("a", `Launch ${e.name} →`);
      play.href = worldHref(e.slug);
      play.className = "play";
      body.replaceChildren(
        thumb(e),
        el("h3", e.direction),
        el("p", e.question),
        el("p", e.finding),
        el("small", `Emergent: ${e.emergent}`),
        play,
      );
    },
  };
}

const left = makeChooser("Left world");
const right = makeChooser("Right world");
let a = entries[0];
let b = entries[entries.length - 1];

function renderPair(first: Entry, second: Entry) {
  a = first;
  b = second;
  left.show(a);
  right.show(b);
}
renderPair(a, b);

left.select.onchange = () => {
  const next = entries[left.select.selectedIndex];
  renderPair(next, b);
};
right.select.onchange = () => {
  const next = entries[right.select.selectedIndex];
  renderPair(a, next);
};
document.getElementById("swap")!.onclick = () => renderPair(b, a);

const list = document.getElementById("round-list")!;
for (const e of entries) {
  const li = el("li");
  const copy = el("div");
  const h = el("h3");
  const badge = el("span", `R${String(e.round).padStart(2, "0")}`);
  badge.className = "badge";
  const aLink = el("a", e.name);
  aLink.href = worldHref(e.slug);
  h.append(badge, aLink);
  copy.append(
    h,
    el("strong", e.question),
    el("p", e.finding),
    el("small", `Replaced: ${e.replaced} · Emergent: ${e.emergent}`),
  );
  const acts = el("div");
  acts.className = "acts";
  const play = el("a", "Play →");
  play.href = worldHref(e.slug);
  play.className = "play";
  const cmp = el("button", "Compare with Shallows");
  cmp.onclick = () => {
    renderPair(entries[0], e);
    document.querySelector(".compare")!.scrollIntoView({ behavior: "smooth" });
  };
  acts.append(play, cmp);
  li.append(thumb(e), copy, acts);
  list.append(li);
}
