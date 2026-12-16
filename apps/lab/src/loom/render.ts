import { ancestry } from "./history.ts";
import { SIDE, SIZE, SLOTS, EMPTY, BLANK, bridge, delta, turn, type World } from "./kernel.ts";

export const legends = {
  current: "Bright beads follow recent reads toward their receiver. A gold flash marks a product that paid its wires.",
  wires: "Each line is a live connection. Longer wires are brighter. Dark space can still contain wires.",
  bridges: "Gold bridges were made through two shorter wires and later helped make another product.",
  trace: "Gold is the selected wire. Its maker is ringed in white. Cooler lines follow its parents into the past. The trace follows A.",
  tiles: "The left half of a tile is its input colour. The right half is its output. Matching halves pass a colour through unchanged.",
};
export type View = keyof typeof legends;
export type Camera = { x: number; y: number; zoom: number };
const palette = [[255,153,66],[44,230,173],[175,107,255],[56,185,255]];
const colour = ["#ffb047","#39edbf","#c89aff","#55caff"];
const ix = (i: number) => i % SIDE;
const iy = (i: number) => Math.floor(i / SIDE);

// A connection is rendered across the nearest image, with a copy on each
// crossed boundary. Keep the bead on the same curve as its actual read.
function thread(c: CanvasRenderingContext2D, from: number, to: number, ink: string,
                width: number, alpha: number, phase = -1) {
  const x = ix(from) + 0.5, y = iy(from) + 0.5;
  const dx = delta(ix(from),ix(to)), dy = delta(iy(from),iy(to));
  const wrapX = x + dx < 0 ? SIDE : x + dx > SIDE ? -SIDE : 0;
  const wrapY = y + dy < 0 ? SIDE : y + dy > SIDE ? -SIDE : 0;
  const bend = Math.min(0.12, 2 / (Math.abs(dx)+Math.abs(dy)));
  c.lineWidth = width;
  c.strokeStyle = ink;
  for (let u = 0; u <= +!!wrapX; u++) for (let v = 0; v <= +!!wrapY; v++) {
    const a = x + wrapX*u, b = y + wrapY*v;
    c.globalAlpha = Math.min(1,alpha);
    c.beginPath();
    c.moveTo(a,b);
    c.quadraticCurveTo(a+dx/2-bend*dy,b+dy/2+bend*dx,a+dx,b+dy);
    c.stroke();
    if (phase >= 0) {
      const f = 2*phase*(1-phase)*bend;
      const cx = a + dx*phase - f*dy, cy = b + dy*phase + f*dx;
      c.fillStyle = ink;
      c.globalAlpha = alpha*0.18;
      c.beginPath();
      c.arc(cx,cy,0.91,0,Math.PI*2);
      c.fill();
      c.globalAlpha = Math.min(1,alpha*1.7);
      c.fillStyle = "#fff9d8";
      c.beginPath();
      c.arc(cx,cy,0.23+width*0.5,0,Math.PI*2);
      c.fill();
    }
  }
}

