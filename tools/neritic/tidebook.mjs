// node tools/neritic/tidebook.mjs
// Bake the daily observations into the page. The films stay next to it so
// that a reader can open the book and the original files directly on disk.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { worlds } from "../../apps/lab/src/neritic/catalogue.ts";
import { episodes } from "../../apps/lab/src/neritic/episodes.ts";
import { variants } from "../../apps/lab/src/neritic/variants.ts";
import { studies as estuary } from "../../apps/lab/src/estuary/studies.ts";

const root = new URL("../../docs/neritic/", import.meta.url);
const has = (path) => existsSync(new URL(path, root));
const filmed = (id) => has(`plates/${id}.jpg`) && has(`plates/${id}.mp4`);
const modes = ["live", "off", "clone", "redraw"];
const studies = [];

function add(study, extended = false) {
  const { round, name } = study;
  const id = extended ? "fifth-watch" : String(round);
  const path = `data/${id}.jsonl`;
  if (!has(path) || !filmed(id) || !has(`rounds/${round}.md`)) return;
  const records = readFileSync(new URL(path, root), "utf8")
    .trim()
    .split(/\r?\n/)
    .flatMap((line) => JSON.parse(line));
  const days = records[0]?.census?.length;
  const seeds = [...new Set(records.map((r) => r.seed))].sort((a, b) => a - b);
  const arms = extended ? ["live"] : modes;
  const seed = extended ? 1 : study.seed;
  const tick = extended ? (records[0]?.filmTick ?? records[0]?.tick) : study.tick;
  const labels = extended ? study.arms.slice(0, 1) : study.arms;
  if (
    !days ||
    !seeds.includes(seed) ||
    !seeds.every(Number.isInteger) ||
    (!extended && seeds.length < 2) ||
    records.length !== (extended ? 1 : seeds.length * arms.length) ||
    labels.length !== arms.length ||
    !labels.every((s) => s?.trim()) ||
    !Number.isInteger(tick) ||
    tick < 0 ||
    tick > days * 960
  )
    throw Error("Incomplete census or film metadata in " + id);

  // Both formats start with day. Turnover's next five fields end with
  // plates held and plates built. Estuary's family count is column three.
  const metrics =
    round === 41
      ? [
          "Living swimmers",
          "Births to date",
          "Deaths to date",
          "Plates held",
          "Plates built to date",
        ]
      : [
          "Living cells",
          "Family labels",
          "Births to date",
          "Deaths to date",
          "Highest generation",
        ];
  const series = {};
  for (const s of seeds) {
    series[s] = arms.map((arm) => {
      const row = records.find((r) => r.arm === arm && r.seed === s);
      if (
        !row ||
        row.census?.length !== days ||
        (round !== 41 && (row.round !== round || row.days !== days))
      )
        throw Error(`Missing or mismatched census in ${id} · ${s} · ${arm}`);
      return row.census.map((daily, i) => {
        const counts = daily.slice(1, 6);
        if (
          daily[0] !== i + 1 ||
          counts.length !== 5 ||
          !counts.every((v) => Number.isSafeInteger(v) && v >= 0)
        )
          throw Error(`Invalid census in ${id} · ${s} · ${arm} · day ${i + 1}`);
        return counts;
      });
    });
  }
  let { question, result, caption } = study;
  if (extended) {
    const [n, families, births, deaths] = series[seed][0].at(-1);
    question = `What remained after ${days} days in ${name}?`;
    result = `The final census recorded ${n} living cells and ${families} surviving family ${families === 1 ? "label" : "labels"}. The run accumulated ${births} births and ${deaths} deaths.`;
    caption =
      records[0].caption || "A separate run on seed 1. The chart covers the entire watch.";
  }
  const follow = !extended && filmed("lens" + id) ? study.follow : null;
  studies.push({
    id,
    round,
    title: extended ? "Fifth watch" : name,
    question,
    result,
    caption,
    seed,
    tick,
    follow,
    arms,
    labels,
    metrics,
    days,
    series,
  });
}

add({
  ...worlds[40],
  ...episodes[41],
  round: 41,
  tick: episodes[41].tick - 15,
  arms: modes.map((mode) => variants[41][mode]),
});
for (const study of estuary) {
  if (study.round < 42 || study.round > 50) continue;
  // The draft gallery entry precedes the choice of a real replay tick.
  if (study.result === "Observation in progress") continue;
  add(study);
  if (study.round === 50) add(study, true);
}
if (!studies.length) throw Error("No finished studies");

