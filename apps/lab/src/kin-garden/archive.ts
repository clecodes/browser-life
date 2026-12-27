import type { State } from "../emergence/r10/model";
import { way } from "../emergence/r10/ways";
import { DAY } from "../tidepool/water";
import { days, restoreWater, type Dawn } from "./dawn";
import { branchHistory, changed, dayOf, familyTree, genes, Recorder, type Fish, type History, type Moment, type Tree } from "./history";
import { highlights, movie, type Bookmark } from "./movie";

const $ = (id: string) => document.getElementById(id)!;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function action(label: string, fn: () => void) {
  const button = el("button", label);
  button.onclick = fn;
  return button;
}

export function archive(focusFish: (id: number) => void) {
  const dialog = $("archive") as HTMLDialogElement;
  let controller: AbortController;
  let dispose: (() => void) | undefined;
  let cached: Tree | undefined;
  function stop() {
    controller.abort();
    dispose?.();
    dispose = undefined;
    $("return-tree").onclick = null;
    $("return-replay").onclick = null;
    $("branch-day").oninput = null;
    $("origin").onclick = null;
    $("founders").onchange = null;
    for (const id of ["line", "events", "children", "branch-fate"]) $(id).replaceChildren();
  }
  dialog.onclose = () => {
    if (dialog.open) return;
    stop();
    cached = undefined;
  };
  function open(title: string, n: number) {
    if (controller) stop();
    if (!dialog.open) cached = undefined;
    controller = new AbortController();
    $("archive-date").textContent = "Kin 1106 · Dawn " + n;
    $("archive-title").textContent = title;
    $("branches").hidden = $("film").hidden = true;
    $("loading").hidden = false;
    $("loading").textContent = "Reconstructing the saved history…";
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    return controller.signal;
  }

  async function load<T>(n: number, part: string, signal: AbortSignal): Promise<T> {
    const response = await fetch(`/kin-garden/record/${n}/${part}`, { signal });
    if (!response.ok) throw Error("Missing record");
    return response.json();
  }

  function failure(signal: AbortSignal, error: unknown) {
    if (signal.aborted) return;
    console.error("Kin history", error);
    $("loading").hidden = false;
    $("branches").hidden = $("film").hidden = true;
    $("loading").textContent = "Couldn’t reconstruct this history. Close and retry, or use Replay & check on the saved dawn.";
  }

  async function replay(dawn: Dawn, tag?: number, chosen?: Moment, back?: { id: number; initial: number }) {
    const n = chosen ? Math.ceil(chosen.tick / (DAY * days)) : dawn.number;
    const signal = open("Dawn replay", n);
    try {
      const [events, frames] = await Promise.all([
        load<History>(n, "events", signal), load<State[]>(n, "frames", signal),
      ]);
      if (signal.aborted) return;
      frames.forEach(restoreWater);
      const moments = highlights(events, frames, tag);
      if (chosen) {
        const duplicate = moments.findIndex(m => m.tick === chosen.tick && m.focus === chosen.focus &&
          m.victim === chosen.victim && m.child === chosen.child);
        if (duplicate >= 0) moments.splice(duplicate, 1);
        moments.unshift(chosen);
      }
      // One paused clip per visit. Opening a different birth or death replaces
      // it rather than building a chain of retained frames and tree callbacks.
      const screen = (position?: Bookmark) => {
        if (position) open("Dawn replay", n);
        $("loading").hidden = true;
        $("film").hidden = false;
        $("return-tree").hidden = !back;
        if (back) $("return-tree").onclick = () => family(dawn, back.id, undefined, back.initial);
        dispose = movie(frames, moments, (id, at) => family(dawn, id, () => screen(at)), chosen, position);
      };
      screen();
    } catch (error) { failure(signal, error); }
  }

  async function family(dawn: Dawn, selected?: number, resume?: () => void, initial = selected) {
    const signal = open("Family tree", dawn.number);
    try {
      if (!cached) {
        const parts: History[] = [];
        if (!dawn.number) parts.push(new Recorder(dawn.state).history);
        for (let i = 1; i <= dawn.number; i++) {
          $("loading").textContent = `Tracing births and deaths · Dawn ${i} of ${dawn.number}…`;
          parts.push(await load<History>(i, "events", signal));
        }
        if (signal.aborted) return;
        cached = familyTree(parts, dawn.state.bodies);
      }
      const tree = cached;
      const id = selected ?? tree.children.get(0)![0].id;
      const origin = initial ?? id;
      const show = (who: number) => {
        open("Family tree", dawn.number);
        $("loading").hidden = true;
        $("branches").hidden = false;
        $("return-replay").hidden = !resume;
        if (resume) $("return-replay").onclick = resume;
        renderTree(tree, dawn.number * days, who, origin, show, event => replay(dawn, undefined, event, { id: who, initial: origin }), fish => {
          dialog.close();
          focusFish(fish);
        });
      };
      if (!tree.fish.has(id)) throw Error("Fish missing from saved history");
      show(id);
    } catch (error) { failure(signal, error); }
  }
  return { family, replay };
}