export function renderer(canvas: HTMLCanvasElement) {
  const field = document.createElement("canvas");
  field.width = field.height = SIDE;
  const layer = field.getContext("2d")!;
  const pixels = layer.createImageData(SIDE,SIDE);
  const c = canvas.getContext("2d")!;
  return (w: World, view: View, camera: Camera, selected: number, levels: number,
          driver?: World, highlight = true) => {
    const g = (driver ?? w).wires, events = w.wires;
    const { table, age } = w.current;
    const trace = view === "trace";
    const power = view === "current" ? 1 : view === "tiles" ? 0.72 : 0.28;
    const unit = canvas.width * camera.zoom / SIDE;
    c.save();
    c.setTransform(unit,0,0,unit,-camera.x*unit,-camera.y*unit);
    c.lineCap = "round";
    for (let i = 0; i < SIZE; i++) {
      const a = table[i];
      const hot = Math.max(0,1 - age[i]/12);
      const shade = (1-0.66*age[i]/180)*power;
      for (let j = 0; j < 3; j++) {
        let b = 5+j*7;
        if (a !== BLANK) {
          const left = palette[a >> 2][j], right = palette[a & 3][j];
          b += (left*0.26+right*0.14 + hot*hot*(left+right)*0.3)*shade;
        }
        pixels.data[4*i+j] = b;
      }
      pixels.data[4*i+3] = 255;
    }
    layer.putImageData(pixels,0,0);
    c.imageSmoothingEnabled = true;
    c.drawImage(field,0,0,SIDE,SIDE);
    if (view === "current" || view === "tiles") {
      for (let i = 0; i < SIZE; i++) {
        const a = table[i];
        if (a === BLANK) continue;
        const x = ix(i), y = iy(i);
        if (view === "tiles") {
          c.fillStyle = colour[a >> 2];
          c.fillRect(x+0.07,y+0.15,0.4,0.7);
          c.fillStyle = colour[a & 3];
          c.fillRect(x+0.53,y+0.15,0.4,0.7);
        } else if (age[i] < 8) {
          c.globalAlpha = 0.8 - 0.09*age[i];
          c.fillStyle = colour[a & 3];
          c.fillRect(x+0.27,y+0.27,0.46,0.46);
        }
      }
    }
    if (!trace && view !== "tiles") {
      c.globalCompositeOperation = "lighter";
      for (let s = 0; s < SLOTS; s++) {
        if (g.to[s] === EMPTY) continue;
        const i = s >> 1, j = driver ? turn(i,g.to[s]) : g.to[s];
        const paid = events.paid[s] > g.born[s];
        const joined = bridge(g,s) && paid;
        const span = g.length[s];
        const elapsed = w.tick - events.fired[s];
        if (view === "bridges" && !joined) continue;
        if (view !== "current" || (span >= 5 && paid)) {
          const alpha = view === "current" ? 0.08 : view === "bridges" ? 0.58 : Math.min(0.5,0.09+span/70);
          thread(c,j,i,joined ? "#f8ac45" : paid ? "#40b9d0" : "#806dba",0.1,alpha);
        }
        if (view === "wires" || events.fired[s] <= g.born[s]) continue;
        const bright = events.paid[s] === events.fired[s];
        const duration = bright ? 17 : 7;
        if (elapsed >= duration) continue;
        const t = elapsed / duration;
        thread(c,j,i,bright ? "#ffbd43" : colour[events.firingRule[s] & 3],
          bright ? 0.21 : 0.12,(bright ? 1 : 0.67)*(1-t*t),t);
      }
    }
    c.globalCompositeOperation = "source-over";
    const owner = selected >> 1;
    let message = "";
    if (trace && w.history && !driver && g.to[selected] !== EMPTY) {
      const family = ancestry(w.history,selected,levels);
      for (const edge of family.edges.reverse()) {
        const { level, owner: a, peer, writer } = edge;
        const alpha = Math.max(0.22,1-level*0.10);
        thread(c,peer,a,level === 1 ? "#ffca39" : level === 2 ? "#5df9dd" : "#819efa",
          level === 1 ? 0.52 : 0.28,alpha);
        c.globalAlpha = alpha;
        c.fillStyle = "#7febff";
        c.fillRect(ix(a)+0.23,iy(a)+0.23,0.54,0.54);
        if (level === 1) {
          for (const v of [a,g.donor[selected]]) thread(c,v,writer,"#53ead1",0.16,0.85);
          c.strokeStyle = "#fffbed";
          c.lineWidth = 0.24;
          c.beginPath();
          c.arc(ix(writer)+0.5,iy(writer)+0.5,0.85,0,Math.PI*2);
          c.stroke();
        }
      }
      if (!family.edges.length) {
        thread(c,g.to[selected],owner,"#ffca39",0.52,0.95);
        message = "This wire predates the retained history. Only the current wire is shown.";
      } else {
        message = family.edges.length + (family.edges.length === 1 ? " wire in this trace." : " distinct wires in this trace.") +
          (family.truncated ? " Older links are outside the retained history." : "") +
          (family.limited ? " Showing the first 1,024 wires." : "");
      }
    } else if (trace) {
      message = "Select a wire or use Find bridge.";
    }
    if (highlight && g.to[selected] !== EMPTY && !trace) {
      const j = driver ? turn(owner,g.to[selected]) : g.to[selected];
      thread(c,j,owner,"#ffdc73",0.23,0.97);
    }
    c.globalAlpha = 1;
    if (highlight) for (const [stroke,width] of [["#07151f",0.46],["#fffadc",0.21]] as const) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.strokeRect(ix(owner)-0.27,iy(owner)-0.27,1.54,1.54);
    }
    c.restore();
    return message;
  };
}