// This function is embedded as a plain script. No imports, web fonts or
// network requests are needed when the archive is opened over file://.
function reader() {
  const el = (id) => document.getElementById(id);
  const { studies } = JSON.parse(el("data").textContent);
  const strip = el("strip"),
    video = el("clip"),
    cursor = el("day");
  const seed = el("seed"),
    metric = el("metric"),
    chart = el("chart");
  const colours = ["#8cf1cc", "#ffbd80", "#a7c3ff", "#fba6cc"];
  const dashes = ["", "9 4", "2 4", "12 4 2 4"];
  let study, index;

  for (const [i, entry] of studies.entries()) {
    const card = document.createElement("button");
    const photo = new Image();
    photo.src = "plates/" + entry.id + ".jpg";
    photo.alt = "";
    card.append(
      photo,
      entry.id === "fifth-watch" ? entry.title : entry.round + " · " + entry.title,
    );
    card.onclick = () => show(i);
    strip.append(card);
  }
  function aquarium(s, mode, t, follow) {
    const app = study.round === 41 ? "Neritic.html" : "Estuary.html";
    const params = new URLSearchParams({
      round: study.round,
      seed: s,
      tick: t,
      quiet: 1,
      mode,
    });
    if (follow) params.set("lens", follow);
    return app + "?" + params;
  }
  function playView(close) {
    const lens = !!(close && study.follow);
    const file = (lens ? "lens" : "") + study.id;
    const src = "plates/" + file;
    const playing = !video.paused;
    video.poster = el("photo").href = src + ".jpg";
    video.src = el("film").href = src + ".mp4";
    video.setAttribute("aria-label", study.title + (lens ? " close-up" : " full tank"));
    if (playing) video.play().catch(() => {});
    el("wide").setAttribute("aria-pressed", !lens);
    el("lens").setAttribute("aria-pressed", lens);
    el("enter").href = aquarium(study.seed, "live", study.tick, lens && study.follow);
    const hash = "#" + study.id + (lens ? "/" + file : "");
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }
  function centre() {
    const selected = strip.children[index];
    strip.scrollLeft = selected.offsetLeft + (selected.offsetWidth - strip.clientWidth) / 2;
  }
  function show(i, close = false) {
    index = i;
    study = studies[i];
    const old = study.round === 41;
    const watch = study.id === "fifth-watch";
    for (const [j, button] of Array.from(strip.children).entries())
      button.setAttribute("aria-pressed", j === i);
    centre();
    el("prev").disabled = i === 0;
    el("next").disabled = i === studies.length - 1;
    document.title = study.title + " · Neritic Tidebook";
    el("chapter").textContent =
      "Round " +
      study.round +
      "  /  " +
      (old ? "Neritic" : watch ? "Extended run" : "Estuary");
    for (const key of ["title", "question", "result", "caption"])
      el(key).textContent = study[key] || "";
    el("moment").textContent = `Seed ${study.seed} · Tick ${study.tick} · ${study.labels[0]}`;
    el("journal").href = "rounds/" + study.round + ".md";
    el("raw").href = "data/" + study.id + ".jsonl";
    el("views").hidden = !study.follow;
    el("lens").textContent = "Follow " + (old ? "swimmer " : "cell ") + study.follow;
    playView(close);
    el("units").textContent = old
      ? "Round 41 counts swimmers and the plates they carry. The four treatments diverge after day four. This census did not track family labels."
      : "From round 42, each living cell counts separately. Cells inherit a family label at birth. We count each label once if any cell bearing it survives.";
    el("design").textContent = watch
      ? "One extended run, with no paired controls."
      : "Compare treatments on the same seed. Matching lines can overlap.";
    seed.replaceChildren(...Object.keys(study.series).map((s) => new Option("Seed " + s, s)));
    seed.value = study.seed;
    seed.disabled = watch;
    metric.replaceChildren(...study.metrics.map((name, n) => new Option(name, n)));
    cursor.max = study.days;
    cursor.value = study.days;
    draw();
  }
  function draw() {
    const rows = study.series[seed.value];
    const column = Number(metric.value);
    const high = Math.max(2, ...rows.flatMap((r) => r.map((day) => day[column])));
    const step = 10 ** Math.max(0, Math.floor(Math.log10(high)) - 1);
    const ceiling = Math.ceil(high / (step * 2)) * step * 2;
    el("top").textContent = ceiling;
    el("mid").textContent = ceiling / 2;
    el("end").textContent = "Day " + study.days;
    const width = chart.clientWidth;
    const x = (i) => 5 + (i * (width - 10)) / Math.max(1, study.days - 1);
    const y = (n) => 166 - (156 * n) / ceiling;
    chart.setAttribute("viewBox", "0 0 " + width + " 180");
    const line = (i) => `<line x2="${width}" y1="${y(i)}" y2="${y(i)}" stroke="#34525b"/>`;
    const paths = rows.map((row, n) => {
      const points = row.map((day, i) => x(i) + "," + y(day[column])).join(" ");
      return `<polyline points="${points}" stroke="${colours[n]}" stroke-width="2.2" stroke-dasharray="${dashes[n]}"/>`;
    });
    const day = Number(cursor.value),
      here = x(day - 1);
    const values = rows.map((row) => row[day - 1][column]);
    const marks = values.map(
      (v, n) =>
        `<circle cx="${here}" cy="${y(v)}" r="4" fill="${colours[n]}" stroke="#091f29"/>`,
    );
    chart.innerHTML =
      line(0) +
      line(ceiling / 2) +
      line(ceiling) +
      paths.join("") +
      `<path d="M${here} 6V172" stroke="#fff" opacity=".48"/>` +
      marks.join("");
    el("reading").textContent = "Day " + day;
    const keys = el("keys");
    if (keys.children.length !== rows.length) {
      keys.replaceChildren(
        ...rows.map((_, n) => {
          const a = document.createElement("a");
          a.style.color = colours[n];
          // Several controls can coincide exactly. Isolate a trace by
          // hovering or tabbing to its name without changing the reading.
          a.onmouseenter = a.onfocus = () => highlight(n);
          a.onmouseleave = a.onblur = () => highlight();
          a.innerHTML = `<svg width="32" height="4" aria-hidden="true"><path d="M0 2H32" stroke="currentColor" stroke-width="3" stroke-dasharray="${dashes[n]}"/></svg><span></span><b></b>`;
          return a;
        }),
      );
    }
    for (const [n, a] of Array.from(keys.children).entries()) {
      a.querySelector("span").textContent = study.labels[n] + " ↗";
      a.querySelector("b").textContent = values[n];
      a.href = aquarium(seed.value, study.arms[n], day * 960);
      a.title = "Open " + study.labels[n] + " at the end of day " + day;
    }
  }
  function highlight(arm) {
    for (const selector of ["polyline", "circle"]) {
      chart.querySelectorAll(selector).forEach((mark, n) => {
        mark.style.opacity = arm === undefined || arm === n ? 1 : 0.15;
      });
    }
  }
  function openHash() {
    const [id, view] = location.hash.slice(1).split("/");
    const i = studies.findIndex((s) => s.id === id);
    show(i < 0 ? 0 : i, view === "lens" + id);
  }
  el("prev").onclick = () => show(index - 1);
  el("next").onclick = () => show(index + 1);
  el("wide").onclick = () => playView(false);
  el("lens").onclick = () => playView(true);
  chart.onclick = (event) => {
    const at =
      (event.clientX - chart.getBoundingClientRect().left - 5) / (chart.clientWidth - 10);
    cursor.value = 1 + Math.round(at * (study.days - 1));
    draw();
  };
  cursor.oninput = seed.onchange = metric.onchange = draw;
  window.addEventListener("resize", () => {
    centre();
    draw();
  });
  window.addEventListener("hashchange", openHash);
  openHash();
}

