import fork from "../../../../docs/imprint-2026-12-13/fork.json";
import { id, type Study } from "./study.ts";
import { END, FORK, SWITCH, type Decision, type Probe } from "./memory.ts";
import { portNames, signed, type Tape, type Score } from "./replay.ts";
import { target, type Pick } from "./lens.ts";
export const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const word = (high: boolean) => (high ? "Rough" : "Calm");
const colour = (v: boolean) => (v ? "Amber" : "Blue");
const num = (v: number) => v.toLocaleString("en-US");
const scale = (value: number) =>
  '<div id="scale">' +
  [-3, -2, -1, 0, 1, 2, 3]
    .map(
      (n) =>
        '<b class="' +
        (value === n ? "on " : "") +
        (n > 0 ? "warm" : n === 0 ? "zero" : "") +
        '">' +
        signed(n) +
        "</b>",
    )
    .join("") +
  "</div>";
function reading(p: Probe | Decision) {
  const cell = (label: string, value: string, state = "") =>
    '<div class="' +
    state +
    '"><span>' +
    label +
    "</span><b>" +
    value +
    "</b></div>";
  return (
    '<div class="reading">' +
    cell(
      "Cue",
      '<i style="background:' +
        (p.colour ? "#efa833" : "#33adee") +
        '"></i>' +
        colour(p.colour),
    ) +
    cell(
      "Forecast",
      word(p.predicted),
      p.predicted === p.rough ? "correct" : "miss",
    ) +
    cell("Water", word(p.rough)) +
    "</div>"
  );
}
export function inspect(
  tape: Tape,
  run: Study,
  pin: Pick | undefined,
  jump: (tick: number) => void,
) {
  const t = run.now,
    m = run.tide,
    story = pin ? undefined : tape.story,
    b = story?.b;
  const pick = target(tape, t, pin);
  const during = !!b && t >= b.launch && t < b.tick;
  const onChild = b && t >= b.tick;
  const history = el("history");
  history.replaceChildren();
  el("return").hidden = !pin;
  el("stamp").hidden = !!pin;
  el("stamp").textContent = pick
    ? "Link " + pick.edge
    : during
      ? "Signal " + b!.source
      : "Tick " + t;
  const inspect = el("inspect"),
    origin = el("origin"),
    caption = el("caption");
  const title = el("focus");
  const actions = pin ? [] : tape.atPort(t);
  const actionLabel = actions
    .map((a) => portNames[a.kind] + " at " + a.edge)
    .join(". ");
  function button(tick: number, text: string) {
    const node = document.createElement("button");
    node.setAttribute("aria-current", String(t === tick));
    node.textContent = text;
    node.onclick = () => jump(tick);
    history.append(node);
  }
  if (during && b) {
    const landed = t >= b.arrival;
    title.textContent = landed ? "Landed signal" : "In flight";
    inspect.innerHTML =
      scale(b.weight) +
      "<b>" +
      (landed
        ? "Face " + b.face + " holds the signal"
        : "Step " + (t - b.launch) + " of 4") +
      "</b>";
    origin.textContent =
      "The parent has discharged. Its signal carries " +
      signed(b.weight) +
      " and rule " +
      b.parentCode +
      " from link " +
      b.parent +
      ".";
    caption.textContent = landed
      ? "The signal is waiting on the landing face. It can help assemble new links until its charge runs out."
      : "The dotted line follows the packet that wins the child's contact. Turn on trails to see the former parent ring.";
    button(b.launch - 1, "See parent");
    button(b.arrival, "Landing");
    button(b.tick, "Assembly");
    return;
  }
  if (!pick || run.tank.w.bonds.get(pick.edge)?.born !== pick.born) {
    const complete = !!story && t >= story.child.event.tick;
    title.textContent = pin
      ? "Link gone"
      : complete
        ? "Child discharged"
        : "Tank activity";
    inspect.innerHTML =
      "<b>" +
      run.tank.w.bonds.size +
      " live links · " +
      run.tank.w.sea.packets.length +
      " packets in flight</b>";
    origin.textContent = pin
      ? "The selected contact is absent at this tick. A later link at this address has its own history."
      : complete
        ? "This six-link child discharged at tick " +
          story!.child.event.tick +
          " after " +
          story!.child.stage +
          " ring transfers. The archive follows the signal through fresh grains."
        : t <= SWITCH
          ? "The first 480 ticks build structures. Colour learning starts at tick 481."
          : "Select any live link to inspect its evidence. A contact can exist without belonging to a traced family.";
    if (actions.length) origin.textContent = actionLabel + ".";
    if (pin && pin.born <= END) button(pin.born, "Tick " + pin.born);
    if (story) button(story.initial.tick, "First forecast");
    caption.textContent =
      "Select a link to see the memory it holds. Drag to rotate the tank and scroll to zoom. The timeline covers all 2,400 ticks.";
    return;
  }
  const k = id(pick.edge, pick.born),
    birth = tape.births.get(k);
  const samples = (tape.samples.get(k) ?? []).filter((p) => p.tick <= t);
  const obs = samples.filter((p) => p.learned);
  const bid = story?.bid?.tick === t ? story.bid : undefined;
  const p = m.recent.find((p) => p.edge === pick.edge && p.born === pick.born);
  const read = bid ?? p;
  const weight = m.weight[pick.edge];
  title.textContent = pin
    ? "Link " + pick.edge
    : bid
      ? "Bridge decision"
      : onChild
        ? p?.age === 1
          ? "First forecast"
          : "Child link"
        : "Parent link";
  const source = birth
    ? "Link " +
      birth.parent +
      " sent " +
      signed(birth.weight) +
      ". Received " +
      signed(birth.received) +
      " at tick " +
      birth.tick +
      "."
    : "This link began without a signal.";
  const state = p?.learned
    ? "Feedback  " + signed(p.weight) + " → " + signed(p.after)
    : "Memory  " + signed(weight);
  inspect.innerHTML =
    "<strong>" +
    state +
    "</strong>" +
    scale(weight) +
    (read ? reading(read) : "");
  if (birth) button(birth.tick, "Birth " + signed(birth.received));
  if (story && onChild) button(story.obs[0].tick, "Parent learns");
  if (story?.bid && onChild) button(story.bid.tick, "Decision");
  for (const p of obs.slice(-4))
    button(p.tick, p.tick + " · " + signed(p.after));
  const action = actions[0];
  if (action) {
    title.textContent = "Bridge " + action.edge;
    origin.textContent =
      actionLabel +
      ". " +
      (action.kind === "brace"
        ? "A nearby link spent 16 charge for up to 48 ticks of protection."
        : action.kind === "hit"
          ? "The brace prevented rough water from severing the link."
          : action.kind === "join"
            ? "The two donors each paid 16 charge."
            : action.kind === "shear"
              ? "The connection no longer carries charge."
              : "Follow the contact on the timeline.");
    caption.textContent =
      "The forecast above belongs to the selected child link. The highlighted port shows what happened to its connection.";
  } else if (bid) {
    origin.textContent = tape.cfg.reset
      ? "This link lost its inherited memory at birth. Its partner agreed, but this link refused. Switch to Inherit to see the original decision."
      : "Partner willing. This link " +
        (bid.choice ? "agreed" : "refused") +
        ". With its memory set to zero it would have " +
        (bid.alternative ? "agreed." : "refused.");
    caption.textContent =
      "At port " +
      bid.port +
      ", the donor is " +
      bid.age +
      " harvests old. " +
      (bid.choice
        ? "Both sides paid 16 charge and joined."
        : "One refusal kept the port open.") +
      " Its first personal feedback is due at 48.";
  } else if (p) {
    origin.textContent =
      (p.age === 1 && birth ? source + " " : "Harvest " + p.age + ". ") +
      "With zero memory the same link would predict " +
      word(p.zero).toLowerCase() +
      ". " +
      (p.predicted === p.rough
        ? "Correct forecast."
        : run.cfg.free
          ? "Miss, no cost."
          : "Miss, 2 charge lost.");
    caption.textContent = p.learned
      ? colour(p.colour) +
        " in " +
        word(p.rough).toLowerCase() +
        " water gives evidence for " +
        (p.rough === p.colour ? "amber" : "blue") +
        ". The link made its forecast before receiving feedback."
      : p.age === 1 && birth
        ? "A new link makes its first forecast on fresh evidence from the water. " +
          (birth.received
            ? "It can use the parent's memory before its own first update."
            : "It begins with a coin toss.")
        : (tape.cfg.fork && t > FORK
            ? tape.cfg.convention === "reverse"
              ? "The colours switched at tick 1,201. "
              : "The colours are random from tick 1,201. "
            : "") +
          source +
          " Select a link to inspect it, or replay the handoff.";
  } else {
    origin.textContent = source + " No harvest at this tick.";
    caption.textContent =
      "A new link starts its own observation clock. Only supported links collect charge.";
  }
}
export function scores(tapes: Tape[], side: number, tick: number) {
  const label = (n: number) => el(n ? "otherSide" : "mainSide").textContent;
  function row(name: string, f: (s: Score) => string) {
    return (
      "<div><span>" +
      name +
      "</span>" +
      tapes
        .map(
          (t, i) =>
            '<b class="' +
            (side === i ? "current" : "") +
            '">' +
            f(t.scores[tick]) +
            "</b>",
        )
        .join("") +
      "</div>"
    );
  }
  el("scores").innerHTML =
    "<div><span>Tick " +
    num(tick) +
    "</span><em>" +
    label(0) +
    "</em><em>" +
    label(1) +
    "</em></div>" +
    row("First forecasts", (s) => num(s.first)) +
    row("Carrying memory", (s) => num(s.carriers)) +
    row("First correct", (s) =>
      s.first ? ((100 * s.hits) / s.first).toFixed(1) + "%" : "—",
    ) +
    row("Votes changed¹", (s) => num(s.changed)) +
    row("Paid joins", (s) => num(s.paid)) +
    row("Charge lost on misses", (s) => num(s.lost)) +
    row("Late ring copies", (s) => num(s.rims));
}
export function activity(tape: Tape, tick: number) {
  const marks = tape.recent(tick);
  const count = (...kinds: string[]) =>
    marks.filter((m) => kinds.includes(m.kind)).length;
  const chip = (v: number, label: string) =>
    "<span><b>" + v + "</b> " + label + "</span>";
  el("activity").innerHTML =
    "<span>Last 16 ticks</span>" +
    chip(count("sample"), "updates") +
    chip(count("build"), "new links") +
    chip(count("pulse"), "discharged") +
    chip(count("loss"), "broken") +
    chip(count("refusal", "failed"), "refusals / failures");
}
export function timeline(tape: Tape, tick: number) {
  const cv = el<HTMLCanvasElement>("events"),
    c = cv.getContext("2d")!;
  const w = cv.clientWidth,
    h = cv.clientHeight,
    d = Math.min(2, window.devicePixelRatio);
  cv.width = Math.round(w * d);
  cv.height = Math.round(h * d);
  c.scale(d, d);
  const slots = Math.max(1, Math.floor(w / 3));
  const bins = Array.from({ length: slots }, () => [0, 0, 0]);
  tape.marks.forEach((marks, t) => {
    const n = bins[Math.min(slots - 1, Math.floor((t * slots) / END))];
    for (const { kind } of marks) {
      if (kind === "sample") n[0]++;
      if (kind === "build") n[1]++;
      if (kind === "loss" || kind === "pulse") n[2]++;
    }
  });
  for (const [i, color] of ["#168bc4", "#1d9c79", "#e27752"].entries()) {
    c.fillStyle = color;
    for (const [j, b] of bins.entries()) {
      c.globalAlpha = b[i]
        ? Math.min(1, 0.38 + Math.log2(b[i] + 1) * 0.14)
        : 0.08;
      c.fillRect((j * w) / slots, 2 + 16 * i, w / slots - 0.65, 12);
    }
  }
  c.globalAlpha = 1;
  c.fillStyle = getComputedStyle(document.body).color;
  c.fillRect(Math.min(w - 2, (tick / END) * w), 0, 2, h);
}

// Label the fixed, held-out comparison separately from the two live worlds.
// Positions are percentage points relative to the same newborn scored blank.
const contrast = el("contrast");
for (const [key, name] of [
  ["stable", "Same meaning"],
  ["reverse", "Reversed"],
  ["noise", "Random"],
] as const) {
  const { mean, low, high } = fork.within[key].firstGain;
  const pp = (v: number) => (v > 0 ? "+" : "") + (100 * v).toFixed(1);
  const n = 100 * mean;
  contrast.insertAdjacentHTML(
    "beforeend",
    "<div><b>" +
      name +
      '</b><div class="track"><i style="left:' +
      (50 + Math.min(0, n)) +
      "%;width:" +
      Math.abs(n) +
      "%;background:" +
      (n < 0 ? "#da7054" : "#178c7b") +
      '"></i><span style="left:' +
      (50 + 100 * low) +
      "%;width:" +
      100 * (high - low) +
      '%"></span></div><strong>' +
      pp(mean) +
      " pts</strong><span>95% interval " +
      pp(low) +
      " to " +
      pp(high) +
      "</span></div>",
  );
}
