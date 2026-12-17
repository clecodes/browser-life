import { renderAccelerator } from "../accelerator/scene.ts";
import { DAY, IMPACT_END_DAY, IMPACT_START_DAY, type PaleoWorld } from "./model.ts";

export function renderPaleo(canvas: HTMLCanvasElement, world: PaleoWorld) {
  renderAccelerator(canvas, world.core);
  const day = Math.floor(world.t / DAY);
  if ((world.mode === "evolve_extinction" || world.mode === "stasis_extinction") && day >= IMPACT_START_DAY && day < IMPACT_END_DAY) {
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "rgba(5, 10, 22, 0.52)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }
}
