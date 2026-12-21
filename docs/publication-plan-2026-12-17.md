# Publication plan, 17 December 2026

What to publish next from Cadence Garden, in what order, and what each step waits on. Written on 17 December; the
decisions and their state were updated on 20 December. Nothing in this file has been done unless it says so. A merge puts code on GitHub, which is already public; a **deploy** changes cadence.garden.
Each deploy, public post and paid call needs its own yes from the owner.

## Decisions for the owner

| # | Decision | Recommended | What it unblocks |
|---|---|---|---|
| 1 | Merge #240, then #241 to #244? | Yes, in that order | Release 1 |
| 2 | Make `/kin/` a public page? | Yes, in release 1 | The lead story having a live tank |
| 3 | Make `/replicators/` and `/chase/` public? | Not yet. Replicators has no fresh-seed run; Chase awaits the owner's eye | Nothing waits on it |
| 4 | Deploy release 1? | Yes, once its gate passes | Everything after it |
| 5 | Video: watch version 5, then post, change or drop it | Watch it, then fix the claims listed below before posting | Release 2's video |
| 6 | Where to announce, and from which account | The owner's choice; drafts below | Release 2 |
| 7 | A licence for the code and data | Choose one before the paper. The repository has none, so others may read it but have no general permission to reuse it | Release 3 |
| 8 | Write the paper on Kin? | Yes, after one more experiment | Release 3 |
| 9 | Open the shared garden, and when | After release 1 has run quietly for a week | Release 4 |

### Decided on 20 December

The owner took every recommendation in the table.

| # | Decision | State |
|---|---|---|
| 1 | Merge #240 to #244 | Done, 17 December |
| 2 | `/kin/` public | Done, live since 20 December |
| 3 | `/replicators/` and `/chase/` stay private | Holds. Both answer 404 on the live site |
| 4 | Deploy release 1 | Done, 20 December, both images from `42e0c88f`. A site-only update follows with the corrected Kin wording and Kin’s own preview picture |
| 5 | Fix the video before posting | Version 6 is cut, with no new narration. It is not posted: the owner watches it first |
| 6 | Where to announce, and from which account | Open. The table recommends nothing here; it is the owner’s choice |
| 7 | Licence | MIT for code, CC BY 4.0 for writing, data and pictures. See [LICENSING.md](../LICENSING.md) |
| 8 | Paper on Kin, after one more experiment | The missing arm has been run on seeds used before. The owner looks at that tank before anything is confirmed or written |
| 9 | Open the shared garden after a quiet week | Not before 27 December, if release 1 has run quietly until then. Opening still needs its own yes |

## Where things stand

*As of 17 December. The table above is newer.*

- **Live now:** the site as of 4 December, plus [Growing an Aquarium](https://cadence.garden/growing-an-aquarium/) (16
  December). Checked on 17 December: all 36 of its files, fetched from the live site, match `deploy/aquarium.sha256`.
