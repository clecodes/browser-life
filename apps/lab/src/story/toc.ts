// The story's chapter list. Wide, it stands open beside the text and marks the section being read; narrow, it is a
// folded list under the intro that opens in place (never a modal). Without this script it is still a plain list
// of links that a visitor can open.
const toc = document.querySelector<HTMLElement>(".story-toc");
const details = toc?.querySelector("details");
if (toc && details) {
  const wide = matchMedia("(min-width: 1260px)");
  const fit = () => { details.open = wide.matches; toc.classList.toggle("rail", wide.matches); };
  fit();
  wide.addEventListener("change", () => { fit(); update(); });
  // Following a link on a narrow screen folds the list again, so the chapter is not under it.
  details.addEventListener("click", (e) => { if (!wide.matches && (e.target as Element).closest("a")) details.open = false; });

  const links = new Map<string, HTMLAnchorElement>();
  for (const a of toc.querySelectorAll<HTMLAnchorElement>("a[href^='#']")) links.set(a.hash.slice(1), a);
  const sections = [...links.keys()].map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
  let current = "";
  const mark = (id: string) => {
    if (id === current) return;
    current = id;
    for (const [key, a] of links) {
      if (key === id) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
  };
  // The section being read is the last one whose top has passed a line a third of the way down the window.
  const footer = document.querySelector<HTMLElement>(".site-footer");
  const update = () => {
    // Near the end of the page the rail rises with the text, so it never sits on the footer.
    if (wide.matches && footer) {
      toc.style.transform = "";
      const lift = footer.getBoundingClientRect().top - 16 - toc.getBoundingClientRect().bottom;
      toc.style.transform = lift < 0 ? `translateY(${Math.round(lift)}px)` : "";
    } else toc.style.transform = "";
    const line = innerHeight / 3;
    let here = "";
    for (const el of sections) if (el.getBoundingClientRect().top <= line) here = el.id;
    mark(here);
  };
  let queued = false;
  addEventListener("scroll", () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(); });
  }, { passive: true });
  update();

  // The jars fill in their buttons and lines after the browser has jumped to a link's chapter, which pushes it down
  // the page. Once everything has loaded, land on the chapter the link named again.
  addEventListener("load", () => {
    const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (target && Math.abs(target.getBoundingClientRect().top) > 120) target.scrollIntoView({ block: "start", behavior: "instant" });
  }, { once: true });
}
export {};
