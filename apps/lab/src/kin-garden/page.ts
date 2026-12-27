import { days, decode, edition, type Dawn } from "./dawn";
import { aquarium, portrait } from "./view";
import { archive } from "./archive";
import { way } from "../emergence/r10/ways";
import type { Body } from "../emergence/r10/model";

const $ = (id: string) => document.getElementById(id)!;
const button = (id: string) => $(id) as HTMLButtonElement;
const range = $("when") as HTMLInputElement;
const visible = (id: string, text: string) => {
  $(id).textContent = text;
  $(id).hidden = !text;
};
const make = (tag: "p" | "strong" | "button", text: string) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
type Note = { tag?: number; more?: boolean };
const memory = new Map<number, Note>();
const key = (n: number) => "kin-garden/" + edition + "/" + n;
function readNote(n: number): Note {
  try {
    return memory.get(n) ?? JSON.parse(localStorage.getItem(key(n)) ?? "{}") ?? {};
  } catch {
    $("storage").hidden = false;
    return memory.get(n) ?? {};
  }
}
let saving = false;
async function save(note: Note) {
  if (busy || saving || privateView || dawn.number !== head) return;
  saving = true;
  controls();
  try {
    const current = Number(await request("head"));
    head = Math.max(head, current);
    if (head !== dawn.number) {
      visible("error", "Another visitor brought the dawn. This note was too late to save.");
      return;
    }
    visible("error", "");
  } catch {
    visible("error", "Couldn’t check the clock. Your note wasn’t saved. Please try again.");
    return;
  } finally {
    saving = false;
    controls();
  }
  memory.set(dawn.number, note);
  try {
    localStorage.setItem(key(dawn.number), JSON.stringify(note));
  } catch {
    $("storage").hidden = false;
  }
  controls();
}
window.addEventListener("storage", e => {
  if (dawn && (e.key === null || e.key.startsWith("kin-garden/"))) {
    memory.clear();
    report();
    controls();
  }
});

let dawn: Dawn, head = 0, busy = false, privateView = false, playing = false;
let selected: Body | undefined, worker: Worker | undefined;
const glass = aquarium($("glass") as HTMLCanvasElement, b => {
  selected = b;
  if (dawn) inspect();
}, text => visible("clock", text));

function inspect() {
  const b = selected;
  portrait($("fish") as HTMLCanvasElement, b);
  $("name").textContent = b ? ["Unclassified", "Hunter", "", "Sipper", "Mixed"][way(b)] + " #" + b.id : "Select a fish";
  $("family").textContent = b ? "Gen " + b.gen + " · Line " + b.founder : "Tap the water";
  $("diet").textContent = b
    ? `Mouth ${b.mouth}/16 of its width. ${b.kids} ${b.kids === 1 ? "division" : "divisions"}. It kept ${b.life[3] - b.own} units from other bodies, excluding its own young.`
    : "Tag a fish to see what happened to it and its young at the next dawn.";
  controls();
}

function report() {
  const host = $("report");
  const last = dawn.counts.at(-1)!, first = dawn.counts[0];
  const diff = last.hunters - first.hunters;
  const note = readNote(dawn.number - 1);
  const title = !dawn.number ? "The founding" : diff === 0 ? "Hunter count unchanged" :
    Math.abs(diff) + (diff > 0 ? " more" : " fewer") + (Math.abs(diff) === 1 ? " hunter" : " hunters");
  const change = !dawn.number ? "None of these 160 founders can swallow one another. Will their descendants hunt?" :
    first.day === 0 ? "The founders couldn’t swallow each other. Their descendants can." :
    `Over ten days the tank went from ${first.total} to ${last.total} bodies.`;
  host.replaceChildren(make("strong", title), document.createTextNode(change));
  if (note.more !== undefined) {
    host.append(make("p", `You called ${note.more ? "more hunters" : "no increase"}. ${note.more === (diff > 0) ? "You were right." : "The tank surprised you."} ${first.hunters} → ${last.hunters}.`));
  }
  const fate = note.tag && dawn.fates[note.tag];
  if (fate) {
    const n = fate.descendants.length;
    const status = fate.death === "eaten" ? "was swallowed" : fate.death === "starved" ? "starved" : "survived";
    const divisions = fate.divisions === 0 ? "never divided" : fate.divisions === 1 ? "divided once" : "divided " + fate.divisions + " times";
    host.append(make("p", `#${note.tag} ${status}. It ${divisions} and has ${n} living ${n === 1 ? "descendant" : "descendants"} born since your tag.`));
    const target = fate.death ? fate.descendants[0] : note.tag;
    if (target) {
      const jump = make("button", fate.death ? "Follow a descendant →" : "Find your fish →");
      jump.onclick = () => { resetView(); focusFish(target); };
      host.append(jump);
    }
    const tree = make("button", "Family tree of #" + note.tag + " →");
    tree.onclick = () => {
      if (busy || saving) return;
      if (privateView) resetView();
      historyView.family(dawn, note.tag!);
    };
    host.append(tree);
  }
}