- **On `main`, not live:** everything merged since 4 December. One deploy publishes all of it.
- **In draft pull requests:**
  - [#241](https://github.com/clecodes/browser-life/pull/241) Kin with only the mouth free to change. The live
    aquarium story already reports this result and offers its data, so its source is owed. It contains #240.
  - [#242](https://github.com/clecodes/browser-life/pull/242) the 3D hunters on six fresh seeds, and a way to open
    the 3D tank on a chosen seed.
  - [#243](https://github.com/clecodes/browser-life/pull/243) the repair studies: no pair of edits reliably
    improved repair.
  - [#244](https://github.com/clecodes/browser-life/pull/244) Living Embroidery, development only.

## What to lead with

**A tank that started with no hunters made its own.** It is the clearest result and the easiest to watch.

| Kin, eight tanks each | Kept hunters and particle feeders for the last 100 days | Source |
|---|---|---|
| Every inherited number may change, round 10 | 7 of 8 | [round 10](emergence/rounds/10/RESULTS.md) |
| Every inherited number may change, repeated on new seeds | 5 of 8 | #241 |
| Everything but the mouth may change, both runs | 0 of 16 | both |
| Only the mouth may change | 0 of 8, though hunters came in waves in all 8 | #241 |

Use both runs whenever one is quoted: **12 of 16 tanks**, not 7 of 8 alone. "Kept" means at least ten of each on every
one of days 451 to 550, in the tank and in a copy whose mutation stopped on day 300. With the mouth locked, some tanks
briefly had a single hunter, so say that hunters never *stayed*, not that none appeared.

Say the limits in the same breath. The rules for swallowing, the mouth's range and the other inherited numbers were
ours. It made one new way of living, not an open-ended series.

Supporting results, each with its limit:

- **Fold:** a growing wall folds, and bodies divide and inherit, on fresh seeds. No selection on shape was found.
  ([note](fold-2026-12-15/NOTE.md))
- **Soft Roam pulse:** founders picked for a rhythm left more descendants than matched founders without one, when the
  signals drove the body (32 seeds, mean +0.277 per founder, 95% interval 0.099 to 0.456). Whether the timing itself
  matters is unresolved. ([protocol](../experiments/softroam/SELECTION.md))
- **Negative results worth telling:** with all the rules on, the 3D hunters and grazers coexisted in 6 of 6 fresh tanks,
  but none met the rule for repeated swings (#242). Bodies do repair, but no pair of edits reliably made them better at
  it (#243). Growing networks in the reef gained parts they depend on, but so did the drift control: 1 of 8 seeds passed
  where 7 were needed ([results](reef-growable-network-2026-11-21/RESULTS.md)).

## Release 1: bring the site up to date

One content pull request, then one full deploy.

### Content

Not in the [journal](../apps/lab/research/index.html) as of `4b04f39f`, checked by searching its text. Write a card or a dated line for each, then
its row in the [ledger](../apps/lab/src/experiments/ledger.ts):

1. Kin, both runs. This is the lead card and links to the aquarium story.
2. Soft Roam pulse. The committed file is the protocol; find or commit the results file before quoting numbers.
3. Growing an Aquarium, as a dated line.
4. The growable reef, negative.
5. Replicators, marked as seen seeds only ([readme](../experiments/replicators/README.md)).
6. The 3D hunter panel, as a new card. The in-flight page is a dated snapshot of 16 December and stays as it is.
7. The repair studies, negative.
8. Tissue, as a short negative entry.
9. Soft Roam 3D's new looks, feeding grounds and steering, as a dated line.

Copy that is out of date:

- Homepage: "as of 26 Nov 2026" and "Seven kinds of world". Recount, and check "We are on the fourth" against the ladder.
- Story: the same "Seven kinds of world" heading, and a place for Kin and Fold.
- Journal header: "4 Dec 2026", though it has an entry for 16 December.
- Sitemap: `/growing-an-aquarium/` is missing.
- Homepage link to the aquarium story: keep it, and add Kin beside it if decision 2 is yes.

### Pages this deploy makes public

| Page | Today | After release 1 |
|---|---|---|
| `/fold/`, `/fern/`, `/experiments/in-flight/` | 404 | Public and in the sitemap |
| `/reef/` | 404 | Public and linked from the experiments page, but hidden from search. Already set up this way |
| `/softroam3d/` | Public | Gains new looks, feeding grounds, whole-body steering, and the hunters and prey |
| `/kin/` | 404 | Public, if decision 2 is yes |
| `/replicators/`, `/chase/`, `/roam/`, `/embroidery/`, `/genesis/`, `/morphogen/` and the other prototypes | 404 | Still 404 |

To publish Kin: add it to the Vite inputs and the registry tests, give it a description and canonical link, remove
`noindex`, add the Caddy redirect and the sitemap line, and change its field notes from "seven of eight" to both runs.
It draws without WebGPU, so it should open almost anywhere. Check it on a phone.

Fold, Fern and Kin will share the site's one link-preview picture. Kin deserves its own before it is announced; the
others can wait.

### Gate

- [ ] #240 to #244 merged. If one is left out, remove every sentence, card and link that depends on it: #241 carries
      the second Kin run, #242 the hunter panel, #243 the repair studies.
- [ ] Full test suite, type check and browser tests pass once on the final commit, on a quiet machine. **The full suite
      has not been run since the 16 December merges.**
- [ ] The Codex fixes in #242, #243 and #244 have been re-read. They were tested, not reviewed again.
- [ ] Both image checks are green on that commit.
- [ ] Every number in the new copy has been checked against its source file.
- [ ] The owner has read the Kin card and the homepage.

### Deploy

It must be a **full deploy of both images from one commit**. The coordinator changed too: how it leases work before an
upload, how often it saves, and how its result checker is confined (#201 to #203). Follow the
[deploy guide](../deploy/README.md) and the order used in the [last full deploy](deployment-2026-10-24.md).

1. **Build both images** while the current site keeps running.
2. **Try them in a separate stage** with its own data. Run the checks below there, and have an island finish
   a segment and have it accepted. Also freeze a small discovery
   campaign at the release commit and have the new image accept a result from it. The image test on GitHub does not
   cover that, and the checker is one of the parts that changed.
3. **Write down both running image IDs** and keep the current configuration. The site and the coordinator run different
   builds, and the deploy file gives both services one shared tag. Going back therefore needs an override that names
   each image. Write it and check that it resolves before switching.
4. **Wait until no island or discovery worker is mid-task, then stop the coordinator.** That ends new work and keeps the
   backup consistent.
5. **Back up both data volumes** and read the backups back.
6. **Switch.**

Check afterwards:

- [ ] Every page in the table above answers as its last column says.
- [ ] The aquarium files still match `deploy/aquarium.sha256`, and its video plays from the middle.
- [ ] `/healthz` and `/api/public/status` answer 200; `/api/status` answers 401 without a token.
- [ ] Garden API routes still answer 404.
- [ ] An island can join and leave. Do not run a test segment here: it would enter the real queue.
- [ ] Fold, Kin and Soft Roam 3D run on a phone and on a laptop.

**Roll back** with the override from step 3. If only the site is wrong, roll back only the site. If the coordinator is
wrong, stop it first, and look at what it has written since the switch. Restoring the backup loses those writes, so do
it only if the old coordinator cannot read the newer data.

## Release 2: announce it

Only after release 1 is live, so every link and claim can be opened. One post, pointing at the aquarium story, with Kin
as the thing to open next.

**Short draft:**

> We filled an aquarium with bodies that couldn't eat each other, and let their children differ a little. In 12 of 16
> tanks, hunters arose and lasted to the end of the test, even in a copy where nothing could change any more. With the
> mouth held fixed, they never lasted. Watch one:
> https://cadence.garden/kin/

**Longer draft,** for a forum or a blog:

> We built an aquarium where every fish had a part to play. Then we tried to stop writing the parts.
>
> Growing an Aquarium follows what happened: predators that vanished, a mistake in our own ledger, and a tank that ended
> with eleven hunters and still failed our test. In a later world, Kin, no founder could swallow another. In 12 of 16
> tanks, hunters arose and lived alongside the rest for the last hundred days, in the tank and in a copy where nothing
> could change any more
> (https://cadence.garden/research/).
>
> We wrote the physics, the mouth and how far it could widen. We didn't put any hunters in. The opening tank runs live
> in your browser; the rest is recordings and daily counts you can step through:
> https://cadence.garden/growing-an-aquarium/

The aquarium story reports only the second Kin run (5 of 8), and its files are fixed by checksum, so the 12 of 16 must
link to the journal card or to Kin's own page. If decision 2 is no, the short draft drops "Watch one" and links to the
journal. Wherever 12 of 16 appears, the
page behind the link must give the full test: ten of each, every day for a hundred days, in the tank and its copy.

### The video

The 60-second cut, version 5, is not ready to post:

*Version 6, cut on 20 December, makes the cheapest fix below and shows only worlds a viewer can open from “Pick one” on.
The older points still open are the voice’s terms of use and someone watching it through.*

- Nobody has watched version 5 play through.
- It says "seven of eight tanks". The repeat gave five of eight, so on-screen text should say 12 of 16 or name the run.
- It ends on "Seven worlds. Pick one, and leave the tab open", but Roam, Chase and Replicators are among the worlds
  shown and a viewer cannot open them.
- The narration is a generated ElevenLabs voice. Check that its terms cover public use. Any changed line is a new paid call.
- The hunt shot predates the drawing fixes in #240.
- It is not in version control. Back it up before editing.

**Cheapest fix:** cut the voice line that says "seven of eight", put "12 of 16 tanks" on screen, and end on "Cadence
Garden" over worlds people can open. That needs an edit but no new narration.

## Release 3: a paper on Kin

**Question:** what has to be free to change before a population makes a predator and keeps it?

An earlier proposal centred the paper on mutation wearing predators away. I recommend against leading with that: the
first run kept them in 6 of 8 tanks once mutation stopped, but its follow-up managed 4 of 8, one short of the five
its own plan required. Kin's control held at 0 of 16 across two runs.

Before writing:

1. **Run the missing arm:** the mouth and the dividing size free, everything else held. The
   [next-steps note](emergence/NEXT.md) and #241 both point to dividing size as the likely second number.
2. **Raise the top of the mouth's range**, to learn whether hunters depend on where we put the limit.
3. **Freeze a confirmation** with more seeds than eight and the pass rule fixed first. Choose the number of seeds from
   the 12 of 16 rate.
4. **Vary the cut-offs** (ten bodies, a fifth of the diet, a hundred days) to show the result does not hang on them.
5. **Search the literature** on evolved predation in digital life. No claim of novelty until this is done.
6. Prepare a public archive: code at a fixed commit, data, checksums, and a command that rebuilds every table. This
   needs the licence from decision 7.

Stop and publish a journal entry instead if the confirmation misses its own bar. Choose a venue and check its dates and
its rules on AI-assisted work only after step 3.

Two other ideas from the same proposal can wait: a searchable field guide, which the journal and ledger mostly cover,
and an essay on how the AI research was done.

## Release 4: open the shared garden

[#60](https://github.com/clecodes/browser-life/pull/60) holds the opening copy, and the
[opening checklist](garden-opening-2026-10-18.md) holds the steps. Four things changed since it was written:

- **Its physics check no longer passes.** It asks for no change in the physics since `ba2741e`, and there have been
  several. `RULE_VERSION` is still 1 and no pinned result was removed, so the old worlds should run the same. Rerun the founding seed and compare it
  before relying on the old evidence.
- **The page is already public**, but the proxy still blocks every garden route. Opening means removing that block and
  turning garden scheduling on in the deploy file.
- **Its proxy setting is out of date.** It trusts every private address. The deploy guide now requires the exact
  address of the proxy in front, and nothing wider.
- **#60 conflicts with `main`** and needs a refresh.

Order:

1. Refresh the checklist and #60.
2. Set the proxy addresses, add the island token to the deploy file, remove the proxy block and turn scheduling on.
   Deploy, as its own release.
3. Rerun the founding seed on the deployed commit and compare it with the old evidence. Then dry-run the founding, read
   what it prints, and found the garden.
4. Start two keeper islands and check the first day.
5. Check from a second network that visitors are counted separately and cannot fake an address.
6. After day 2 is verified, merge #60 and deploy the opening copy.
7. Announce.

A verified day cannot be undone, so this release gets its own week.

## Order and dependencies

```
merge #240–#244 → content PR → test gate → deploy 1 → announce → (video when fixed)
                                              └→ one quiet week → garden refresh → deploy 2 → day 2 verified → deploy 3 → open
missing Kin arms → confirmation → licence and archive → paper
```

The paper's experiments need no deploy and can start now.