const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>Neritic Tidebook</title>
<style>
  :root {
    color-scheme:dark;
    --ink:#f4f8ef; --soft:#b1c9cf; --sea:#8cf1cc; --line:#31505a;
    --gold:#ffce99; --night:#071d26;
  }
  * { box-sizing:border-box }
  [hidden] { display:none !important }
  body {
    margin:0 auto; padding:0 clamp(16px,4vw,56px) 36px; max-width:1320px;
    background:var(--night); color:var(--ink); font:16px/1.5 system-ui,sans-serif;
    font-variant-numeric:tabular-nums;
  }
  a { color:var(--sea); text-underline-offset:4px; text-decoration-color:#46786c }
  a:hover { text-decoration-color:currentColor }
  :focus-visible { outline:2px solid var(--gold); outline-offset:3px }
  button,select {
    cursor:pointer; background:#103441; color:var(--ink); font:inherit; font-size:14px;
    padding:8px 14px; border:1px solid #3d626a; border-radius:7px; min-height:44px;
    max-width:100%;
  }
  button:hover:not(:disabled),select:hover { border-color:var(--sea) }
  button:disabled { cursor:default; opacity:.38 }
  select:disabled { cursor:default; opacity:1 }
  h1,h2,h3,p,figure { margin:0 }
  h1,h2,h3,#question { font:normal 32px/1.12 Georgia,serif; letter-spacing:-.025em }
  h2 { font-size:clamp(44px,4.4vw,64px); margin:5px 0 20px }
  h3 { font-size:30px }
  .row,header,footer,nav { display:flex; align-items:center; flex-wrap:wrap; gap:10px 22px }
  header,footer,.spread { justify-content:space-between }
  header { padding:20px 0; border-bottom:1px solid var(--line) }
  #chapter,header span {
    font:600 12px/1.5 system-ui,sans-serif; color:var(--sea);
    letter-spacing:.15em; text-transform:uppercase;
  }
  h1 { display:flex; align-items:center; gap:14px; letter-spacing:-.035em; font-size:34px }
  h1 span { border-left:1px solid var(--line); padding-left:16px }
  header nav,footer,figcaption,.links,#units,#design,#hint { font-size:14px }
  .gallery { display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:14px; padding:20px 0 24px; align-items:center }
  .gallery > button { border-radius:50%; width:44px; padding:0; font-size:22px; background:transparent }
  #strip {
    display:flex; gap:14px; overflow:auto; position:relative;
    padding:4px 4px 6px; scrollbar-width:thin; scrollbar-color:#41636b transparent;
  }
  #strip button {
    flex:none; min-width:112px; max-width:190px; padding:0 0 5px; border:none; border-radius:0;
    background:none; font-size:13px; color:var(--soft); border-bottom:2px solid transparent;
  }
  #strip img { display:block; width:100%; height:58px; object-fit:cover; object-position:center 68%; margin-bottom:5px; border-radius:5px }
  #strip button[aria-pressed=true] { border-color:var(--sea); color:var(--sea); font-weight:600 }
  #strip button:hover { color:var(--ink) }
  .plate { display:grid; grid-template-columns:minmax(0,1.95fr) minmax(285px,1fr); gap:clamp(24px,4vw,54px) }
  video { width:100%; aspect-ratio:8/5; display:block; background:#05161c; border-radius:10px }
  figcaption { padding-top:14px }
  #views { gap:0 }
  #views button { background:transparent; border-radius:0 7px 7px 0 }
  #views button:first-child { border-radius:7px 0 0 7px }
  #views button[aria-pressed=true] { background:#19434a; color:var(--sea); border-color:#58958b }
  article { align-self:center }
  #question { font-size:clamp(23px,2.1vw,30px); line-height:1.16; font-style:italic; color:var(--gold) }
  #result { margin:12px 0 22px }
  #moment { color:var(--sea); font-size:13px; letter-spacing:.015em; border-top:1px solid var(--line); padding-top:17px }
  #caption,#units,#design,#hint { color:var(--soft) }
  #caption { margin:7px 0 22px }
  #enter { display:inline-block; color:#073333; background:var(--sea); border-radius:30px; padding:12px 20px; font-size:15px; font-weight:650; text-decoration:none }
  #enter:hover { background:#beffe7 }
  .census,footer { margin-top:36px; border-top:1px solid var(--line); padding-top:26px }
  #units { margin:12px 0 0 }
  .graph { display:grid; grid-template-columns:auto minmax(0,1fr); gap:0 10px; margin:22px 0 14px }
  .axis { display:flex; flex-direction:column; justify-content:space-between; text-align:right; padding:1px 0 5px }
  .axis,.dates { color:var(--soft); font-size:12px }
  #chart { width:100%; height:180px; fill:none; cursor:crosshair; overflow:visible }
  .dates { grid-column:2; padding:0 4px }
  .scrub { display:grid; grid-template-columns:1fr auto; align-items:center; gap:18px }
  input { cursor:pointer; width:100%; accent-color:var(--sea); margin:0; height:40px }
  output { min-width:7ch; text-align:right; color:var(--sea); font-weight:600 }
  #keys { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:4px 24px; margin:8px 0 12px }
  #keys a { display:flex; align-items:center; font-size:14px; gap:10px; border-top:1px solid var(--line); min-height:50px; text-decoration:none }
  #keys svg { flex:none }
  #keys a:hover span { text-decoration:underline }
  #keys b { margin-left:auto; font-size:22px; font-weight:500 }
  footer { gap:24px; padding-bottom:20px }
  @media(max-width:840px) {
    .plate { grid-template-columns:1fr }
    h2 { margin-bottom:10px }
    #keys { grid-template-columns:repeat(2,minmax(0,1fr)) }
  }
  @media(max-width:560px) {
    .gallery { gap:7px; padding:10px 0 14px }
    #strip { gap:10px }
    #strip button { min-width:96px }
    #strip img { height:48px }
    #views button { font-size:13px; padding:8px 12px }
    header { padding:15px 0 10px }
    header nav { font-size:13px }
    header nav a,footer a,figcaption a,.links a { padding:6px 0 }
    .row,nav { gap:8px 14px }
    h2 { font-size:40px }
    #keys { grid-template-columns:1fr }
    #keys a { min-height:44px }
    #keys b { font-size:19px }
    .filters { gap:8px }
    select { padding:7px 8px }
  }
</style>
<header>
  <h1><svg width="36" height="28" viewBox="0 0 36 28" aria-hidden="true" fill="none" stroke="#8cf1cc" stroke-width="2"><path d="M1 8q8-8 17 0t17 0M1 15q8-8 17 0t17 0M1 22q8-8 17 0t17 0"/></svg>Tidebook <span>Neritic V</span></h1>
  <nav aria-label="Archive"><a href="Fieldbook.html">Earlier studies</a><a href="../shallows/day.png">Shallows plate</a><a href="README-V.md">Journal</a></nav>
</header>
<main>
  <nav class="gallery" aria-label="Choose a film">
    <button id="prev" aria-label="Previous study">←</button>
    <div id="strip"></div>
    <button id="next" aria-label="Next study">→</button>
  </nav>
  <section class="plate" aria-labelledby="title">
    <figure>
      <video id="clip" controls loop muted playsinline preload="metadata"></video>
      <figcaption class="row spread">
        <div id="views" class="row"><button id="wide">Full tank</button><button id="lens">Close-up</button></div>
        <div class="row"><a id="photo">Still</a><a id="film">MP4</a></div>
      </figcaption>
    </figure>
    <article>
      <p id="chapter"></p>
      <h2 id="title" aria-live="polite"></h2>
      <p id="question"></p>
      <p id="result"></p>
      <p id="moment"></p>
      <p id="caption"></p>
      <div class="row links"><a id="enter">Enter aquarium ↗</a><a id="journal">Field notes</a></div>
    </article>
  </section>
  <section class="census" aria-labelledby="census-heading">
    <div class="row spread">
      <h3 id="census-heading">Daily census</h3>
      <div class="row filters">
        <select id="seed" aria-label="Chart seed"></select>
        <select id="metric" aria-label="Measurement"></select>
      </div>
    </div>
    <p id="units"></p>
    <p id="design"></p>
    <div class="graph">
      <div class="axis"><span id="top"></span><span id="mid"></span><span>0</span></div>
      <svg id="chart" aria-label="Daily counts by treatment" role="img"></svg>
      <div class="dates row spread"><span>Day 1</span><span id="end"></span></div>
    </div>
    <div class="scrub"><input type="range" min="1" id="day" aria-label="Census day"><output id="reading" for="day"></output></div>
    <div id="keys"></div>
    <div id="hint" class="row spread"><span>Choose a day, then a treatment to open its aquarium at the end of that day.</span><a id="raw">Raw data · JSONL</a></div>
  </section>
</main>
<footer>
  <nav aria-label="Aquariums"><a href="Neritic.html">Neritic aquarium</a><a href="Estuary.html">Estuary aquarium</a></nav>
  <nav aria-label="Programme notes"><a href="SYNTHESIS-V.md">Findings</a><a href="REPLAY-V.md">Replay guide</a></nav>
</footer>
<script id="data" type="application/json">${JSON.stringify({ studies }).replaceAll("<", "\\u003c")}</script>
<script>(${reader.toString()})();</script>
</html>`;
writeFileSync(new URL("Tidebook.html", root), html);
console.log("Tidebook ·", studies.map((s) => s.id).join(", "));
