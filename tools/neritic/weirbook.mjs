// node tools/neritic/weirbook.mjs
// Bake completed observations into a file:// reader. Keep the original films,
// notebooks and JSONL files on disk beside it so the archive stays inspectable.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { studies as estuary } from "../../apps/lab/src/estuary/studies.ts";

const root = new URL("../../docs/neritic/", import.meta.url);
const has = (path) => existsSync(new URL(path, root));
const filmed = (id) => has(`plates/${id}.jpg`) && has(`plates/${id}.mp4`);
const modes = ["live", "off", "clone", "redraw"];
const metrics = [
  "Living cells",
  "Family labels",
  "Births to date",
  "Deaths to date",
  "Highest generation",
];
const studies = [];

function add(study, watch = false) {
  const { round, name } = study;
  const id = watch ? "sixth-watch" : String(round);
  const path = `data/${id}.jsonl`;
  if (!has(path) || !filmed(id) || !has(`rounds/${round}.md`)) return;
  const records = readFileSync(new URL(path, root), "utf8")
    .trim()
    .split(/\r?\n/)
    .flatMap((line) => JSON.parse(line));
  const first = records[0];
  const days = first?.census?.length;
  const seeds = [...new Set(records.map((r) => r.seed))].sort((a, b) => a - b);
  const arms = watch ? ["live"] : modes;
  const labels = watch ? study.arms.slice(0, 1) : study.arms;
  const seed = watch ? 1 : study.seed;
  const tick = watch ? (first?.filmTick ?? first?.tick) : study.tick;
  if (
    !days ||
    !seeds.includes(seed) ||
    !seeds.every((s) => Number.isInteger(s) && s >= 0 && s <= 0xffffffff) ||
    (!watch && seeds.length < 2) ||
    records.length !== (watch ? 1 : seeds.length * arms.length) ||
    labels.length !== arms.length ||
    !labels.every((s) => s?.trim()) ||
    !Number.isInteger(tick) ||
    tick < 0 ||
    tick > days * 960
  )
    throw Error("Incomplete census or film metadata in " + id);

  const series = {};
  for (const s of seeds) {
    series[s] = arms.map((arm) => {
      const row = records.find((r) => r.arm === arm && r.seed === s);
      if (
        row?.round !== round ||
        row.days !== days ||
        row.census?.length !== days
      )
        throw Error(`Missing or mismatched census in ${id} · ${s} · ${arm}`);
      return row.census.map((daily, i) => {
        const counts = daily.slice(1, 1 + metrics.length);
        if (
          daily[0] !== i + 1 ||
          counts.length !== metrics.length ||
          !counts.every((v) => Number.isSafeInteger(v) && v >= 0)
        )
          throw Error(`Invalid census in ${id} · ${s} · ${arm} · day ${i + 1}`);
        return counts;
      });
    });
  }
  let { question, result, caption } = study;
  if (watch) {
    const [cells, families, births, deaths] = series[seed][0].at(-1);
    question = `What remained after ${days} days in ${name}?`;
    result = `The final census recorded ${cells} living ${cells === 1 ? "cell" : "cells"} and ${families} surviving family ${families === 1 ? "label" : "labels"}. The run accumulated ${births} births and ${deaths} deaths.`;
    caption =
      first.caption || "This separate run follows seed 1 for the entire watch.";
  }
  studies.push({
    id,
    round,
    title: watch ? "Sixth watch" : name,
    question,
    result,
    caption,
    seed,
    tick,
    follow: !watch && filmed("lens" + id) ? study.follow : null,
    arms,
    labels,
    days,
    series,
  });
}

for (const study of estuary) {
  if (
    study.round < 51 ||
    study.round > 60 ||
    study.result === "Observation in progress"
  )
    continue;
  add(study);
  if (study.round === 60) add(study, true);
}

