# The lab as a world selector (3 Dec 2026)

## Why

The lab showed one world, the jar, and offered 45 variations of it in one dropdown. Most of those differ by one
rule or one number, so the choice was long and mostly dull. Meanwhile the story names seven kinds of world, each
on a page of its own, and the lab did not know about any of them. This change puts the world level into the lab:
you choose a world first, then one of a few setups, and the long lists stay reachable underneath.

Built on top of the uncommitted story-first redesign (shared header, footer and trail from `site-chrome.ts`).

## Decisions

Decided by the user:

1. **Selector that routes.** Each world keeps its own page and engine. No shared lab frame hosts every engine.
2. **Seven worlds on the main shelf, sketches on a second shelf.**
3. **Built on story-first**, not on main.

Left to the builder, taken as recommended:

4. **The seven are the story ladder's seven** (`REACHES` in `apps/lab/src/story/ladder.ts`), in story order, under
   the story's names: The jar, The program soup, The mycelium world, Bodies set loose, Vesicles, Droplets with
   genes, Roam and Soft Roam. The world the lab used to be is "The jar", as the story has it. "Garden" stays the
   name of the site and of the shared garden page.
5. **Three levels in a world: world, setups, everything.** A setup earns its place if it shows something you can
   see differ within a couple of minutes and comes with one line on what to watch for.
6. **The jar's setups are the five starters** already in the catalogue (`START_HERE`): Even light, Patchwork
   seasons, Sun-followers vs sleepers, Wandering sun, The breeder. The other variations are unchanged and sit
   under "Every variation". No preset id or config changes, so saved worlds, links and golden pins are untouched.
7. **Sketches are the pages the story does not cite** (the chapterless entries of `WORLD_PAGES`). The older
   prototype library page is left as it is.
8. **Story pages that are not one of the seven** each get one home, held by a test:
   - a view of a shelf world, listed on its card: Soft Roam 3D (under Roam and Soft Roam), Mycelium in a jar
     (under The mycelium world);
   - a measurement or side study, listed under "Also from the story" by chapter: assembly, predictability, slab,
     food bands, hungry shapes, controller locality, moving sun, builder's niche, opponents, oligomer walls.

## One change from what was first proposed

The first proposal moved the jar to `/lab/jar/` and put the picker at `/lab/`. The jar stays at `/lab/` instead:

- 33 browser-test navigations in 19 specs open the jar at `/lab/`;
- the link previews are served by Caddy rules on `/lab/?world=<id>` and built as pages under `/lab/world/<id>/`;
- links to `/lab/?world=…` are already out in the world.

What the proposal was for still holds: **every way into the lab lands on the picker.** The header's Worlds and
Lab items are one item, Lab, which opens the picker at `/worlds/`. "Open the lab" on the story and how-it-works
pages goes there too. The jar is one card of seven. Links that mean the jar itself still open the jar: the
story's "The jar", a `?world=` link, and the home page's jar section, whose button now reads "Open the jar".

Moving the jar to its own address later is a rename plus redirects; nothing here blocks it.

## What was built

- **One list of lab worlds** (`LAB_WORLDS` in `apps/lab/src/site-chrome.ts`): for each of the seven, a short
  name, its setups, and the pages that are views of it. It adds no fifth catalogue: the worlds and their order
  come from the ladder, the pages from `WORLD_PAGES`, the jar's setups from `START_HERE`, and
  `apps/lab/test/site-chrome.test.ts` holds them in step.
- **A world bar** under the header of the jar and of each of the seven world pages (and the two views), to move
  sideways between worlds without going back to the picker.
- **The picker** on `/worlds/`: seven cards (what the world had, the rung it stopped on, its setups), then the
  sketches shelf, then the other story pages, then every variation of the jar by family as before.
- **The jar's Plant a world panel** opens with the five setups as buttons. The full list is still there, labelled
  as every variation, and is still what the page reads: a setup button only sets it. The catalogue dialog is now
  "Browse every variation", so "world" on the jar's page means one of the seven.

## Setups by world

| World | Setups | How |
| --- | --- | --- |
| The jar | the five starters | links, `/lab/?world=<id>` |
| Roam and Soft Roam | Big bodies; three levels deep; The seasons; The garden | links, `/softroam/#start=<start>` |
| The program soup | The paper's soup; A quicker grid; No mutation | links, `/soup/#grid=…&mutation=…` |
| The mycelium world | Inherited controllers; Heredity blocked; A toll road; A conduit | links, `/mycelium/#heredity=…&trailrule=…` |
| Bodies set loose | Forage and transport; Own tile only | links, `/bodies/#rules=…` |
| Vesicles | Garden; Heredity in the wall; Jobs; Wild dish | links, `/vesicle/#start=…` |
| Droplets with genes | Two genes, gated; Gate off; No parasite; Eight genes | links, `/dropgenes/#genes=…&gate=…&parasite=…` |

The last five pages learned to read a setup from their address in a second step the same day
(`apps/lab/src/setup-link.ts`). A page reads the link once, as it loads, so the first world you see is the one named,
and takes only a choice it offers. Seeds are not part of a setup: each page keeps its own seed. These pages do not
write their choices back to the address, so a setup link is a way in, not a way to share what you changed.

## After an audit, the same day

Measured in a browser at 375px and 1280px, then fixed:

- **The world bar on a phone** wrapped to four or five rows (171 to 222px of a 740px screen). It is now one row: the
  world you are in, and All worlds. The other six are one tap away on the picker.
- **The picker** has a jump list at the top (the seven, sketches, measurements, every variation of the jar) and a
  shorter opening. On a phone the first card still starts below the first screen (747px, from 823px): the header
  and the opening take the rest.
- **A setup's whole row is its link** on the picker (51px tall, from a 19px name).
- **The jar's setups are one choice of five** (radios, arrow keys move between them). What to watch for is read out
  with each name and shown under the chosen one; before, it was a tooltip a thumb or a keyboard never saw.
- **The rung a world is on** has a sun-ink ring, so the pip reads by day (it was 1.42:1 against the card).
- **The contrast check let through on the catalogue dialog** is explained: axe counts a family header scrolled up
  behind the dialog's head as covered by the hint. It is not the world bar.

A second pass, after auditing again (17 of 20, from 15):

- **The jar's families fold on a phone.** Each keeps its heading and what it asks, with "The N jars" to open it; a
  link that names a family or a world in it opens it, and so does the jump list. Start here stays open. The page
  on a phone went from about 51,800px to 17,800px. Wide, nothing changed.
- **Sketch and measurement rows are whole-row links**, as setup rows are; the world name on a card and "Another
  view" are 44px tall on touch.
- **The jar's setups are plain radios**, as the weather choice below them: the first version dressed them as lit
  chips, which hid the inputs and needed `:has()`.

Left: at double text size on a 375px screen a header link runs past the edge (from the story-first header).

## Not done

- On a shelf world's page the header still marks Story, not Lab, as where you are (the trail says which chapter).
- A setup button in the jar only chooses; nothing is planted until Plant is pressed, as with the list before it.
- The jar's page title and status line still say "lab".

- A copy-a-link button on the five pages (Soft Roam has one).
- A shared lab frame (save, replay, lineage in every world): decided against.
- Roam (the lattice world before Soft Roam) and worlds not on main (the chase world, the stacked 3D world) are
  not on the shelf.
- The prototype library page (`/playground/`) lists 15 pages and the sketches shelf 8; they were not merged.
