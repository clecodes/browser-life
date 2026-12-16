// A link to the frame always uses the committed state, independent of
// form inputs. Throttle browser history updates while dragging a slider.
export const query = new URLSearchParams(location.search);
export const MAX_AGE = 20000;
export function integer(name: string, fallback: number, max: number, min = 0) {
  const v = query.get(name);
  return v && Number.isInteger(+v) && +v >= min && +v <= max ? +v : fallback;
}
let timer = 0;
export function address(
  id: string,
  label: string,
  values: Record<string, string | number> | null,
  paused: boolean,
) {
  const anchor = document.getElementById(id) as HTMLAnchorElement;
  clearTimeout(timer);
  if (!values) {
    anchor.removeAttribute("href");
    anchor.textContent =
      label + " · Link unavailable after " + MAX_AGE + " open-water ticks";
    return;
  }
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) params.set(k, String(v));
  const url = "?" + params;
  anchor.href = url;
  anchor.textContent = label;
  if (paused && location.protocol !== "file:" && url !== location.search)
    timer = window.setTimeout(() => history.replaceState(null, "", url), 150);
}