function chart() {
  const rows = dawn.counts;
  range.max = String(rows.length - 1);
  range.value = range.max;
  range.disabled = rows.length < 2;
  const max = Math.max(1, ...rows.flatMap(r => [r.hunters, r.sippers]));
  const x = (i: number) => 3 + 394 * i / Math.max(1, rows.length - 1);
  $("lines").replaceChildren();
  const trace = (d: string, stroke: string, width: number) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", stroke);
    path.setAttribute("stroke-width", String(width));
    path.setAttribute("vector-effect", "non-scaling-stroke");
    $("lines").append(path);
    return path;
  };
  for (const y of [5, 39, 73]) trace("M0 " + y + " H400", "var(--line)", 1);
  for (const k of ["hunters", "sippers"] as const) {
    trace("M" + rows.map((r, i) => x(i) + " " + (73 - 68 * r[k] / max)).join(" L"), k === "hunters" ? "var(--hunter)" : "var(--sipper)", 2.5);
  }
  const cursor = trace("", "var(--text)", 1.5);
  $("start").textContent = "Day " + rows[0].day;
  $("end").textContent = dawn.number ? "Day " + rows.at(-1)!.day : "Founders";
  const read = () => {
    const i = Number(range.value), row = rows[i];
    cursor.setAttribute("d", "M" + x(i) + " 0 V78");
    for (const k of ["total", "hunters", "sippers"] as const) $(k).textContent = String(row[k]);
    $("read").textContent = i === rows.length - 1 ? "At dawn" : "Day " + row.day;
    range.setAttribute("aria-valuetext", `Day ${row.day}, ${row.total} bodies, ${row.hunters} hunters, ${row.sippers} sippers`);
  };
  range.oninput = read;
  read();
}

function controls() {
  const n = dawn.number, old = n < head;
  const note = readNote(n);
  const locked = old || busy || saving || privateView;
  button("previous").disabled = busy || saving || n === 0;
  button("next").disabled = button("latest").disabled = busy || saving || !old;
  button("play").disabled = button("rings").disabled = busy || saving;
  button("shuffle").disabled = busy || privateView || !dawn.state.bodies.length;
  button("tag").disabled = locked || !selected;
  button("find").disabled = busy || privateView || !selected;
  button("fork").disabled = busy || privateView || !selected || !!worker;
  button("verify").disabled = busy || n === 0 || !!worker;
  button("tree").disabled = busy || saving || privateView;
  $("tree").textContent = selected ? "Explore family tree →" : "Browse founding families →";
  button("replay").disabled = busy || saving || privateView || n === 0;
  $("tag").textContent = selected && note.tag === selected.id ? "Remove tag" : note.tag ? "Move tag" : "Tag this fish";
  visible("tagged", note.tag ? "Tagged #" + note.tag + " at this dawn." : "");
  $("yes").setAttribute("aria-pressed", String(note.more === true));
  $("no").setAttribute("aria-pressed", String(note.more === false));
  button("yes").disabled = button("no").disabled = locked;
  $("tomorrow").textContent = "Forecast · Dawn " + (n + 1);
  const hunters = dawn.counts.at(-1)!.hunters;
  $("question").textContent = hunters === 0 ? "Will we see any hunters?" : "Will there be more than " + hunters + " hunters?";
  $("receipt").textContent = note.more === undefined ? "" : (note.more ? "Yes" : "No") + ($("storage").hidden ? " · Saved on this device" : " · This visit only");
  button("advance").disabled = busy || saving || privateView;
  $("advance").textContent = busy ? "Growing ten days…" : old ? "See the following dawn →" : "Bring the next dawn →";
  $("notice").textContent = privateView ? "Return to dawn to tag or forecast." : old ? "Viewing a saved dawn." : "Ten tank days for everyone on this server.";
  $("back").hidden = !privateView;
  $("play").textContent = playing ? "Ⅱ  Pause" : privateView ? "▶  Resume" : "▶  Watch ahead";
}

