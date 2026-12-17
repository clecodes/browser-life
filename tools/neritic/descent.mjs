// node tools/neritic/descent.mjs — refresh the standalone IV release viewer.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { worlds } from "../../apps/lab/src/neritic/catalogue.ts";
import { episodes } from "../../apps/lab/src/neritic/episodes.ts";

const root = new URL("../../docs/neritic/", import.meta.url);
const studies = [];

// Each row is an energized fragment at separation. The parent keeps its ID
// and may release more pieces. 'next' alone would lose all later siblings.
function compact({ seed, tick, days, count, births, records, survivors }) {
  const ids = new Map();
  const rows = [];
  const first = new Map();
  for (const r of records) {
    const p = ids.get(r.parent);
    if (
      !Number.isInteger(r.id) ||
      r.id <= 36 ||
      ids.has(r.id) ||
      !Number.isInteger(r.parent) ||
      r.parent < 1 ||
      (!p && r.parent > 36) ||
      r.f !== (p?.f ?? r.parent) ||
      !Number.isInteger(r.t) ||
      r.t <= (p?.t ?? 0) ||
      r.t > tick ||
      r.t < rows.at(-1)?.[1] ||
      !/^[A-Y]+$/.test(r.k) ||
      !/^[01]+$/.test(r.flags) ||
      r.k.length !== r.flags.length
    )
      throw Error(`Invalid release ${seed}/${r.id}`);
    ids.set(r.id, r);
    if (!first.has(r.parent)) first.set(r.parent, r.id);
    // Study 31 lacks the retained word. Only the first release of a
    // non-founder has a known total length, recorded on the parent's row.
    const total = r.n0 ?? (p?.next === r.id ? p.n : undefined);
    const kept =
      r.retained ?? (total === undefined ? null : total - r.k.length);
    if (
      (typeof kept === "string" &&
        (!/^[A-Y]+$/.test(kept) || kept.length + r.k.length !== total)) ||
      (typeof kept === "number" && (!Number.isInteger(kept) || kept < 1)) ||
      (p?.next === r.id && total !== p.n)
    )
      throw Error(`Invalid cut ${seed}/${r.id}`);
    rows.push([r.id, r.t, r.parent, r.k, r.flags, kept]);
  }
  if (
    rows.length !== births ||
    records.some((r) => r.next !== first.get(r.id)) ||
    ![seed, tick, days, count].every(Number.isInteger)
  )
    throw Error(`Incomplete release history for seed ${seed}`);
  const final = survivors?.map(([id]) => id);
  if (final && (final.length !== count || new Set(final).size !== count))
    throw Error(`Invalid final census for seed ${seed}`);
  return { seed, tick, days, count, final, rows };
}

function panel(round, suffix = "") {
  const path = new URL(`data/${round}${suffix}.jsonl`, root);
  if (!existsSync(path)) return [];
  const runs = readFileSync(path, "utf8")
    .trim()
    .split(/\r?\n/)
    .flatMap((line) => JSON.parse(line))
    .filter((r) => r.arm === "live")
    .sort((a, b) => a.seed - b.seed);
  const start = 100 * round + (suffix === "b" ? 11 : 1);
  if (
    runs.length !== 4 ||
    runs.some((r, i) => r.round !== round || r.seed !== start + i)
  )
    throw Error(`Expected four live tanks in panel ${round}${suffix}`);
  return runs;
}

for (let round = 31; round <= 40; round++) {
  const runs = panel(round);
  if (!runs.length) continue;
  if (round === 38) runs.push(...panel(round, "b"));
  const scene = episodes[round];
  const featured = runs
    .find((r) => r.seed === scene?.seed)
    ?.records.find((r) => r.parent === scene.follow && r.t === scene.tick);
  studies.push({
    round,
    name: worlds[round - 1]?.name ?? "Study " + round,
    seed: scene?.seed,
    id: featured?.id,
    runs: runs.map(compact),
  });
}
if (!studies.length) throw Error("No live IV panels");

