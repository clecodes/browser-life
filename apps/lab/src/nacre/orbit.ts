import type { Camera } from "./render.ts";
export function orbit(
  tank: HTMLCanvasElement,
  camera: Camera,
  redraw: () => void,
  toggle: () => void,
) {
  function zoom(f: number) {
    camera.zoom = Math.max(0.5, Math.min(3.8, camera.zoom * f));
    redraw();
  }
  let drag: {
    x: number;
    y: number;
    id: number;
    yaw: number;
    pitch: number;
  } | null = null;
  tank.onpointerdown = (e) => {
    if (drag) return;
    tank.setPointerCapture(e.pointerId);
    drag = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      yaw: camera.yaw,
      pitch: camera.pitch,
    };
  };
  tank.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    camera.yaw = drag.yaw - (e.clientX - drag.x) * 0.009;
    camera.pitch = Math.max(
      -1.52,
      Math.min(1.52, drag.pitch + (e.clientY - drag.y) * 0.009),
    );
    redraw();
  };
  tank.onlostpointercapture = () => {
    drag = null;
  };
  tank.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.002));
    },
    { passive: false },
  );
  tank.onkeydown = (e) => {
    if (e.key === " ") toggle();
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight")
      camera.yaw += e.key === "ArrowRight" ? 0.12 : -0.12;
    else if (e.key === "ArrowUp" || e.key === "ArrowDown")
      camera.pitch = Math.max(
        -1.52,
        Math.min(1.52, camera.pitch + (e.key === "ArrowUp" ? 0.12 : -0.12)),
      );
    else return;
    e.preventDefault();
    redraw();
  };
}
