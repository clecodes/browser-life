import { sites, links } from "./lattice.ts";
import { corner } from "./source.ts";
import type { Trial } from "./protocol.ts";
import { tint } from "./render.ts";

// Live top views of the two interior levels. Show the actual sites
// present, even when the strict graph score is a miss.
export function diagram(
  canvas: HTMLCanvasElement,
  trial: Trial,
  batch: number,
) {
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, 640, 222);
  const style = getComputedStyle(canvas),
    muted = style.getPropertyValue("--muted");
  const ink = style.getPropertyValue("--text");
  const { degree, bonds } = trial.bed;
  const descriptions: string[] = [];
  for (const h of [2, 3]) {
    const center = h === 2 ? 154 : 486;
    const ring = Array.from({ length: 6 }, (_, i) => corner(i, h, trial.at));
    const xy = ring.map((i) => {
      const p = sites[i],
        r = p.r - trial.at.r;
      return [center + (p.q - trial.at.q + r * 0.5) * 78, 90 + r * 67.55];
    });
    const hits = ring.map((i) =>
      sites[i].edges.some((j) => bonds[j] && links[j].vertical),
    );
    let complete = true;
    for (let j = 0; j < 6; j++) {
      const k = (j + 1) % 6,
        active = sites[ring[j]].edges.some(
          (e) => bonds[e] && [links[e].a, links[e].b].includes(ring[k]),
        );
      if (!active) complete = false;
      c.lineWidth = active ? 6 : 2;
      c.strokeStyle = active ? ink : muted;
      c.setLineDash(active ? [] : [7, 7]);
      c.beginPath();
      c.moveTo(xy[j][0], xy[j][1]);
      c.lineTo(xy[k][0], xy[k][1]);
      c.stroke();
    }
    c.setLineDash([]);
    for (let j = 0; j < 6; j++) {
      c.beginPath();
      c.arc(xy[j][0], xy[j][1], hits[j] ? 15 : 11, 0, Math.PI * 2);
      c.fillStyle = hits[j]
        ? "#ffae42"
        : degree[ring[j]]
          ? "hsl(" + tint(batch) + " 65% 66%)"
          : style.getPropertyValue("--surface");
      c.fill();
      c.strokeStyle = ink;
      c.lineWidth = 2;
      c.stroke();
      if (hits[j]) {
        c.fillStyle = "#64310d";
        c.beginPath();
        c.arc(xy[j][0], xy[j][1], 6, 0, Math.PI * 2);
        c.fill();
      }
    }
    const indices = hits.flatMap((v, i) => (v ? [i] : []));
    const distance =
      complete && indices.length === 2 ? Math.abs(indices[0] - indices[1]) : 0;
    const text = distance ? String(Math.min(6 - distance, distance)) : "–";
    c.textAlign = "center";
    c.fillStyle = ink;
    c.font = "bold 44px system-ui";
    c.fillText(text, center, 105);
    const label = h === 2 ? "Lower ring" : "Upper ring";
    c.font = "500 24px system-ui";
    c.fillStyle = muted;
    c.fillText(label, center, 214);
    descriptions.push(label + " " + text);
  }
  canvas.setAttribute("aria-label", descriptions.join(", "));
}
