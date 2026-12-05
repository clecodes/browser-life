// The home page's three generated blocks, drawn from the same sources as the story (ladder.ts and the ledger), so the
// front door says what the story says and cannot fall behind it again (the 29 Nov audit found the home page six weeks
// stale). Pure string functions, used by experiments/render.ts; experiments-ledger.test.ts keeps index.html filled.
import { ENTRIES, type Entry } from "../experiments/ledger.ts";
import { HERE, LADDER_WORLD, REACHES, RUNGS } from "./ladder.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The journal's chip class for each label, as on the story (site.css `.state.*`). */
const CHIP: Record<Entry["label"], string> = {
  Confirmed: "observed", Negative: "negative", Measured: "measured", Exploratory: "measured",
  Open: "pending", Unclear: "pending", "Not yet measured": "pending",
};

/** The ladder as one strip: six rungs left to right (bottom to top on a phone), the one we are on lit. */
export function renderHomeLadder(pad = "        "): string {
  const rungs = RUNGS.map((r) => {
    const state = r.n < HERE ? "held" : r.n === HERE ? "here" : "ahead";
    const said = r.n < HERE ? `Seen` : r.n === HERE ? "We are here" : "Not yet";
    return [
      `${pad}  <li class="climb-rung ${state}">`,
      `${pad}    <a href="/story/#rung-${r.n}">`,
      `${pad}      <span class="climb-n">${r.n}</span>`,
      `${pad}      <span class="climb-name">${esc(r.name)}</span>`,
      `${pad}      <span class="climb-state">${said}</span>`,
      `${pad}    </a>`,
      `${pad}  </li>`,
    ].join("\n");
  });
  return [
    `${pad}<ol class="climb" aria-label="The ladder: six rungs from bodies to open-ended evolution">`,
    ...rungs,
    `${pad}</ol>`,
    `${pad}<p class="climb-note">The rungs in ${esc(LADDER_WORLD.name)}, as of ${esc(LADDER_WORLD.asOf)}. “Seen” means watched on ${esc(LADDER_WORLD.seeds)}, not confirmed on seeds nobody has looked at.</p>`,
  ].join("\n");
}

/** Every world we tried as a row of six pips, filled to the rung it reached: the plot of the story at a glance. */
export function renderHomeWorlds(pad = "        "): string {
  const top = RUNGS.length;
  const rows = REACHES.map((w) => {
    const pips = RUNGS.map((r) => `<i${r.n < w.rung ? ` class="on"` : r.n === w.rung ? ` class="at"` : ""}></i>`).join("");
    const name = w.href ? `<a href="${w.href}">${esc(w.world)}</a>` : esc(w.world);
    const words = w.now ? `on rung ${w.rung} of ${top}, now` : `stopped on rung ${w.rung} of ${top}`;
    return [
      `${pad}  <li${w.now ? ` class="now"` : ""}>`,
      `${pad}    <span class="reach-when">${esc(w.when)}</span>`,
      `${pad}    <span class="reach-name">${name}</span>`,
      `${pad}    <span class="reach-bar" aria-hidden="true">${pips}</span>`,
      `${pad}    <span class="reach-words">${words}</span>`,
      `${pad}  </li>`,
    ].join("\n");
  });
  return [`${pad}<ol class="reach-chart">`, ...rows, `${pad}</ol>`].join("\n");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A journal date ("27 Nov", all 2026) as a sortable number. */
export function dayOf(date: string): number {
  const [d, m] = date.split(" ");
  const month = MONTHS.indexOf(m);
  if (month < 0 || !Number.isFinite(Number(d))) throw new Error(`unreadable journal date ${date}`);
  return month * 31 + Number(d);
}

/** The newest results, newest first; on a tie the one listed later in the ledger counts as newer. */
export function latest(n = 3): Entry[] {
  return ENTRIES.map((e, i) => ({ e, i })).sort((a, b) => dayOf(b.e.date) - dayOf(a.e.date) || b.i - a.i).slice(0, n).map((x) => x.e);
}

export function renderHomeLatest(pad = "        "): string {
  const items = latest().map((e) => {
    const page = e.pages?.[0];
    const more = page ? `<a href="${page.href}">${esc(page.text)} →</a>` : `<a href="/research/">In the journal →</a>`;
    return [
      `${pad}  <li>`,
      `${pad}    <span class="state ${CHIP[e.label]}">${esc(e.label)} · ${esc(e.date)}</span>`,
      `${pad}    <h3>${esc(e.card)}</h3>`,
      `${pad}    <p>${esc(e.answer)}</p>`,
      `${pad}    <p class="latest-more">${more}</p>`,
      `${pad}  </li>`,
    ].join("\n");
  });
  return [`${pad}<ol class="latest" role="list">`, ...items, `${pad}</ol>`].join("\n");
}
