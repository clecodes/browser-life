import { key } from "../wake/water.ts";
import { id } from "../imprint/study.ts";
import { END, SWITCH, PERIOD } from "../imprint/memory.ts";
import { target, type Pick } from "../imprint/lens.ts";
import { signed, portNames, type Score } from "../imprint/replay.ts";
import { el } from "../imprint/rail.ts";
import type { TrustStudy } from "./trust.ts";
import { response } from "./assay.ts";
import { evidence } from "./traces.ts";
import type { Dive } from "./replay.ts";
export { chart } from "./chart.ts";

const water = (v: boolean) => (v ? "Rough" : "Calm");
const cue = (v: boolean) => (v ? "Amber" : "Blue");
const answer = (v: number) => (v ? "join" : "refuse");
const chip = (title: string, value: string, css = "") =>
  `<div class="${css}"><span>${title}</span><b>${value}</b></div>`;

export function seaStrip(d: Dive, t: number) {
  const strip = el("turns");
  const blue = !!(key(d.cfg.seed, 0, 920000) & 1);
  const ticks = [SWITCH + 1, ...d.turns, END + 1];
  strip.innerHTML =
    ticks
      .slice(0, -1)
      .map((start, i) => {
        const colour = blue !== !!(i % 2) ? "Blue" : "Amber";
        return `<span title="${colour} usually means rough from tick ${start}" style="left:${(start / END) * 100}%;width:${((ticks[i + 1] - start) / END) * 100}%;background:${colour === "Blue" ? "#57ceff" : "#ffb543"}"></span>`;
      })
      .join("") + `<b style="left:${(100 * t) / END}%"></b>`;
  return t <= SWITCH
    ? "No cues"
    : cue(blue === !!(d.turns.filter((v) => v <= t).length % 2)) +
        " usually means rough";
}

function rule(code: number, from = code) {
  const diff = from ^ code;
  el("rule").innerHTML =
    chip("Trust cap", (code & 3) + " of 3", diff & 3 ? "changed" : "") +
    chip("Fading", code & 4 ? "On" : "Off", diff & 4 ? "changed" : "") +
    chip("Conflict", code & 8 ? "×3" : "×1", diff & 8 ? "changed" : "");
  if (!diff) return "Rule unchanged.";
  if (diff & 3)
    return `Mutation ${(code & 3) > (from & 3) ? "raised" : "lowered"} the cap from ${from & 3} to ${code & 3}.`;
  if (diff & 4)
    return code & 4
      ? "Mutation enabled fading every second update."
      : "Mutation stopped the regular loss of memory.";
  return `A contradiction now counts ×${code & 8 ? 3 : 1}. The parent used ×${from & 8 ? 3 : 1}.`;
}
function badge(n: number) {
  return `<b class="${n > 0 ? "positive" : n < 0 ? "negative" : "neutral"}">${signed(n)}</b>`;
}