function renderTree(tree: Tree, day: number, id: number, initial: number, show: (id: number) => void,
  watch: (e: Moment) => void, find: (id: number) => void) {
  const { fish, survivors, deaths, children, descendants } = tree;
  const b = fish.get(id)!;
  const parent = fish.get(b.parent);
  const death = deaths.get(id);
  const current = survivors.get(id);
  const direct = children.get(id) ?? [];
  const count = descendants.get(id) ?? 0;
  const ancestry = tree.path(id);
  const families = $("founders") as HTMLSelectElement;
  families.replaceChildren(el("option", "Browse founding families"));
  for (const root of children.get(0) ?? []) {
    const n = (descendants.get(root.id) ?? 0) + Number(survivors.has(root.id));
    const option = el("option", `#${root.id} · ${n ? n + " alive" : "Extinct"}`);
    option.value = String(root.id);
    families.append(option);
  }
  families.onchange = () => { if (families.selectedIndex) show(Number(families.value)); };
  const status = (f: Fish) => {
    const living = survivors.get(f.id);
    if (living) return ["Alive", "Hunter", "", "Sipper", "Mixed"][way(living)];
    return deaths.get(f.id)?.cause === "eaten" ? "Swallowed" : "Starved";
  };
  function changes(f: Fish) {
    const p = fish.get(f.parent);
    if (!p) return "Founder";
    return changed(p, f).map(k => `${genes[k]} ${p[k]} → ${f[k]}`).join(" · ") || "Inherited unchanged";
  }
  function node(f: Fish, context: string) {
    const button = action("", () => show(f.id));
    button.append(el("small", context), el("strong", "#" + f.id), el("span", changes(f)));
    button.setAttribute("aria-pressed", String(f.id === id));
    return button;
  }
  const line = $("line");
  $("origin").onclick = () => show(b.founder);
  line.replaceChildren(...ancestry.map(f => node(f, "Gen " + f.gen)));
  line.scrollTop = line.scrollHeight;
  line.scrollLeft = line.scrollWidth;
  const bio = $("bio");
  bio.replaceChildren(el("small", "Generation " + b.gen + " · Line " + b.founder),
    el("h3", `#${id} · ${status(b)}`), el("span", `${b.born ? "Born on day " + dayOf(b.born) : "Founder"}${death ? " · Died on day " + dayOf(death.tick) : ""}`),
    el("strong", `${count} living ${count === 1 ? "descendant" : "descendants"}`));
  const traits = $("traits");
  traits.replaceChildren();
  for (const key of ["mouth", "adult", "pace"] as const) {
    const cell = el("div", "");
    const value = el("strong", String(b[key]) + (key === "mouth" ? "/16" : ""));
    if (parent && parent[key] !== b[key]) value.className = "changed";
    cell.append(el("small", genes[key]), value);
    traits.append(cell);
  }
  traits.append(el("p", parent ? "From #" + b.parent + " · " + changes(b) : "One of the 160 original fish."));
  const actions = $("events");
  actions.replaceChildren();
  if (current) actions.append(action("Find in tank", () => find(id)));
  if (parent) actions.append(action("Watch birth", () => watch({ tick: b.born, focus: parent.id, child: id,
    text: `#${parent.id} divided to produce #${id} · ${changes(b)}` })));
  if (death) actions.append(action("Watch death", () => watch({ tick: death.tick, focus: death.eater ?? id, victim: id,
    text: death.eater ? `#${death.eater} swallowed #${id}` : `#${id} starved` })));
  if (initial !== id) actions.append(action("Return to #" + initial, () => show(initial)));
  $("trend").hidden = $("branch-fate").hidden = !direct.length;
  if (direct.length) {
    const branch = branchHistory(tree, id, day);
    trend(branch);
    const fate = $("branch-fate");
    if (branch.youngest) {
      const next = branch.youngest;
      fate.append(action("Youngest living descendant · #" + next.id + " →", () => show(next.id)));
    } else if (branch.ended) {
      const last = branch.ended.id;
      const end = deaths.get(last)!;
      fate.append(el("span", "Branch ended on day " + dayOf(end.tick)));
      if (last !== id) fate.append(action("Watch last loss", () => watch({
        tick: end.tick, focus: end.eater ?? last, victim: last,
        text: `#${last}, the last descendant of #${id}, ${end.eater ? "was swallowed by #" + end.eater : "starved"}`,
      })));
    } else {
      fate.append(el("span", "Only #" + id + " survives in this branch."));
    }
  }
  $("offspring").textContent = `Children · ${direct.length}`;
  $("children").replaceChildren(...direct.map(f => {
    const n = descendants.get(f.id) ?? 0;
    return node(f, status(f) + " · " + n + (n === 1 ? " living descendant" : " living descendants"));
  }));
  if (!direct.length) $("children").append(el("small", "This fish had no children by this dawn."));
  const heading = bio.querySelector("h3")!;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function trend({ start, counts, peak }: ReturnType<typeof branchHistory>) {
  const range = $("branch-day") as HTMLInputElement;
  const x = (i: number) => 2 + 396 * i / (counts.length - 1);
  const high = Math.max(1, counts[peak]);
  const trace = "M" + counts.map((n, i) => x(i) + " " + (56 - 53 * n / high)).join(" L");
  $("trace").setAttribute("d", trace);
  $("area").setAttribute("d", trace + " L398 56 L2 56 Z");
  $("peak").textContent = counts[peak] ? `Peak ${counts[peak]} · Day ${start + peak}` : "None at day’s end";
  range.min = String(start);
  range.max = String(start + counts.length - 1);
  range.value = range.max;
  function read() {
    const i = Number(range.value) - start;
    const label = `Day ${range.value} · ${counts[i]} alive`;
    $("branch-read").textContent = label;
    range.setAttribute("aria-valuetext", label);
    $("cursor").setAttribute("d", `M${x(i)} 0 v58`);
  }
  range.oninput = read;
  read();
}