// Only the three focal forks carry physical plate identifiers.
const trace = readFileSync(new URL("data/forks40.jsonl", root), "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line))
  .filter((r) => r.events);
if (trace.length !== 3 || new Set(trace.map((r) => r.before)).size !== 1)
  throw Error("Inconsistent pre-cut state");
const branches = trace.map(({ events, branch }) => {
  const start = events[0],
    first = events.find((r) => r.parent === start.id);
  const second = events.find((r) => r.parent === first.id);
  if (start.id !== 414 || !second) throw Error("Incomplete witness");
  return { branch, steps: [start, first, second] };
});

// Runs unchanged on file://. Every link identifies a release within one tank.
function viewer() {
  const get = (id) => document.getElementById(id);
  const studies = JSON.parse(get("data").textContent);
  const format = new Intl.NumberFormat("en-US").format;
  const option = (value, text) => new Option(text, value);
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
  const code = (letter) => letter.charCodeAt(0) - 65;
  const turn = (letter) => Math.floor(code(letter) / 5) - 2;
  const signed = (n) => (n > 0 ? "+" + n : String(n));
  const angle = (letter) => signed(32 * turn(letter)) + "°";
  const address = (round, seed, id) =>
    `#round=${round}` + (seed ? `&seed=${seed}` : "") + (id ? `&id=${id}` : "");

  // Equal spacing keeps the order legible when the simulated body doubles
  // back. The numeric row gives each individual turn before accumulation.
  function plate(letter, flag, i) {
    const green = code(letter) % 5;
    const rose = 4 - green;
    const size = (n) => 0.37 + n * 0.157;
    const leaf = green
      ? `<g transform="translate(0 -12) scale(${size(green)})">
      <path d="M0 0 Q-32 -23 14 -48 C10 -30 30 -8 0 0Z" fill="url(#leaf)" stroke="#d2ffab"/>
      <path d="M0 0 Q-2 -23 12 -44 M3 -26 Q-4 -29 -3 -35 M0 -14 Q8 -18 11 -25" fill="none" stroke="#e9ffb6" stroke-width="1.4"/>
      ${repeat(green, (j) => `<circle cx="${j * j * 0.67}" cy="${-10 - 8 * j}" r="3" fill="#0b4661" stroke="#dcffb9"/>`)}
    </g>`
      : "";
    const paddle = rose
      ? `<g transform="translate(0 12) scale(${size(rose)})">
      <path d="M-5 0 Q-7 30 -14 38 Q-6 36 -2 41 Q3 38 10 40 Q12 34 21 34 Q5 15 5 0 Z" fill="url(#rose)" stroke="#ffc7b7"/>
      ${repeat(rose, (j) => {
        const x = (j - (rose - 1) / 2) * 11;
        return `<path d="M0 2 Q${x / 3} 24 ${x + 4} ${46 - Math.abs(x) / 3}" fill="none" stroke="#ffe2cc" stroke-width="1.9"/>`;
      })}
    </g>`
      : "";
    return `<g transform="translate(${74 + i * 47} 64)">
      ${leaf}${paddle}
      <path d="M-24 0 Q-22 -27 25 -13 Q19 0 25 13 Q-22 27 -24 0Z"
        fill="url(#${flag === "1" ? "soft" : "shell"})" stroke="#c8fffa" stroke-width="1.3"/>
      <path d="M-7 -12 Q-1 -15 10 -12" fill="none" stroke="#ffffffe0" stroke-width="2.3" stroke-linecap="round"/>
      ${
        i
          ? ""
          : `<circle cx="-18" cy="-2" r="6" fill="#093049" stroke="#fff6d4" stroke-width="2"/>
        <circle cx="-19" cy="-4" r="1.8" fill="#dcffed"/>`
      }
      <text x="1" y="6" class="letter">${letter}</text>
      <text y="82">${angle(letter)}</text>
      <text y="103" fill="${flag === "1" ? "#e4c2ff" : "#c9e5ed"}">${flag}</text>
    </g>`;
  }
  function diagram({ k, flags }) {
    const w = 56 + k.length * 47;
    const label = `${k}, plate turns ${[...k].map(angle).join(", ")}, flexibility flags ${[...flags].join(", ")}`;
    return `<svg width="${w}" viewBox="0 0 ${w} 174" role="img" aria-label="${label}">
      <g class="labels"><text x="38" y="146">Turn</text><text x="38" y="167">Flag</text></g>
      ${[...k].map((letter, i) => plate(letter, flags[i], i)).join("")}
    </svg>`;
  }
  get("alphabet").innerHTML = repeat(
    5,
    (i) =>
      `<tr><th scope="row">${signed(32 * (i - 2))}°</th>${repeat(5, (j) => `<td>${String.fromCharCode(65 + i * 5 + j)}</td>`)}</tr>`,
  );

  function comparison(parent, r, child) {
    let line = `${r.id} split from founder ${r.parent} as ${r.k}.`;
    if (parent) {
      const flags = parent.flags === r.flags ? "matching" : "different";
      line =
        parent.k === r.k
          ? `${parent.id} and ${r.id} both arrived as ${r.k} with ${flags} flags.`
          : `${parent.id} arrived as ${parent.k} and ${r.id} as ${r.k}.`;
    }
    if (!child) return line;
    const match =
      r.k !== child.k
        ? ""
        : r.flags === child.flags
          ? " with the same flags"
          : " with different flags";
    return line + ` The first child, ${child.id}, carried ${child.k}${match}.`;
  }

  const traces = JSON.parse(get("trace").textContent);
  const explanations = {
    normal:
      "The five-plate piece still carries plate 3 from the original three. Plate 4 was built on 414 and travelled through both cuts.",
    second:
      "With edits frozen, reading two sites back preserves alternation. The second released piece stays at four plates.",
    terminal:
      "With edits frozen and only the last plate read, the third piece is uniform. Its third and fourth plates were built on 425.",
  };
  function showFork() {
    const trace = traces.find((b) => b.branch === get("fork").value);
    get("blocks").innerHTML = trace.steps
      .map(
        ({ id, t, k, plates }) =>
          "<div><small>Piece " +
          id +
          " · Tick " +
          format(t) +
          '</small><div class="beads">' +
          plates
            .map(
              (p, i) =>
                '<span class="' +
                (p <= 3 ? "old" : "new") +
                '">' +
                k[i] +
                "<small>" +
                p +
                "</small></span>",
            )
            .join("") +
          "</div></div>",
      )
      .join("");
    get("lesson").textContent = explanations[trace.branch];
  }
  get("fork").onchange = showFork;
  showFork();
  function render() {
    const params = new URLSearchParams(
      location.hash.slice(1) || location.search,
    );
    const chosen = studies.find((s) => s.round === Number(params.get("round")));
    const study = chosen ?? studies[0];
    const { round, runs } = study;
    const seed = params.has("seed") ? Number(params.get("seed")) : study.seed;
    const tank = runs.find((r) => r.seed === seed) ?? runs[0];
    const byId = new Map();
    const releases = tank.rows.map(([id, t, parent, k, flags, kept]) => {
      const p = byId.get(parent);
      const r = {
        id,
        t,
        parent,
        k,
        flags,
        kept,
        family: p?.family ?? parent,
        children: [],
      };
      byId.set(id, r);
      p?.children.push(r);
      return r;
    });
    const id = params.has("id")
      ? Number(params.get("id"))
      : tank.seed === study.seed
        ? study.id
        : null;
    const selected = byId.get(id) ?? releases[0];
    const link = (r) => address(round, tank.seed, r.id);
    const invalid =
      (!chosen && params.has("round")) ||
      (params.has("seed") && seed !== tank.seed) ||
      (params.has("id") && id !== selected?.id);
    get("warning").hidden = !invalid;
    get("round").value = round;
    get("seed").replaceChildren(...runs.map((r) => option(r.seed, r.seed)));
    get("seed").value = tank.seed;
    get("release").replaceChildren(
      ...releases.map((r) =>
        option(r.id, `${r.id} · ${r.k} · tick ${format(r.t)}`),
      ),
    );
    get("featured").hidden = !study.id;
    get("featured").href = address(round, study.seed, study.id);
    const second = round === 38 && tank.seed >= 3811;
    const placement = round === 38 ? `Placement ${second ? 2 : 1} · ` : "";
    get("source").href = `data/${round}${second ? "b" : ""}.jsonl`;
    get("about").href = `rounds/${round}.md`;
    get("run").textContent =
      `Live · ${placement}${tank.days} days · ${releases.length} releases · ${tank.count} remaining at the final census`;
    get("release").disabled = !selected;
    const index = releases.indexOf(selected);
    for (const [button, row] of [
      ["prev", releases[index - 1]],
      ["next", releases[index + 1]],
    ]) {
      get(button).disabled = !row;
      get(button).onclick = () => {
        location.hash = link(row);
      };
    }
    get("forks").hidden =
      round !== 40 ||
      tank.seed !== 4004 ||
      ![414, 425, 450, 452].includes(selected?.id);
    get("main").hidden = !selected;
    get("empty").hidden = !!selected;
    if (!selected) return;
    get("release").value = selected.id;
    const parent = byId.get(selected.parent);
    const child = selected.children[0];
    const replay = (row, before) => {
      // Some chains may be younger than the lead-in. Keep the lens on
      // a body which exists at the requested tick.
      const lens = before ? row.parent : row.id;
      const t = before ? Math.max(row.t - 15, byId.get(lens)?.t ?? 0) : row.t;
      return `Neritic.html?round=${round}&seed=${tank.seed}&tick=${t}&quiet=1&lens=${lens}`;
    };
    const specimen = (title, row, blank) => {
      const focus = row === selected;
      const name = row ? `${title} ${row.id}` : title;
      if (!row)
        return `<div class="vacant"><h3>${title}</h3><p>${blank}</p></div>`;
      const head = `<h3>${name}</h3><span>Tick ${format(row.t)}</span>`;
      const body = `<div class="head">${head}</div>${diagram(row)}`;
      return focus
        ? `<div class="specimen focus">${body}</div>`
        : `<a class="specimen" href="${link(row)}">${body}</a>`;
    };
    get("plates").innerHTML =
      (parent
        ? specimen("Parent", parent)
        : specimen(
            `Founder ${selected.parent}`,
            null,
            "Starting chain. No release record.",
          )) +
      specimen("Fragment", selected) +
      specimen(
        "First child",
        child,
        `No live release from ${selected.id} by tick ${format(tank.tick)}.`,
      );
    get("reading").textContent = comparison(parent, selected, child);
    get("watch").href = replay(selected, true);
    get("watch").textContent = `▶  Replay ${selected.parent} → ${selected.id}`;
    get("follow").href = replay(selected, false);
    get("follow").textContent = `Follow ${selected.id} from release`;
    get("cuts").innerHTML = [selected, ...selected.children]
      .map((row, i) => {
        const known = typeof row.kept === "string";
        const n = known ? row.kept.length : row.kept;
        const kept = known ? row.kept : n ? "?".repeat(n) : "Unknown";
        return `<li>
        <div><small>${i ? "Release " + i : "Arrival"}</small><b>Tick ${format(row.t)}</b></div>
        <div><small>${n ? n + row.k.length + " plates" : "Length unknown"}</small>
          <b>${row.parent} → ${row.id}</b></div>
        <div><small>On ${row.parent}</small><code>${kept}</code></div>
        <div><small>With ${row.id}</small><code>${row.k}</code></div>
        <div class="actions">
          ${i ? `<a href="${link(row)}">Inspect ${row.id}</a>` : ""}
          <a href="${replay(row, true)}">Replay cut</a>
        </div>
      </li>`;
      })
      .join("");
    get("outcome").textContent =
      tank.final || !tank.count
        ? `The final census ${tank.final?.includes(selected.id) ? "included" : "did not include"} fragment ${selected.id}.`
        : "This panel did not record which fragments survived to the final census.";
    get("missing").textContent =
      round === 31
        ? "This study did not log the retained pattern. Each ? stands for one retained plate. “Unknown” means the count is also missing."
        : "The letters show what stayed and what left. The retained plates’ flags were not recorded.";
    const family = releases.filter((r) => r.family === selected.family);
    const ancestors = new Set();
    for (let a = parent; a; a = byId.get(a.parent)) ancestors.add(a.id);
    function relation(r) {
      if (r === selected) return "Selected";
      if (r === parent) return "Parent";
      if (r.parent === selected.id) return "Child";
      if (r.parent === selected.parent) return "Sibling";
      if (ancestors.has(r.id)) return "Ancestor";
      for (let a = r; a; a = byId.get(a.parent))
        if (a === selected) return "Descendant";
      return "Other kin";
    }
    get("family").textContent =
      `Family ${selected.family} · ${family.length} ${family.length === 1 ? "release" : "releases"}`;
    get("kin").innerHTML = family
      .map(
        (
          r,
        ) => `<li><a href="${link(r)}" ${r === selected ? 'aria-current="true"' : ""}>
      <span>${format(r.t)}</span><b>${r.parent} → ${r.id}</b><code>${r.k}</code><span>${relation(r)}</span>
    </a></li>`,
      )
      .join("");
  }
  get("round").replaceChildren(
    ...studies.map((s) => option(s.round, `${s.round} · ${s.name}`)),
  );
  get("round").onchange = (e) => {
    location.hash = address(e.target.value);
  };
  get("seed").onchange = (e) => {
    location.hash = address(get("round").value, e.target.value);
  };
  get("release").onchange = (e) => {
    location.hash = address(
      get("round").value,
      get("seed").value,
      e.target.value,
    );
  };
  addEventListener("hashchange", () => {
    render();
    if (get("controls").getBoundingClientRect().top < 0)
      get("controls").scrollIntoView();
  });
  render();
}

const css = `
:root {color-scheme:dark; --foam:#a3f2d6; --muted:#b7cdd2; --line:#2b4b55; --peach:#ffba98}
* {box-sizing:border-box}
[hidden]{display:none!important}
body {margin:0 auto; max-width:1160px; padding:0 clamp(16px,4vw,52px) 40px;
  background:#071f2a; color:#f8fbf7; font:15px/1.55 system-ui,sans-serif; font-variant-numeric:tabular-nums}
h1,h2,h3,p,ol {margin:0; padding:0}
h1,h2,h3 {font:normal 28px/1.1 Georgia,serif; letter-spacing:-.03em}
h1 {font-size:clamp(36px,5vw,49px)}
h3 {font-size:23px}
header, nav, footer, .line, .actions, .head {display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px 18px}
header,footer {padding:20px 0; border-bottom:1px solid var(--line)}
footer {margin-top:32px; border-top:1px solid var(--line); border-bottom:none}
header span, label, small, .kinhead {color:var(--muted); font-size:13px}
header span {color:var(--foam); font-weight:600; letter-spacing:.13em; text-transform:uppercase}
p {color:var(--muted); margin:8px 0}
a {color:var(--foam); text-underline-offset:4px}
button,select {font:550 16px/1.25 system-ui; min-height:44px; border:1px solid #597d88; border-radius:11px;
  color:inherit; padding:8px 10px; background:#113443; cursor:pointer}
select {display:block; margin-top:4px; width:100%; color:#f8fbf7; text-overflow:ellipsis}
button {font-size:20px; min-width:44px}
button:disabled {opacity:.38; cursor:default}
a:hover,summary:hover,button:enabled:hover {filter:brightness(1.22)}
:focus-visible {outline:2px solid var(--peach); outline-offset:3px}
#controls {display:grid; grid-template-columns:1.2fr .63fr 1.6fr auto; gap:12px; align-items:end; padding-top:18px}
label {min-width:0}
#run,.line a {font-size:14px}
#warning {color:var(--peach)}
h2 {margin-top:20px}
#reading {font-size:16px; color:#e7f6f7; margin-bottom:16px}
#plates {display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); align-items:stretch;
  background:radial-gradient(ellipse at 50% -22%,#2c9d9966,transparent 75%),linear-gradient(#0d3b4a,#082b3c 67%,#0c2a38);
  border:1px solid #356273; border-radius:16px}
.specimen,.vacant {min-width:0; padding:16px 12px}
.focus {background:#8ef0e00a; box-shadow:inset 1px 0 #9edbe349,inset -1px 0 #9edbe349}
.vacant {display:grid; place-content:center; text-align:center; color:var(--muted)}
.head {justify-content:center; gap:4px 12px; min-height:44px}
.head span {font-size:13px; color:#c8e3eb}
a.specimen {text-decoration:none}
a.specimen:hover {background:#75ffdf0a}
a.specimen h3 {text-decoration:underline; text-decoration-thickness:1px}
.focus h3 {color:#ffe1bf}
.specimen svg {display:block; margin:4px auto; max-width:100%; height:auto; overflow:visible;
  font:500 14px system-ui; fill:#ebfffb; text-anchor:middle}
.letter {font:700 17px ui-monospace,monospace; fill:#fbfff6; stroke:#072943; stroke-width:3; paint-order:stroke}
.labels {font-size:13px; fill:#bfd5dd; text-anchor:end}
#transport {justify-content:flex-start; margin:16px 0 8px}
#watch {padding:10px 18px; background:var(--foam); color:#083243; border-radius:40px; text-decoration:none; font-weight:650}
#key {font-size:14px}
#key b:first-child {color:#b8ffad}
#key b:last-child {color:#ffb7ad}
details {margin-top:6px}
summary {color:var(--foam); cursor:pointer; padding:9px 0}
table {border-collapse:collapse; min-width:min(320px,100%); color:#e6fffa}
td,th {text-align:center; border-bottom:1px solid var(--line); padding:4px 8px}
caption {text-align:left; font-size:14px; color:var(--muted); padding-bottom:5px}
#notes {max-width:68ch}
#forks {margin:20px 0; border-block:1px solid var(--line); padding:0 0 14px}
#forks h2 {margin:16px 0 8px}
#blocks {display:flex; flex-wrap:wrap; gap:12px 26px; justify-content:space-around; margin:16px 0; text-align:center}
.beads {display:flex; justify-content:center; gap:4px; padding-top:6px}
.beads span {font:600 18px/1.5 ui-monospace,monospace; border-radius:40% 15%; background:#17445c; padding:6px; width:39px}
.beads small {display:block}
.beads .old {background:#23574b; color:#c0ffdf}
.beads .old small {color:#c0ffdf}
#forks #lesson {color:#ffdec8}
#cuts {margin-top:16px}
ol {list-style:none}
#cuts li {display:grid; align-items:center; grid-template-columns:1.1fr 1.1fr 1fr 1fr 2fr; gap:12px;
  border-top:1px solid var(--line); padding:12px 0}
small {display:block}
#cuts .actions {justify-content:flex-end}
code {font:600 16px/1.45 ui-monospace,monospace; color:#ffe1bf; letter-spacing:.06em}
#cuts li:first-child {border-color:#739aa3}
#cuts li:last-child {border-bottom:1px solid var(--line)}
#missing,.fine {font-size:14px; max-width:76ch}
#family {font:normal 24px/1.25 Georgia,serif; margin-top:18px}
#kin a,.kinhead {display:grid; grid-template-columns:1fr 1.3fr 1fr 1.25fr; gap:8px; padding:10px;
  text-decoration:none; align-items:center; border-bottom:1px solid var(--line)}
#kin a:hover,#kin [aria-current] {background:#164153}
#kin b {text-decoration:underline; font-weight:550}
#kin span {color:#c7e1e7}
@media(max-width:900px) {
  #plates {grid-template-columns:1fr}
  .specimen,.vacant {display:flex; padding:6px 16px; align-items:center; justify-content:center; gap:12px}
  .specimen svg {margin:0; max-width:calc(100% - 128px); max-height:146px}
  .head {min-width:116px; flex-direction:column; align-items:start}
  .focus {box-shadow:inset 0 1px #9edbe349,inset 0 -1px #9edbe349}
  #cuts li {grid-template-columns:repeat(4,1fr) 1.2fr}
}
@media(max-width:680px) {
  #controls {grid-template-columns:1fr auto; gap:10px}
  .line {margin:10px 0; gap:4px 12px}
  #run {margin:0}
  #cuts li {grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; font-size:14px}
  #cuts small {font-size:12px}
  #cuts .actions {grid-column:1/-1; justify-content:start}
  #cuts a {min-height:40px; display:inline-flex; align-items:center}
  #kin a,.kinhead {padding:10px 2px; font-size:13px; gap:4px; grid-template-columns:.8fr 1.2fr 1fr 1.3fr}
  code {font-size:14px}
  #transport {gap:8px 16px}
  #transport a {display:inline-flex; align-items:center; min-height:44px}
}
@media(max-width:470px) {
  header {padding:14px 0}
  nav {font-size:14px; gap:12px}
  h3 {font-size:21px}
  .head {min-width:0; flex-direction:row; gap:10px}
  .specimen,.vacant {display:block; padding:4px 8px 12px}
  .vacant {padding-top:12px}
  .specimen svg {margin:auto; max-height:164px; max-width:100%}
  #cuts li {grid-template-columns:1fr 1fr; gap:10px 16px}
  #cuts li div:not(.actions) {display:flex; align-items:baseline; justify-content:space-between; gap:4px; flex-wrap:wrap}
  #cuts li div:nth-child(-n+2) {display:block}
}
`;

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <link rel="icon" href="data:,">
  <title>Neritic IV · Descent</title>
  <style>${css}</style>
</head>
<body>
<svg width="0" height="0" aria-hidden="true" style="position:absolute">
  <defs>
    <linearGradient id="shell" x2="0" y2="1">
      <stop stop-color="#9dffff"/><stop offset=".33" stop-color="#1d97ad"/>
      <stop offset=".68" stop-color="#0a4374"/><stop offset="1" stop-color="#75dadc"/>
    </linearGradient>
    <linearGradient id="soft" x2="0" y2="1">
      <stop stop-color="#f4c9ff"/><stop offset=".33" stop-color="#ae78e1"/>
      <stop offset=".68" stop-color="#593493"/><stop offset="1" stop-color="#d6affb"/>
    </linearGradient>
    <linearGradient id="leaf" x2="0" y2="1">
      <stop stop-color="#f7ff92"/><stop offset=".5" stop-color="#4ae8a0"/><stop offset="1" stop-color="#016665"/>
    </linearGradient>
    <linearGradient id="rose" x2="0" y2="1">
      <stop stop-color="#a82b69"/><stop offset=".5" stop-color="#fb787e"/><stop offset="1" stop-color="#ffc484"/>
    </linearGradient>
  </defs>
</svg>
<header>
  <div><span>Neritic IV</span><h1>Descent</h1></div>
  <nav><a href="Fieldbook.html">Field book</a><a href="Neritic.html">Aquarium</a></nav>
</header>
<noscript>Enable JavaScript to explore the release records stored in this file.</noscript>
<div id="controls">
  <label>Study<select id="round"></select></label>
  <label>Seed<select id="seed"></select></label>
  <label>Fragment at release<select id="release"></select></label>
  <div>
    <button id="prev" aria-label="Previous release in this tank">←</button>
    <button id="next" aria-label="Next release in this tank">→</button>
  </div>
</div>
<div class="line"><p id="run"></p><a id="featured">Featured cut</a></div>
<p id="warning" role="alert" hidden>The requested record is unavailable. Check the study, seed and fragment shown above.</p>
<p id="empty" hidden>This tank had no live releases during the observation period.</p>
<main id="main">
  <section>
    <h2>At release</h2>
    <p id="reading" role="status"></p>
    <div id="plates"></div>
    <p id="key">Read from the round port on the left. Each plate splits four units between <b>green tissue</b> and <b>pink paddles</b>.</p>
    <details id="notes">
      <summary>Read the letters, turns and flags</summary>
      <p>The chains are drawn straight to show plate order. Each green dot counts one light-gathering unit. Each pale ray on a pink paddle counts one unit of propulsion.</p>
      <table>
        <caption>Find a plate by its turn and green units</caption>
        <thead><tr><th scope="col">Turn</th><th scope="col">0</th><th scope="col">1</th><th scope="col">2</th><th scope="col">3</th><th scope="col">4</th></tr></thead>
        <tbody id="alphabet"></tbody>
      </table>
      <p>A letter encodes the turn added at that plate and the green allocation. M and N both add 0°, with two and three green units respectively. Actual angles also depend on body pitch, earlier turns and a ±96° limit.</p>
      <p>Flag 1 marks flexible material in violet. Flag 0 marks material that can stiffen. This flag is separate from the letter.</p>
    </details>
    <div class="actions" id="transport"><a id="watch"></a><a id="follow"></a></div>
    <p class="fine">Replays open the aquarium on the parent up to 15 ticks before separation. Follow opens on the new fragment at separation.</p>
  </section>
  <section>
    <div id="forks" hidden>
      <div class="line"><h2>Which plates came from 414?</h2>
        <label>Replay branch<select id="fork"><option value="normal">Observed growth</option><option value="second">Frozen · Second from end</option><option value="terminal">Frozen · Last plate</option></select></label></div>
      <p>Each number follows one plate across two cuts. Green marks the original three. Blue marks later growth. Compare the same starting chain under two changes to copying. Numbers are local to a branch.</p>
      <div id="blocks"></div><p id="lesson" aria-live="polite"></p>
      <div class="actions"><a href="Fieldbook.html#40/lens40">Watch the first cut</a><a href="Fieldbook.html#40/curl40">Watch the second cut</a><a href="data/forks40.jsonl">Fork records</a></div>
    </div>
    <h2>At each cut</h2>
    <p>First, the arrival of the selected fragment. Then every live piece it released, in order.</p>
    <ol id="cuts"></ol>
    <p id="outcome"></p>
    <p id="missing"></p>
  </section>
  <details open>
    <summary id="family"></summary>
    <p>All live releases from this founding line. Select a row to follow a different branch.</p>
    <div class="kinhead"><span>Tick</span><span>Cut</span><span>Pattern</span><span>Relation</span></div>
    <ol id="kin"></ol>
  </details>
  <p class="fine">A release counts a fragment carrying energy at separation. IDs track pieces of a chain, including a parent that can release again. Matching patterns alone do not show that a piece rebuilt itself.</p>
</main>
<footer><a id="about">Study notes</a><a id="source">Panel data</a><a href="README-IV.md">IV journal</a></footer>
<script id="trace" type="application/json">${JSON.stringify(branches).replaceAll("<", "\\u003c")}</script>\n<script id="data" type="application/json">${JSON.stringify(studies).replaceAll("<", "\\u003c")}</script>
<script>(${viewer})();</script>
</body>
</html>
`;

writeFileSync(new URL("Descent.html", root), html);