export function inspect(
  d: Dive,
  run: TrustStudy,
  pin: Pick | undefined,
  go: (t: number) => void,
) {
  const { tide: m, now: t } = run,
    story = pin ? undefined : d.path,
    b = story?.b;
  const pick = target(d.tape, t, pin),
    history = el("history");
  const label = (name: string, text: string) => (el(name).textContent = text);
  for (const name of ["rule", "history", "inspect", "origin", "change"])
    el(name).replaceChildren();
  el("return").hidden = !pin;
  el("stamp").hidden = !!pin;
  label("stamp", pick ? "Link " + pick.edge : "Tick " + t);
  const caption = el("caption");
  const jump = (to: number, title: string) => {
    const btn = document.createElement("button");
    btn.textContent = title;
    btn.onclick = () => go(to);
    btn.setAttribute("aria-current", String(t === to));
    history.append(btn);
    return btn;
  };
  const jumps = () => {
    if (!story || !b) return;
    jump(b.launch - 1, "Parent");
    jump(b.launch, "Signal");
    jump(b.tick, "Birth");
    if (story.bid) jump(story.bid.tick, "Vote");
    jump(story.child.event.tick, "Discharge");
  };
  if (b && t >= b.launch && t < b.tick) {
    label("focus", t >= b.arrival ? "Landed signal" : "In flight");
    rule(b.parentGene);
    label(
      "change",
      `Parent link ${b.parent} sent ${signed(b.weight)} at tick ${b.launch}.`,
    );
    label(
      "origin",
      t >= b.arrival
        ? `Face ${b.face} holds the signal until it runs out of charge.`
        : `Step ${t - b.launch} of ${b.arrival - b.launch} toward face ${b.face}.`,
    );
    caption.textContent =
      "The dotted trail follows the signal that will supply this child’s rule and memory. The parent ring has already discharged.";
    jumps();
    return;
  }
  if (!pick || run.tank.w.bonds.get(pick.edge)?.born !== pick.born) {
    const done = story && t >= story.child.event.tick;
    label(
      "focus",
      pin ? "Link absent" : done ? "Child discharged" : "Whole aquarium",
    );
    label(
      "inspect",
      `${run.tank.w.bonds.size} live links · ${run.tank.w.sea.packets.length} signals in flight`,
    );
    label(
      "origin",
      pin
        ? "This contact is absent here. A new bond at the same address has a separate history."
        : done
          ? `The child released its charge at tick ${story.child.event.tick}. Its six links are gone.`
          : "Select a live link to see its trust rule and observations.",
    );
    caption.textContent =
      t <= SWITCH
        ? "Eight rings start in moving water. Colour cues begin at tick 481."
        : "The strip above the timeline shows which colour usually predicts rough water. The gold floor grid marks the actual rough band.";
    jumps();
    return;
  }
  const { edge: e, born } = pick;
  const birth = d.transfers.get(id(e, born));
  const child = b?.edge === e && b.tick === born;
  label(
    "focus",
    pin ? "Link " + e : child ? "Child’s decision" : "Parent’s experience",
  );
  const code = m.gene[e];
  const change = rule(code, birth?.parentGene);
  label(
    "change",
    child && d.cfg.overrideRule
      ? "Mutation undone. The child keeps the parent’s rule."
      : birth
        ? change
        : t <= SWITCH
          ? "Waiting for the first colour cue."
          : "No incoming signal for this contact.",
  );
  const bid =
    m.choices.find(
      (x) =>
        x.edge === e &&
        x.born === born &&
        !x.upkeep &&
        x.port === story?.bid?.port &&
        story.bid.tick === t,
    ) ?? m.choices.find((x) => x.edge === e && x.born === born && !x.upkeep);
  const reading = bid ?? m.recent.find((p) => p.edge === e && p.born === born);
  const weight = reading?.weight ?? m.weight[e];
  const lessons = m.lessons.filter(
    (p) => p.edge === e && p.born === born && p.learned,
  );
  const box = el("inspect");
  if (bid) {
    const result = bid.choice
      ? bid.pivotal
        ? "Join"
        : "Offer to join"
      : "Refuse";
    box.innerHTML =
      '<div class="offer"><strong>' +
      result +
      " · port " +
      bid.port +
      "</strong><span>Blank start would " +
      answer(bid.localChoice) +
      "</span></div>";
  }
  if (reading) {
    box.innerHTML +=
      '<div class="reading">' +
      chip("Cue", cue(reading.colour)) +
      chip(
        weight ? "Forecast" : "Guess",
        water(reading.predicted),
        reading.predicted === reading.rough ? "correct" : "miss",
      ) +
      chip("Water", water(reading.rough)) +
      "</div>";
  }
  const table = document.createElement("div");
  table.className = "trace";
  table.innerHTML =
    "<div><span>Tick</span><strong>Actual</strong><strong>Blank start</strong></div>";
  const alternate =
    birth && birth.gene !== birth.parentGene
      ? response(birth.parentGene, lessons.map(evidence), birth.weight)
      : undefined;
  if (alternate)
    table.firstElementChild!.insertAdjacentHTML(
      "beforeend",
      "<strong>Parent rule</strong>",
    );
  function column(at: number, real: number, local: number, n: number) {
    const node = document.createElement("button");
    node.innerHTML =
      `<span>${at}</span>` +
      badge(real) +
      badge(local) +
      (alternate ? badge(alternate[n]) : "");
    node.title = `Tick ${at} · weight ${signed(real)} · blank start ${signed(local)}`;
    node.onclick = () => go(at);
    node.setAttribute("aria-current", String(at === t));
    table.append(node);
  }
  column(born, birth?.received ?? 0, 0, 0);
  for (const p of lessons.slice(-4))
    column(p.tick, p.after, p.localAfter, p.age / PERIOD);
  if (bid && lessons.at(-1)?.tick === t)
    box.insertAdjacentHTML(
      "beforeend",
      '<p class="timing">Vote used ' +
        signed(bid.weight) +
        " before feedback. The table shows weights after feedback.</p>",
    );
  box.append(table);
  if (lessons.length > 4)
    box.insertAdjacentHTML(
      "beforeend",
      "<small>Birth and latest four updates</small>",
    );
  const prefix = birth
    ? `Parent ${birth.parent} sent ${signed(birth.weight)}. This link took ${signed(birth.received)}.`
    : "This link began with no memory.";
  label(
    "origin",
    prefix +
      (alternate
        ? " Compare the same observations with no inheritance or with the parent’s rule."
        : " Blank start replays the same observations without inherited memory."),
  );
  jumps();
  const actions = pin
    ? ""
    : d.tape
        .atPort(t)
        .map(
          (action) => portNames[action.kind] + " at port " + action.edge + ". ",
        )
        .join("");
  if (bid) {
    const result = bid.pivotal
      ? "The other side agreed. "
      : "The other side declined. ";
    caption.textContent =
      actions +
      `With weight ${signed(bid.weight)}, link ${e} voted to ${answer(bid.choice)} at port ${bid.port}. ${result}From a blank start its weight would be ${signed(bid.localBefore)} and its vote would be to ${answer(bid.localChoice)}.`;
  } else if (actions) caption.textContent = actions;
  else if (reading && "learned" in reading && reading.learned) {
    const sign = reading.rough === reading.colour ? 1 : -1;
    caption.textContent = `Observation ${lessons.length} ${weight * sign < 0 ? "contradicts" : weight ? "supports" : "establishes"} the association. ${signed(weight)} → ${signed(reading.after)} after feedback.`;
  } else
    caption.textContent =
      `Link ${e} has ${m.age[e]} personal harvests. ${PERIOD - m.phase[e]} more until feedback. ` +
      (m.weight[e]
        ? "It reads " + cue(m.weight[e] > 0) + " as rough."
        : "With no preference it guesses.");
}

export function scores(pair: Dive[], side: number, t: number) {
  const out = el("scores");
  out.classList.toggle("single", pair.length === 1);
  const row = (label: string, metric: (s: Score) => string | number) =>
    "<div><span>" +
    label +
    "</span>" +
    pair
      .map(
        (d, i) =>
          `<b class="${side === i ? "current" : ""}">${metric(d.tape.scores[t]).toLocaleString("en-US")}</b>`,
      )
      .join("") +
    "</div>";
  out.innerHTML =
    `<div><span>Tick ${t}</span><em>Observed</em>${pair.length > 1 ? "<em>Undo</em>" : ""}</div>` +
    row("First forecasts correct", (s) =>
      s.first ? ((s.hits / s.first) * 100).toFixed(1) + "%" : "—",
    ) +
    row("Personal updates", (s) => s.updates) +
    row("Charge lost to errors", (s) => s.lost) +
    row("Paid connections", (s) => s.paid) +
    row("Late ring copies", (s) => s.rims);
}