// Embedded as a plain script. A chart selection never changes the recorded
// clip or its replay seed. Only the treatment links use the census controls.
function reader() {
  const el = (id) => document.getElementById(id);
  const { studies, metrics } = JSON.parse(el("data").textContent);
  if (!studies.length) return;
  const strip = el("strip");
  const video = el("clip");
  const seed = el("seed");
  const metric = el("metric");
  const cursor = el("day");
  const chart = el("chart");
  const keys = el("keys");
  const colours = ["#007067", "#b24219", "#3656b7", "#90447f"];
  const dashes = ["", "9 4", "2 4", "12 4 2 4"];
  let index, study;

  for (const [i, entry] of studies.entries()) {
    const card = document.createElement("button");
    const photo = new Image();
    photo.src = "plates/" + (entry.follow ? "lens" : "") + entry.id + ".jpg";
    photo.alt = "";
    card.title = entry.title;
    card.append(
      photo,
      entry.id === "sixth-watch"
        ? entry.title
        : entry.round + " · " + entry.title,
    );
    card.onclick = () => show(i);
    strip.append(card);
  }
  metric.replaceChildren(...metrics.map((label, i) => new Option(label, i)));

  function aquarium(s, mode, tick, follow) {
    const params = new URLSearchParams({
      round: study.round,
      seed: s,
      mode,
      tick,
      quiet: 1,
    });
    if (follow) params.set("lens", follow);
    return "Estuary.html?" + params;
  }
  function playView(close, keepFrame = false) {
    const lens = !!(close && study.follow);
    const file = (lens ? "lens" : "") + study.id;
    const src = "plates/" + file;
    const playing = !video.paused;
    // Both cameras capture the same ticks. A paused inspection should stay
    // on that frame when the reader switches between the tank and lens.
    const at = keepFrame ? video.currentTime : 0;
    video.onloadedmetadata =
      at > 0
        ? () => {
            video.currentTime = Math.min(at, video.duration);
          }
        : null;
    video.poster = el("photo").href = src + ".jpg";
    video.src = el("film").href = src + ".mp4";
    video.setAttribute(
      "aria-label",
      study.title + (lens ? " close-up" : " full tank"),
    );
    if (playing) video.play().catch(() => {});
    el("wide").setAttribute("aria-pressed", !lens);
    el("lens").setAttribute("aria-pressed", lens);
    el("enter").href = aquarium(
      study.seed,
      "live",
      study.tick,
      lens && study.follow,
    );
    const hash = "#" + study.id + (lens ? "/" + file : "");
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }
  function centre() {
    const selected = strip.children[index];
    strip.scrollLeft =
      selected.offsetLeft + (selected.offsetWidth - strip.clientWidth) / 2;
  }
  function show(i, close = false) {
    index = i;
    study = studies[i];
    const watch = study.id === "sixth-watch";
    for (const [j, button] of Array.from(strip.children).entries())
      button.setAttribute("aria-pressed", j === i);
    centre();
    el("prev").disabled = i === 0;
    el("next").disabled = i === studies.length - 1;
    document.title = study.title + " · Neritic VI · Weirbook";
    el("chapter").textContent =
      `Round ${study.round}  /  ${study.days} days${watch ? "  /  Extended run" : ""}`;
    for (const key of ["title", "question", "result", "caption"])
      el(key).textContent = study[key] || "";
    el("moment").textContent =
      `Seed ${study.seed} · Tick ${study.tick} · ${study.labels[0]}`;
    el("journal").href = "rounds/" + study.round + ".md";
    el("raw").href = "data/" + study.id + ".jsonl";
    el("views").hidden = !study.follow;
    el("lens").textContent = "Follow cell " + study.follow;
    playView(close);

    const seeds = Object.keys(study.series);
    el("design").textContent = watch
      ? "One extended run on seed 1, without paired controls."
      : `Four treatments on each of ${seeds.length} seeds. Differences use ${study.labels[0]} as the reference on the same seed.`;
    seed.replaceChildren(...seeds.map((s) => new Option("Seed " + s, s)));
    seed.value = study.seed;
    seed.hidden = watch;
    el("delta").hidden = watch;
    cursor.max = study.days;
    cursor.value = study.days;
    keys.replaceChildren(
      ...study.labels.map((label, n) => {
        const a = document.createElement("a");
        a.style.color = colours[n];
        a.innerHTML = `<svg width="30" height="6" aria-hidden="true"><path d="M0 3H30" stroke="currentColor" stroke-width="3" stroke-dasharray="${dashes[n]}"/></svg><span></span><b></b><small></small><i aria-hidden="true">↗</i>`;
        a.querySelector("span").textContent = label;
        a.querySelector("small").hidden = watch;
        a.onmouseenter = a.onfocus = () => highlight(n);
        a.onmouseleave = a.onblur = () => highlight();
        return a;
      }),
    );
    draw();
  }
  function highlight(arm) {
    // Identical paths can coincide for many days after a shared start.
    for (const selector of ["polyline", "circle"]) {
      chart.querySelectorAll(selector).forEach((mark, n) => {
        mark.style.opacity = arm === undefined || arm === n ? 1 : 0.1;
      });
    }
  }
  function draw() {
    const rows = study.series[seed.value];
    const column = Number(metric.value);
    const day = Number(cursor.value);
    const high = Math.max(2, ...rows.flatMap((r) => r.map((d) => d[column])));
    const step = 10 ** Math.max(0, Math.floor(Math.log10(high)) - 1);
    const ceiling = Math.ceil(high / (step * 2)) * step * 2;
    el("top").textContent = ceiling;
    el("mid").textContent = ceiling / 2;
    el("end").textContent = "Day " + study.days;
    const width = chart.clientWidth;
    const x = (i) => 8 + (i * (width - 16)) / Math.max(1, study.days - 1);
    const y = (n) => 184 - (172 * n) / ceiling;
    chart.setAttribute("viewBox", "0 0 " + width + " 196");
    const grid = [0, ceiling / 2, ceiling].map(
      (n) => `<line x2="${width}" y1="${y(n)}" y2="${y(n)}" stroke="#bdccc5"/>`,
    );
    const paths = rows.map((row, n) => {
      const points = row.map((d, i) => x(i) + "," + y(d[column])).join(" ");
      return `<polyline points="${points}" stroke="${colours[n]}" stroke-width="2.5" stroke-dasharray="${dashes[n]}"/>`;
    });
    const here = x(day - 1);
    const values = rows.map((row) => row[day - 1][column]);
    const marks = values.map(
      (v, n) =>
        `<circle cx="${here}" cy="${y(v)}" r="4.5" fill="${colours[n]}" stroke="white"/>`,
    );
    chart.innerHTML =
      grid.join("") +
      paths.join("") +
      `<path d="M${here} 6V190" stroke="#173638" opacity=".56"/>` +
      marks.join("");
    el("reading").textContent = "Day " + day;
    cursor.setAttribute("aria-valuetext", "Day " + day);
    for (const [n, a] of Array.from(keys.children).entries()) {
      const delta = values[n] - values[0];
      a.querySelector("b").textContent = values[n];
      a.querySelector("small").textContent = !n
        ? "ref."
        : delta > 0
          ? "+" + delta
          : delta;
      a.href = aquarium(seed.value, study.arms[n], day * 960);
      a.title = "Open " + study.labels[n] + " at the end of day " + day;
    }
    el("units").textContent = [
      "Each living cell counts once, including cells joined to neighbours.",
      "Each founder label counts once while any cell bearing it survives.",
      "Births accumulate from the start of the run.",
      "Deaths accumulate from the start of the run.",
      "The highest generation reached so far includes cells that have since died.",
    ][column];
  }
  function openHash() {
    const [id, view] = location.hash.slice(1).split("/");
    const i = studies.findIndex((s) => s.id === id);
    show(i < 0 ? 0 : i, view === "lens" + id);
  }
  el("prev").onclick = () => show(index - 1);
  el("next").onclick = () => show(index + 1);
  el("wide").onclick = () => playView(false, true);
  el("lens").onclick = () => playView(true, true);
  strip.onkeydown = (e) => {
    const i = Array.from(strip.children).indexOf(e.target);
    const next = {
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      Home: 0,
      End: studies.length - 1,
    }[e.key];
    if (strip.children[next]) {
      e.preventDefault();
      show(next);
      strip.children[next].focus({ preventScroll: true });
    }
  };
  chart.onclick = (event) => {
    const at =
      (event.clientX - chart.getBoundingClientRect().left - 8) /
      (chart.clientWidth - 16);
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
<title>Weirbook · Neritic VI</title>
<style>
  :root {
    --deep:#071f29; --white:#f6f6f0; --foam:#a4f0d9; --gold:#ffda99;
    --muted:#b5ccd1; --line:#33505a; --ink:#123234; --slate:#436261; --rule:#bbcfc9;
  }
  * { box-sizing:border-box }
  [hidden] { display:none !important }
  body {
    margin:0; background:var(--deep); color:var(--white);
    font:16px/1.48 system-ui,sans-serif; font-variant-numeric:tabular-nums;
  }
  .wrap { max-width:1360px; padding-inline:clamp(18px,4.4vw,64px); margin:auto }
  .row,header,footer,nav,h1 { display:flex; align-items:center; flex-wrap:wrap; gap:12px 24px }
  header,footer,.spread { justify-content:space-between }
  h1,h2,h3,p,figure { margin:0 }
  h1,h2,h3,#question { font:normal 34px/1.08 Georgia,serif; letter-spacing:-.03em }
  a { color:var(--foam); text-underline-offset:5px; text-decoration-color:#537f7b }
  a:hover { text-decoration-color:currentColor }
  :focus-visible { outline:2px solid var(--gold); outline-offset:3px }
  button,select,input { color:inherit; font:inherit; cursor:pointer; min-height:44px; margin:0 }
  button { border:none; background:none; padding:0 }
  button:disabled { opacity:.35; cursor:default }
  header { padding-block:19px; border-bottom:1px solid var(--line) }
  h1 { gap:13px; font-size:36px; letter-spacing:-.045em }
  h1 span,#chapter {
    color:var(--foam); font:650 12px/1.5 system-ui,sans-serif;
    text-transform:uppercase; letter-spacing:.14em;
  }
  h1 span { border-left:1px solid #547580; padding-left:16px; margin-left:3px }
  header nav,footer,figcaption,.links,#hint,#units,#design { font-size:14px }
  header a { color:var(--white); text-decoration:none }
  header a:hover { color:var(--foam) }
  .plate,.panel {
    display:grid; grid-template-columns:minmax(0,1.72fr) minmax(310px,1fr);
    gap:clamp(24px,4vw,60px); align-items:center;
  }
  .plate { padding-block:clamp(22px,2.6vw,38px) 26px }
  video { display:block; width:100%; aspect-ratio:8/5; background:#03181e; border-radius:10px }
  figcaption { padding-top:14px }
  #views { display:flex; background:#103340; border-radius:8px; padding:3px }
  #views button { min-height:38px; padding:6px 15px; color:var(--muted); border-radius:6px }
  #views button:hover { color:white }
  #views button[aria-pressed=true] { background:#265460; color:var(--white); font-weight:600 }
  #views[hidden]+div { margin-left:auto }
  #chapter { word-spacing:.13em }
  h2 { font-size:clamp(44px,4.7vw,68px); margin:6px 0 18px; overflow-wrap:anywhere }
  #question { font-style:italic; font-size:clamp(23px,2.1vw,30px); color:var(--gold); line-height:1.14; text-wrap:balance }
  #caption,#result { text-wrap:pretty }
  #result { margin:12px 0 20px; line-height:1.55 }
  #moment { padding-top:17px; border-top:1px solid var(--line); font-size:14px; color:var(--foam) }
  #caption { margin:6px 0 22px; color:var(--muted); font-size:15px }
  #enter {
    display:inline-flex; align-items:center; gap:12px; padding:12px 20px; border-radius:30px;
    background:var(--foam); color:var(--deep); font-size:15px; font-weight:650; text-decoration:none;
  }
  #enter:hover { background:#d7fff4 }
  .gallery {
    display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:17px;
    border-top:1px solid var(--line); padding-block:18px 22px;
  }
  .gallery > button { width:44px; border:1px solid #55727b; border-radius:50%; display:grid; place-items:center }
  .gallery > button:hover:enabled { color:var(--foam); border-color:currentColor }
  #strip {
    position:relative; display:flex; gap:14px; overflow-x:auto; padding:5px;
    scrollbar-width:thin; scrollbar-color:#486975 transparent;
  }
  #strip button {
    flex:0 0 auto; min-width:106px; color:var(--muted); font-size:13px; font-weight:550;
    text-align:left; padding-bottom:6px; border-bottom:2px solid transparent;
  }
  #strip img { display:block; width:100%; height:62px; object-fit:cover; border-radius:5px; margin-bottom:7px }
  #strip button[aria-pressed=true] { color:var(--foam); border-color:currentColor }
  #strip button:hover { color:white }
  .census { background:var(--white); color:var(--ink); padding-block:32px 36px }
  .census :focus-visible { outline-color:#007067 }
  .census a { color:#006b61; text-decoration-color:#78ada5 }
  select {
    border-radius:7px; border:1px solid #94aea5; background:transparent;
    font-size:15px; padding:8px 13px; max-width:100%;
  }
  select:hover { border-color:#006b61 }
  .filters { gap:10px }
  #design { margin-top:10px; color:var(--slate) }
  .panel { margin-block:22px 14px; align-items:start }
  .plot {
    display:grid; grid-template-columns:auto minmax(0,1fr); gap:0 10px;
    color:var(--slate); font-size:12px;
  }
  .axis { display:flex; flex-direction:column; justify-content:space-between; padding-block:3px; text-align:right }
  #chart { width:100%; height:196px; fill:none; cursor:crosshair; overflow:visible; stroke-linejoin:round }
  .dates,input { grid-column:2 }
  .dates { padding-inline:6px }
  input { width:100%; accent-color:#007067; height:40px }
  .columns,#keys a {
    display:grid; grid-template-columns:30px minmax(0,1fr) 5ch 5ch 16px;
    align-items:center; gap:10px; min-height:50px; font-size:15px;
  }
  .columns { min-height:37px; color:var(--slate) }
  .columns span,#keys b,#keys small { justify-self:end }
  .columns span { font-size:12px }
  output { grid-column:span 2; font-weight:650; color:var(--ink) }
  #keys a { border-top:1px solid var(--rule); text-decoration:none }
  #keys span { overflow-wrap:anywhere }
  #keys a:hover span,#keys a:focus span { text-decoration:underline }
  #keys b { font-size:21px; font-weight:550 }
  #keys small { font-size:14px; color:var(--slate) }
  #keys i { font-style:normal }
  #hint,#units { color:var(--slate) }
  #hint { border-top:1px solid var(--rule); padding-top:18px; margin-top:16px }
  footer { padding-block:26px 32px }
  footer nav { gap:10px 20px }
  @media (max-width:900px) {
    main > .wrap { display:flex; flex-direction:column }
    .gallery { order:-1; padding-bottom:0; border-top:none }
    .plate,.panel { grid-template-columns:100%; gap:22px }
    .panel { gap:4px }
    .plate { align-items:start }
    h2 { margin-bottom:10px }
    #result,#caption { margin-bottom:16px }
  }
  @media (max-width:620px) {
    header { padding-block:13px 10px }
    h1 { font-size:31px; gap:10px }
    header,header nav { gap:6px 20px }
    header nav a,figcaption a,footer a { padding-block:7px }
    .plate { padding-block:17px }
    .gallery { padding-block:9px 0; gap:6px }
    #strip { gap:11px }
    #strip button { min-width:92px }
    #strip img { height:45px; margin-bottom:4px }
    .row { gap:10px 14px }
    figcaption { padding-top:9px }
    #views button { font-size:13px; padding:6px 10px }
    #enter { padding-inline:16px }
    h2 { font-size:41px }
    h3 { font-size:31px }
    .census { padding-block:24px }
    .filters { gap:8px }
    select { font-size:14px; padding:6px 8px }
    .columns,#keys a { gap:7px; font-size:14px }
    #keys b { font-size:19px }
    footer { gap:14px }
  }
</style>
<header class="wrap">
  <h1>
    <svg viewBox="0 0 42 42" width="39" height="39" fill="none" stroke="#a4f0d9" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
      <path d="M4 18Q5 6 18 3M38 24Q37 36 24 39M3 24Q6 41 23 29T39 18Q36 1 19 13T3 24Z"/>
      <circle cx="13" cy="24" r="3" fill="#a4f0d9"/><circle cx="29" cy="18" r="3" fill="#ffda99" stroke="#ffda99"/>
    </svg>
    Weirbook <span>Neritic VI</span>
  </h1>
  <nav aria-label="Programme notes">
    <a href="README-VI.md">Journal</a>
    <a href="SYNTHESIS-VI.md" ${has("SYNTHESIS-VI.md") ? "" : "hidden"}>Findings</a>
    <a href="REPLAY-VI.md" ${has("REPLAY-VI.md") ? "" : "hidden"}>Replay guide</a>
  </nav>
</header>
<main ${studies.length ? "" : "hidden"}>
  <div class="wrap">
    <section class="plate" aria-labelledby="title">
      <figure>
        <video id="clip" controls loop muted playsinline preload="metadata" aria-describedby="caption"></video>
        <figcaption class="row spread">
          <div id="views"><button id="wide">Full tank</button><button id="lens">Close-up</button></div>
          <div class="row"><a id="photo">Still</a><a id="film">MP4</a></div>
        </figcaption>
      </figure>
      <article>
        <p id="chapter"></p>
        <h2 id="title" aria-live="polite"></h2>
        <p id="question"></p><p id="result"></p>
        <p id="moment"></p><p id="caption"></p>
        <div class="row links"><a id="enter">Enter aquarium <span aria-hidden="true">↗</span></a><a id="journal">Field notes</a></div>
      </article>
    </section>
    <nav class="gallery" aria-label="Choose a film" ${studies.length > 1 ? "" : "hidden"}>
      <button id="prev" aria-label="Previous study"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 5L8 12L15 19"/></svg></button>
      <div id="strip"></div>
      <button id="next" aria-label="Next study"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 5L16 12L9 19"/></svg></button>
    </nav>
  </div>
  <section class="census" aria-labelledby="census-heading">
    <div class="wrap">
      <div class="row spread">
        <h3 id="census-heading">Daily census</h3>
        <div class="row filters">
          <select id="seed" aria-label="Chart seed"></select>
          <select id="metric" aria-label="Measurement"></select>
        </div>
      </div>
      <p id="design"></p>
      <div class="panel">
        <div class="plot">
          <div class="axis"><span id="top"></span><span id="mid"></span><span>0</span></div>
          <svg id="chart" role="img" aria-label="Daily counts by treatment" aria-describedby="design keys"></svg>
          <div class="dates row spread"><span>Day 1</span><span id="end"></span></div>
          <input type="range" min="1" id="day" aria-label="Census day">
        </div>
        <div>
          <div class="columns"><output id="reading" for="day"></output><span>Count</span><span id="delta">Diff.</span></div>
          <div id="keys"></div>
        </div>
      </div>
      <p id="units"></p>
      <div id="hint" class="row spread"><span>Choose a day, then a treatment to open its aquarium at the end of that day.</span><a id="raw">Raw data · JSONL</a></div>
    </div>
  </section>
</main>
${studies.length ? "" : '<p class="wrap">Observations are in progress. Explore earlier films and aquariums below.</p>'}
<footer class="wrap">
  <nav aria-label="Earlier books">
    <a href="Tidebook.html">Tidebook · V</a><a href="Fieldbook.html">Fieldbook · I–IV</a><a href="Descent.html">Descent</a>
  </nav>
  <nav aria-label="Aquariums and reference">
    <a href="Estuary.html">Estuary aquarium</a><a href="Neritic.html">Neritic aquarium</a><a href="../shallows/day.png">Shallows plate</a>
  </nav>
</footer>
<script id="data" type="application/json">${JSON.stringify({ studies, metrics }).replaceAll("<", "\\u003c")}</script>
<script>(${reader.toString()})();</script>
</html>`;
writeFileSync(new URL("Weirbook.html", root), html);
console.log(
  "Weirbook ·",
  studies.map((s) => s.id).join(", ") || "no completed studies yet",
);