async function request(path: string, post = false) {
  const res = await fetch("/kin-garden/record/" + path, post ? { method: "POST", headers: { "X-Kin-Garden": edition } } : {});
  if (!res.ok) throw Error("Dawn unavailable");
  return res.text();
}
const get = async (n: number) => decode(await request(String(n)), n);

function resetView() {
  playing = privateView = false;
  visible("clock", "");
  glass.load(dawn.state);
  const tag = readNote(dawn.number).tag;
  const bodies = dawn.state.bodies;
  selected = bodies.find(b => b.id === tag) ?? bodies.find(b => way(b) === 1) ?? bodies[0];
  inspect();
}
function show(data: Dawn) {
  worker?.terminate();
  worker = undefined;
  dawn = data;
  $("title").replaceChildren("Dawn " + dawn.number, Object.assign(document.createElement("span"), {textContent: "Tank day " + dawn.number * days}));
  $("proof").textContent = "Kin · " + dawn.hash;
  visible("trial", "");
  resetView();
  report();
  chart();
}

async function visit(n?: number, grow = false) {
  if (busy || saving) return;
  busy = true;
  if (dawn) controls();
  visible("error", "");
  try {
    const now = Number(await request(grow ? String(dawn.number) : "head", grow));
    head = Math.max(head, now);
    const target = Math.min(head, n ?? head);
    show(await get(target));
  } catch {
    visible("error", "Couldn’t read the shared tank. Check the local server and refresh to retry.");
  } finally {
    busy = false;
    if (dawn) controls();
  }
}

async function trial(remove?: number) {
  if (worker) return;
  const running = new Worker(new URL("./trial.worker.ts", import.meta.url), { type: "module" });
  worker = running;
  controls();
  const id = remove ? "trial" : "proof";
  visible(id, remove ? `Comparing one day with and without #${remove}…` : "Replaying ten days…");
  const finish = (text: string) => {
    if (running !== worker) return;
    running.terminate();
    worker = undefined;
    visible(id, text);
    controls();
  };
  running.onmessage = e => finish(e.data);
  running.onerror = () => finish("Couldn’t finish. Try again.");
  try {
    const from = remove ? dawn : await get(dawn.number - 1);
    if (worker === running) running.postMessage({ from, remove, expected: remove ? undefined : dawn });
  } catch { finish("Couldn’t load the previous dawn."); }
}

$("help").onclick = () => ($("guide") as HTMLDialogElement).showModal();
const historyView = archive(focusFish);
$("tree").onclick = () => historyView.family(dawn, selected?.id);
$("replay").onclick = () => historyView.replay(dawn, readNote(dawn.number - 1).tag);
$("previous").onclick = () => visit(dawn.number - 1);
$("fork").onclick = () => trial(selected!.id);
$("verify").onclick = () => trial();
$("next").onclick = () => visit(dawn.number + 1);
$("latest").onclick = () => visit();
$("advance").onclick = () => visit(dawn.number + 1, dawn.number === head);
$("back").onclick = resetView;
function focusFish(id: number) {
  glass.follow(id);
  $("glass").scrollIntoView({ block: "nearest" });
}
$("find").onclick = () => focusFish(selected!.id);
$("play").onclick = () => {
  if (!privateView && selected) glass.follow(selected.id);
  privateView = true;
  playing = !playing;
  glass.play(playing);
  controls();
};
$("rings").onclick = () => {
  const on = $("rings").getAttribute("aria-pressed") !== "true";
  $("rings").setAttribute("aria-pressed", String(on));
  glass.rings(on);
};
$("shuffle").onclick = () => {
  const bodies = dawn.state.bodies;
  const next = bodies[(bodies.findIndex(b => b.id === selected?.id) + 1) % bodies.length];
  focusFish(next.id);
};
$("tag").onclick = () => {
  const note = readNote(dawn.number);
  save({ ...note, tag: note.tag === selected?.id ? undefined : selected?.id });
};
for (const answer of ["yes", "no"]) $(answer).onclick = () => save({ ...readNote(dawn.number), more: answer === "yes" });
void visit();
// A different visitor can turn the clock. Keep the reader's place until they choose to move.
setInterval(async () => {
  if (!dawn || busy || document.hidden) return;
  try {
    const n = Number(await request("head"));
    if (n > head) {
      head = n;
      controls();
    }
  } catch { /* A visit retries and reports a failed read. */ }
}, 5000);
