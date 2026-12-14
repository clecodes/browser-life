export const meta = {
  name: 'engine-search',
  description: 'One generation of the search for new engines of complexity: read what was tried, measure the world, three-model council, novelty sift, cheap watched probes, skeptics, a one-screen page of what to watch',
  whenToUse: 'The outer loop of the browser-life work. Run once per generation; the owner watches the result and their verdicts go into the next run. Args: { wt: "<absolute worktree of the world>", date: "YYYY-MM-DD", wish?: "<the owner\'s words, verbatim>", scope?: "in-world" | "new-world" | "both", verdicts?: [{ id, verdict: "interesting" | "dull" | "unsure", words? }], probes?: 3, tag?: "a", archive?: "<path>", memory?: "<path>", codexModel?: "gpt-6.2-sol", plan?: true }. plan: true starts no agents and returns what would run. It never builds into the kernel, never commits and never pushes: a probe the owner likes goes to a separate plan/implement/review workflow.',
  phases: [
    { title: 'Atlas', detail: 'what was tried, what the owner said, where the ladder stands' },
    { title: 'Diagnose', detail: 'measure the world as it is now, write the council brief' },
    { title: 'Council', detail: 'Codex Sol, Opus and agy, one brief, three lenses, read-only' },
    { title: 'Sift', detail: 'drop repeats of the archive and dial-turning, pick across families' },
    { title: 'Probe', detail: 'one scratch look per pick, ending in frames' },
    { title: 'Skeptic', detail: 'try to refute each look' },
    { title: 'Record', detail: 'what to watch, on one screen; append the archive' },
  ],
}

// ---- arguments -------------------------------------------------------------------------------------------------------
const A = args || {}
const bad = []
if (typeof A.wt !== 'string' || !A.wt.startsWith('/')) bad.push('wt: absolute path of the worktree that holds the world')
if (typeof A.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(A.date)) bad.push('date: "YYYY-MM-DD" (scripts cannot read the clock)')
const SCOPES = ['in-world', 'new-world', 'both']
const SCOPE = A.scope || 'in-world'
if (!SCOPES.includes(SCOPE)) bad.push(`scope: one of ${SCOPES.join(', ')}`)
const K = A.probes === undefined ? 3 : A.probes
if (!Number.isInteger(K) || K < 1 || K > 8) bad.push('probes: a whole number from 1 to 8')
const VERDICTS = A.verdicts === undefined ? [] : A.verdicts
if (!Array.isArray(VERDICTS) || VERDICTS.some((v) => !v || typeof v.id !== 'string' || !['interesting', 'dull', 'unsure'].includes(v.verdict)))
  bad.push('verdicts: [{ id, verdict: "interesting" | "dull" | "unsure", words? }]')
const TAG = A.tag || 'a'
if (!/^[a-z0-9-]{1,16}$/.test(TAG)) bad.push('tag: lower-case letters, digits and dashes')
if (bad.length) throw new Error(`engine-search: pass args with\n- ${bad.join('\n- ')}`)

const WT = A.wt.replace(/\/+$/, '')
const WISH = typeof A.wish === 'string' && A.wish.trim() ? A.wish.trim() : ''
const REC = `${WT}/runs/engine-search/${A.date}-${TAG}`
// One archive for every world and worktree, outside any checkout, so generation numbers and ids never restart.
const ARCHIVE = A.archive || '/Users/nicholas/.claude/projects/-Users-nicholas-develop-browser-life/engine-search/archive.jsonl'
const MEMORY = A.memory || '/Users/nicholas/.claude/projects/-Users-nicholas-develop-browser-life/memory'
const CODEX = A.codexModel || 'gpt-6.2-sol'

if (A.plan === true) {
  return {
    plan: true,
    agents: 1 + 1 + 3 + 1 + 2 * K + 1,
    stages: [
      'Atlas: 1 agent reads the archive, the memory directory and the world\'s notes; records the verdicts passed in',
      'Diagnose: 1 agent measures the world as it stands, proves one shared headless picture writer, and writes the council brief',
      `Council: 3 agents (Codex ${CODEX} High relay, Opus, agy Neon relay), each returns candidates`,
      'Sift: 1 agent drops repeats and dial-turning, picks across families',
      `Probe: ${K} agents, one scratch look each, ending in frames`,
      `Skeptic: ${K} agents, one per look`,
      'Record: 1 agent writes WATCH.md and gallery.html and appends the archive',
    ],
    world: WT, scope: SCOPE, wish: WISH || '(none: the lowest missing rung is the wish)', verdicts: VERDICTS.length,
    records: REC, archive: ARCHIVE, memory: MEMORY,
  }
}

// ---- shared text -----------------------------------------------------------------------------------------------------
const RULES = `
HARD RULES. The world's checkout is ${WT}. Never run git commit, push, merge, stash, checkout or reset of files, never run any jj command, never open or edit a pull request, never deploy, never touch another checkout. No paid compute (no cloud machines, no paid API calls). Do not spawn subagents. Write new files only under ${REC}/ (create it) unless your task names another path; tracked files in the checkout stay exactly as they are, so a new rule is tried by a scratch script that imports the reference code and patches or wraps it at run time, or by a copy of it inside ${REC}/, never by editing the kernel.
Node 24 for pnpm, vitest and tsc: prefix PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH . Any top-level deno run takes --no-lock. The machine is shared: keep runs short, and if a command times out for load say so instead of retrying for ever.
What we are looking for, in the owner's words from earlier: creatures you can watch that reproduce and evolve on their own into things nobody scripted, in worlds that can run for a long time. The owner's eye decides what is interesting; a number crossing a line does not.`

const SCOPE_TEXT = {
  'in-world': `SCOPE in-world: every candidate is a rule, a pressure or an environment for the world in ${WT}, aimed at its lowest missing rung. No new worlds.`,
  'new-world': `SCOPE new-world: candidates may be whole new substrates (a different kind of matter, body, heredity or space). A probe of one is a single-file integer toy written from scratch under the records directory, with exact conservation and its own small picture writer. Say what it keeps from the worlds that worked and which earlier dead end it avoids.`,
  both: `SCOPE both: candidates may be rules for the world in ${WT} or whole new substrates; mark each. A probe of a new substrate is a single-file integer toy written from scratch under the records directory, with exact conservation and its own small picture writer.`,
}[SCOPE]

const CANDIDATE = { type: 'object', properties: {
  name: { type: 'string', description: 'three to six plain words' },
  family: { type: 'string', description: 'the kind of engine in two or three words, for example "moving food", "body-level sensing", "heritable development", "parasites", "niche construction"' },
  kind: { type: 'string', enum: ['existing-dial', 'new-rule', 'new-world'] },
  engine: { type: 'string', description: 'the rule in one paragraph: integer, local, order-independent, conserving; exact enough to prototype' },
  whyItCompounds: { type: 'string', description: 'why this keeps producing new things instead of settling: what the feedback loop is' },
  bestCase: { type: 'string', description: 'one sentence: "If this works completely, you will see ___". Something visible, not a number.' },
  rung: { type: 'string', description: 'which rung of the ladder it serves' },
  probe: { type: 'string', description: 'the cheapest look that would show it or kill it: world, size, steps, seeds already used, what gets drawn' },
  risk: { type: 'string' },
  nearestTried: { type: 'string', description: 'the closest thing in the atlas and what is different this time, or "nothing close"' },
  descendsFrom: { type: 'string', description: 'id or name of an entry the owner called interesting, if this is bred from one; else empty' },
}, required: ['name', 'family', 'kind', 'engine', 'whyItCompounds', 'bestCase', 'rung', 'probe', 'risk', 'nearestTried'] }
const COUNCIL_OUT = { type: 'object', properties: {
  ran: { type: 'boolean', description: 'false if the outside model failed; then candidates is empty and missing holds the error text' },
  missing: { type: 'string', description: 'the member\'s plain answer to "what is the absent ingredient", one or two paragraphs' },
  wrong: { type: 'string', description: 'where the member thinks the brief reads the world wrongly' },
  candidates: { type: 'array', items: CANDIDATE },
}, required: ['ran', 'missing', 'candidates'] }

// ---- Atlas -----------------------------------------------------------------------------------------------------------
phase('Atlas')
const atlas = await agent(`${RULES}

You are the keeper of the atlas for a long search: generation after generation, we look for new "engines of complexity" in simulated life, try the most promising cheaply, show the owner, and breed from what they liked. Your job is to say truthfully where the search stands. Read, do not run simulations.

Read, in this order:
1. The archive ${ARCHIVE} if it exists (one JSON object per line: every candidate ever proposed, sifted out, probed, and the owner's verdicts). If it does not exist this is generation 1.
2. ${MEMORY}/MEMORY.md, then ${MEMORY}/bigger-bets-posture.md in full (the destination, the ladder and five working rules the owner confirmed), then the memory files for the lines that tried a mechanism or a world (roam, soft roam, softroam3d-*, droplet genes, vesicle, bodies, mycelium, program soup, reef, evolution game, ownership, wild breeder). These notes can be days old: where one names a file, check it exists before relying on it.
3. In ${WT}: the newest contract and note documents for the world under docs/, the newest records directories under runs/ (briefs, council answers, probe logs), and git log --oneline -30.

${VERDICTS.length ? `The owner has watched the last generation. Their verdicts, to record against the matching archive entries by appending one line each of the form {"type":"verdict","date":"${A.date}","id":...,"verdict":...,"words":...} to ${ARCHIVE} (append only; never rewrite a line):\n${JSON.stringify(VERDICTS, null, 2)}` : 'No new verdicts from the owner were passed in. Do not invent any.'}

Then write ${REC}/atlas.md (plain prose and short tables, for other agents and the owner) holding:
- The world in one breath: its rules, what a body is, what is heritable, and the files (reference kernel, GPU twin, page, probe and picture scripts).
- The ladder: each rung, whether this world has it, on which seeds, and how sure that is. Name the lowest missing rung.
- Everything tried, grouped by family of mechanism: one line each with what happened and why it failed or held, and the line's own words where the owner judged it. This is the list new ideas must not repeat. Include other worlds' dead ends, not only this one's.
- What the owner called interesting, in their words, and what they called static or dull.
- How to take a cheap look here: the exact commands that found, step and draw this world headless (CPU reference, GPU twin for fast-forward, the look or probe scripts, how frames or a movie get written), which seeds have already been used, and how long a typical look takes on this machine. If a step is not possible headless, say so.
- Tripwires, each as tripped or clear with the evidence: two results in a row that were statistics rather than something visible; a follow-up of a follow-up; a week with nothing new to watch; a probe that ran past its day.

Return the same content condensed into the schema.`, {
  label: 'atlas', phase: 'Atlas',
  schema: { type: 'object', properties: {
    generation: { type: 'integer', description: '1 if the archive did not exist, else one more than the highest generation in it' },
    world: { type: 'string' },
    lowestMissingRung: { type: 'string' },
    tried: { type: 'array', items: { type: 'object', properties: {
      name: { type: 'string' }, family: { type: 'string' }, outcome: { type: 'string' } }, required: ['name', 'family', 'outcome'] } },
    liked: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, name: { type: 'string' }, words: { type: 'string' } }, required: ['name', 'words'] } },
    howToLook: { type: 'string' },
    seenSeeds: { type: 'string' },
    tripwires: { type: 'array', items: { type: 'object', properties: {
      wire: { type: 'string' }, tripped: { type: 'boolean' }, evidence: { type: 'string' } }, required: ['wire', 'tripped', 'evidence'] } },
  }, required: ['generation', 'world', 'lowestMissingRung', 'tried', 'liked', 'howToLook', 'seenSeeds', 'tripwires'] },
})
if (!atlas) throw new Error('engine-search: the atlas agent returned nothing; nothing downstream can be trusted without it')
const GEN = atlas.generation
const tripped = atlas.tripwires.filter((t) => t.tripped)
log(`generation ${GEN}: ${atlas.tried.length} things already tried, ${atlas.liked.length} the owner liked${tripped.length ? `; TRIPWIRES: ${tripped.map((t) => t.wire).join('; ')}` : ''}`)
const WISH_TEXT = WISH
  ? `The owner's wish for this generation, in their words: "${WISH}"`
  : `The owner gave no wish for this generation, so the wish is the lowest missing rung: ${atlas.lowestMissingRung}`

// ---- Diagnose --------------------------------------------------------------------------------------------------------
phase('Diagnose')
const brief = await agent(`${RULES}

Read ${REC}/atlas.md first. ${WISH_TEXT}

You are the diagnostician. Before anyone proposes anything, find out by measurement what this world actually does now and why it falls short of the wish. Take one or two short looks with the commands in the atlas's "how to take a cheap look" section, on seeds already used (${atlas.seenSeeds}); write scratch scripts under ${REC}/diagnose/ if the existing ones do not print what you need (budgets per class of body, who is related to whom, what changes after the first few thousand steps, whether anything moves). About thirty minutes of machine time at most. Look at a few drawn frames yourself.

Then write the council brief to ${REC}/brief.md, modelled on the newest council brief you can find under ${WT}/runs/ (if there is one): the owner's wish verbatim; the world and its files; a constraints paragraph (exact integer arithmetic, local reads, order-independent, matter conserved, cheap at the world's cell count, bit-equal CPU and GPU twins if it is ever built in); what you measured today, as a small table plus numbered findings, each marked measured or guessed; what was tried before and failed (from the atlas, one line each); what nobody has looked at; and what the owner liked. State plainly which of your readings you are least sure of. No recommendation: the council has not spoken yet. Keep it under about 900 words.

ONE SHARED PICTURE WRITER, before the brief. Every later look must end in drawn frames, and several agents will each take one, so they need one way to draw this world headless. If the atlas names a working script that writes frames of this world from a state, prove it with one frame and use it. If there is none, write ${REC}/draw.ts: it takes a world state (or a config, seed and step count) and writes PNG frames, using the checkout's own PNG encoder if it has one (look under tools/lib and experiments), drawing what a watcher needs to tell bodies apart: position, which body a cell belongs to, family or lineage by colour, food faintly. For a world with depth, a projection is enough. Prove it on today's world with three frames across a short run and open them with the Read tool. Then write ${REC}/DRAW.md: the exact commands to draw a state and to make a movie from frames with ffmpeg, what each colour means, and its limits. Simple and working beats pretty.

Return the full text of the brief.`, { label: 'diagnose', phase: 'Diagnose' })
if (!brief) throw new Error('engine-search: the diagnosis produced no brief')

// ---- Council ---------------------------------------------------------------------------------------------------------
phase('Council')
const LENSES = {
  codex: 'MECHANISM. You think like a physicist of this kernel. What local rule, exact in integers and order-independent, would create a feedback loop that does not settle? Look for places where the rules make every strategy pay the same, where one quantity limits everything, or where a body has nothing to be besides bigger. Each candidate must be implementable bit-equal on a CPU reference and a WGSL twin.',
  opus: 'EVOLUTION AND ECOLOGY. You think like a naturalist. What makes the best strategy keep changing: other creatures as the environment, niches made by the creatures themselves, parasites, weather and geography, development, division of labour, heredity that can invent rather than pick from a list we wrote? Draw on what nature and the artificial-life literature actually found to work, and say which earlier dead end in the atlas each idea avoids.',
  agy: 'THE EYE. You think like someone watching this in a browser for ten minutes. What would make a person lean in: bodies that visibly differ from their ancestors and from the last run, chases, cycles, things that build and collapse? Propose engines whose effect is unmistakable on screen, and say what the picture must draw for it to be seen.',
}
const ask = (lens) => `You are one of three independent council members (different models, same brief, different lenses). READ-ONLY: do not edit, create or commit any file; no GPU runs and no long simulations. Short CPU-only checks printed to stdout are fine, not required.

Read ${REC}/brief.md and ${REC}/atlas.md, then whatever code and notes in ${WT} they point to that your lens needs.

${WISH_TEXT}
${SCOPE_TEXT}
YOUR LENS: ${lens}

Answer:
A. What is missing: one or two candid paragraphs, specific to these rules and numbers, not general talk about artificial life.
B. Where the brief is wrong, if it is.
C. Four to six candidate engines of complexity. For each: a name; its family; whether it is an existing dial, a new rule or a new world; the rule in one exact paragraph; why it compounds (the feedback loop that keeps making new things); its best case as one sentence "If this works completely, you will see ___" where the blank is something visible and NOT a number on a dial we wrote; the rung it serves; the cheapest look that would show it or kill it; the main risk; and the nearest thing already tried in the atlas with what differs this time.
${atlas.liked.length ? `The owner watched earlier generations and called these interesting: ${atlas.liked.map((l) => `${l.id ? l.id + ' ' : ''}"${l.name}" (${l.words})`).join('; ')}. At least one of your candidates must be bred from one of them: a variation, a cross of two, or what it makes possible next. Say which.` : ''}
At least one candidate must come from a field none of the tried lines drew on. Do not propose anything the atlas lists as tried unless you name the specific difference that would change the outcome. Plain language: a curious non-specialist owner will read it. Under about 1,300 words.`
const relayNote = 'Then return the answer in the schema, faithfully: copy its part A into missing, part B into wrong, and each of its candidates into candidates without adding, dropping or improving any; a field the answer left out is the empty string. Set ran to true only if the model ran to completion with a non-empty answer; otherwise ran false, no candidates, and the error text in missing. Do not edit any file in the checkout.'
const council = await parallel([
  () => agent(`You run one outside model and relay its answer. Write this prompt verbatim to ${REC}/council/codex-prompt.md:
---
${ask(LENSES.codex)}
---
Run exactly (allow up to 25 minutes; long timeout, no backgrounding, no polling with sleeps):
codex exec -m ${CODEX} -c model_reasoning_effort=high -s read-only -C ${WT} -o ${REC}/council/codex.txt - < ${REC}/council/codex-prompt.md > ${REC}/council/codex.log 2>&1
If the model id is refused, retry once with -m gpt-6.1-sol and note that at the start of missing. Read ${REC}/council/codex.txt. ${relayNote}`,
    { label: `council:codex-${CODEX}-high`, phase: 'Council', schema: COUNCIL_OUT, effort: 'low' }),
  () => agent(`${ask(LENSES.opus)}\n\nReturn your answer in the schema (ran is true).`, { label: 'council:opus', phase: 'Council', schema: COUNCIL_OUT, model: 'opus' }),
  () => agent(`You run one outside model and relay its answer. Write this prompt verbatim to ${REC}/council/agy-prompt.md:
---
${ask(LENSES.agy)}
---
Run from ${WT} (allow up to 25 minutes):
agy --model gemini-4-neon-medium --sandbox --add-dir ${REC} --print-timeout 1200s -p "$(cat ${REC}/council/agy-prompt.md)" > ${REC}/council/agy.txt 2>&1
If it fails, do not substitute another model. Check with git -C ${WT} status --short that it changed no tracked file; if it did, say exactly which at the start of missing and leave the repair to the owner. Read ${REC}/council/agy.txt. ${relayNote}`,
    { label: 'council:agy-neon', phase: 'Council', schema: COUNCIL_OUT, effort: 'low' }),
])
const MEMBERS = ['codex', 'opus', 'agy']
const seated = council.map((c, i) => (c && c.ran ? { member: MEMBERS[i], ...c } : null))
const absent = MEMBERS.filter((_, i) => !seated[i])
if (absent.length) log(`council members that did not answer: ${absent.join(', ')} (their lens is missing from this generation)`)
const candidates = seated.filter(Boolean).flatMap((c) => c.candidates.map((x, i) => ({ id: `g${GEN}-${c.member}-${i + 1}`, member: c.member, ...x })))
log(`council: ${candidates.length} candidates from ${3 - absent.length} members`)
if (!candidates.length) throw new Error('engine-search: no council member returned a candidate')

// ---- Sift ------------------------------------------------------------------------------------------------------------
// A barrier on purpose: repeats can only be seen with every candidate and the whole atlas side by side.
phase('Sift')
const sift = await agent(`${RULES}

You are the sifter. You FILTER, you do not judge what is interesting: that is the owner's eye, later. Read ${REC}/atlas.md and ${REC}/brief.md. ${WISH_TEXT}
${SCOPE_TEXT}

The council's candidates:
${JSON.stringify(candidates, null, 2)}

Drop a candidate, with the reason, when any of these holds:
- REPEAT: it is the same engine as something the atlas lists as tried, with no stated difference that would change the outcome (name the atlas entry), or the same as another candidate (keep the better-specified one and say which).
- DIAL: its best case is a number moving on a dial we wrote, or the effect is chosen from a list we wrote, rather than something the creatures come to do.
- NOT VISIBLE: its best case could be true with nothing different on the screen.
- NOT LOOKABLE: no look within about 45 minutes of machine time, without editing tracked files, could show it or kill it. Check this against the code, not the candidate's word.
- OUT OF SCOPE for this run's scope.
- NOT EXACT: it cannot be made integer, local, order-independent and conserving.

From what remains pick at most ${K} to probe, each from a DIFFERENT family, preferring in this order: furthest from anything in the atlas; bred from something the owner liked (take at most one such, if any survive); cheapest decisive look. For each pick write the probe plan concretely: world and size, steps, seeds (already-used seeds only: ${atlas.seenSeeds}), how the rule is tried without editing tracked files, the control to run beside it, what gets drawn, and the one thing that would show the rule never acted.
Every candidate id appears exactly once, in picks or in drops.`, {
  label: 'sift', phase: 'Sift',
  schema: { type: 'object', properties: {
    picks: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, why: { type: 'string' }, probePlan: { type: 'string' } }, required: ['id', 'why', 'probePlan'] } },
    drops: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, rule: { type: 'string', enum: ['REPEAT', 'DIAL', 'NOT VISIBLE', 'NOT LOOKABLE', 'OUT OF SCOPE', 'NOT EXACT', 'NOT PICKED'] }, reason: { type: 'string' } }, required: ['id', 'rule', 'reason'] } },
  }, required: ['picks', 'drops'] },
})
if (!sift) throw new Error('engine-search: the sift returned nothing')
const byId = new Map(candidates.map((c) => [c.id, c]))
const seenFamily = new Set()
const picks = []
for (const p of sift.picks) {
  const c = byId.get(p.id)
  if (!c || picks.length >= K || seenFamily.has(c.family.toLowerCase())) continue
  seenFamily.add(c.family.toLowerCase())
  picks.push({ ...c, why: p.why, probePlan: p.probePlan })
}
const pickedIds = new Set(picks.map((p) => p.id))
const unpicked = candidates.filter((c) => !pickedIds.has(c.id))
log(`sift: ${picks.length} to probe (${picks.map((p) => p.name).join('; ') || 'none'}); ${unpicked.length} set aside`)

// ---- Probe, then Skeptic, each pick on its own track -------------------------------------------------------------------
const PROBE_OUT = { type: 'object', properties: {
  ran: { type: 'boolean' },
  built: { type: 'string', description: 'what the scratch code does and the exact commands that ran it' },
  acted: { type: 'string', description: 'the evidence that the rule actually did something (counts of events, matter moved), or that it never did' },
  seen: { type: 'string', description: 'what the frames show, in plain words, including what did NOT appear' },
  versusControl: { type: 'string' },
  frames: { type: 'array', items: { type: 'string' }, description: 'absolute paths of the images you wrote and looked at' },
  movie: { type: 'string', description: 'absolute path, or empty' },
  numbers: { type: 'string' },
  surprise: { type: 'string', description: 'anything nobody asked for that showed up; empty if none' },
  reading: { type: 'string', enum: ['something to watch', 'a hint', 'static', 'never acted', 'broke'] },
}, required: ['ran', 'built', 'acted', 'seen', 'frames', 'numbers', 'reading'] }
const SKEPTIC_OUT = { type: 'object', properties: {
  holds: { type: 'boolean', description: 'true only if you tried to break the reading and could not' },
  objections: { type: 'array', items: { type: 'string' } },
  reading: { type: 'string', enum: ['something to watch', 'a hint', 'static', 'never acted', 'broke', 'artefact'] },
  watchFor: { type: 'string', description: 'what the owner should look for, and what would mean it is nothing' },
}, required: ['holds', 'objections', 'reading', 'watchFor'] }

const looks = (await pipeline(picks,
  (p) => agent(`${RULES}

Read ${REC}/atlas.md (its "how to take a cheap look" section has the commands) and ${REC}/brief.md.

You take ONE look at ONE idea. This is exploring, not a study: seeds already used, a paragraph of intent, no frozen plan, no thresholds, no sweep. Work only in ${REC}/probe-${p.id}/.

THE IDEA (${p.id}, from the council's ${p.member} member): ${p.name}
Engine: ${p.engine}
Why it should compound: ${p.whyItCompounds}
Best case: ${p.bestCase}
Risk: ${p.risk}
THE PLAN FROM THE SIFT: ${p.probePlan}

Do this:
1. Write the scratch code. Matter must be conserved exactly (assert the total every so often) and every new piece of arithmetic stays integer and independent of slot order. Count how often the new rule fires.
2. Run it and a control without the rule, same seed, same length. About 45 minutes of machine time in all; if it has not shown by then, stop and report what you have. Do not tune until it looks good: at most two changes of numbers, each stated.
3. DRAW IT. Write frames (PNG) across the run for the rule and the control with the shared picture writer described in ${REC}/DRAW.md (copy and extend it in your own directory if the idea needs something new drawn; a from-scratch toy world brings its own small writer), and a short movie with ffmpeg. A look that ends in a table and no picture has failed. Open the frames with the Read tool and look at them yourself before you describe them.
4. Say what you saw in plain words, including what did not appear and anything nobody asked for. If the rule never fired, the reading is "never acted", whatever the numbers say.
Write ${REC}/probe-${p.id}/NOTE.md with the same content, then return the schema.`, { label: `probe:${p.id}`, phase: 'Probe', schema: PROBE_OUT }),
  (r, p) => {
    if (!r || r.ran !== true) return { id: p.id, probe: null, skeptic: null }
    return agent(`${RULES}
Read-only for you: write nothing except, if you need them, scratch files under ${REC}/probe-${p.id}/skeptic/.

A look was taken at an idea and reported as below. Your job is to REFUTE the report. If you are unsure, it does not hold.

THE IDEA (${p.id}): ${p.name}. Best case promised: ${p.bestCase}
THE REPORT:
${JSON.stringify(r, null, 2)}

Check, in ${REC}/probe-${p.id}/:
- Open every frame with the Read tool. Does the picture show what the words say, or would you describe both rule and control the same way?
- Read the scratch code. Does the rule act as the idea says? Can matter leak, can slot order or evaluation order favour someone, does the control really differ only by the rule?
- Is the effect just a dial moving (more cells, bigger bodies) with nothing the creatures came to do? Is it one founder family winning and then a steady soup? Does anything still change in the last third of the run?
- Was it tuned until it looked good? Is it one seed?
- Rerun a short piece yourself if that settles a doubt (a few minutes at most).
Then say what the owner should look for when they watch, and what they would see if it is nothing.`, { label: `skeptic:${p.id}`, phase: 'Skeptic', schema: SKEPTIC_OUT })
      .then((s) => ({ id: p.id, probe: r, skeptic: s }))
  },
)).map((x, i) => x || { id: picks[i].id, probe: null, skeptic: null })
const lost = looks.filter((l) => !l.probe).map((l) => l.id)
if (lost.length) log(`looks that returned nothing: ${lost.join(', ')} (recorded as not run, not as failures of the idea)`)

// ---- Record ----------------------------------------------------------------------------------------------------------
phase('Record')
const entries = [
  ...picks.map((p) => {
    const l = looks.find((x) => x.id === p.id)
    return { type: 'candidate', gen: GEN, date: A.date, id: p.id, member: p.member, name: p.name, family: p.family, kind: p.kind, rung: p.rung,
      engine: p.engine, bestCase: p.bestCase, status: l && l.probe ? 'probed' : 'probe-not-run',
      reading: l && l.probe ? l.probe.reading : '', skeptic: l && l.skeptic ? l.skeptic.reading : '', holds: !!(l && l.skeptic && l.skeptic.holds),
      records: `${REC}/probe-${p.id}`, ownerVerdict: '' }
  }),
  ...unpicked.map((c) => {
    const d = sift.drops.find((x) => x.id === c.id)
    return { type: 'candidate', gen: GEN, date: A.date, id: c.id, member: c.member, name: c.name, family: c.family, kind: c.kind, rung: c.rung,
      engine: c.engine, bestCase: c.bestCase, status: 'set-aside', rule: d ? d.rule : 'NOT PICKED', reason: d ? d.reason : 'over the probe count or a second pick from one family' }
  }),
]
const record = await agent(`${RULES}
Besides ${REC}/ you may also append to ${ARCHIVE} (create the directory and file if missing; append only, never rewrite a line).

You close generation ${GEN} of the engine search. ${WISH_TEXT}

1. Append these lines to ${ARCHIVE}, one JSON object per line, exactly as given (first a line {"type":"generation","gen":${GEN},"date":"${A.date}","world":"${WT}","scope":"${SCOPE}","wish":${JSON.stringify(WISH)},"records":"${REC}"}):
${entries.map((e) => JSON.stringify(e)).join('\n')}

2. Write ${REC}/WATCH.md: ONE screen for the owner, plain words, no jargon. For each look, best first by your honest reading: its id and name, the promise (its best case), what was actually seen, what the skeptic said, the frames or movie to open (absolute paths), and what to look for. Then one line each for the ideas set aside and why. Then the tripwires. Do not call anything interesting; say what is there and let the owner decide. If nothing is worth their time, say so plainly.

3. Write ${REC}/gallery.html: one self-contained page (inline CSS, light and dark by prefers-color-scheme, images by relative path, a video tag where there is a movie) with, for each look, rule beside control frames in step order, the promise, what was seen, the skeptic's objections, and the id to quote back. Check every image path exists.

THE LOOKS:
${JSON.stringify(looks.map((l) => ({ ...l, idea: picks.find((p) => p.id === l.id) })), null, 2)}
SET ASIDE:
${JSON.stringify(unpicked.map((c) => ({ id: c.id, name: c.name, why: (sift.drops.find((d) => d.id === c.id) || {}).reason || 'not picked' })), null, 2)}
TRIPWIRES FROM THE ATLAS:
${JSON.stringify(atlas.tripwires, null, 2)}
A new tripwire to judge yourself: were this generation's results statistics rather than something visible?

Return the schema; oneScreen is the text of WATCH.md.`, {
  label: 'record', phase: 'Record',
  schema: { type: 'object', properties: {
    oneScreen: { type: 'string' }, watch: { type: 'string' }, gallery: { type: 'string' },
    archiveLinesAppended: { type: 'integer' },
    tripwires: { type: 'array', items: { type: 'string' }, description: 'only the tripped ones, each with its evidence' },
  }, required: ['oneScreen', 'watch', 'gallery', 'archiveLinesAppended', 'tripwires'] },
})

return {
  generation: GEN, world: WT, scope: SCOPE, wish: WISH, records: REC, archive: ARCHIVE,
  oneScreen: record ? record.oneScreen : '(the record agent returned nothing: read the looks below and append the entries by hand)',
  watch: record ? record.watch : '', gallery: record ? record.gallery : '',
  tripwires: record ? record.tripwires : tripped.map((t) => `${t.wire}: ${t.evidence}`),
  councilAbsent: absent,
  missing: seated.filter(Boolean).map((c) => ({ member: c.member, missing: c.missing, wrong: c.wrong || '' })),
  looks: looks.map((l) => ({ id: l.id, name: (byId.get(l.id) || {}).name, reading: l.probe ? l.probe.reading : 'not run', skeptic: l.skeptic ? l.skeptic.reading : '', holds: !!(l.skeptic && l.skeptic.holds), frames: l.probe ? l.probe.frames : [] })),
  setAside: unpicked.map((c) => ({ id: c.id, name: c.name })),
  entries: record ? undefined : entries,
  next: `After the owner has watched: run again with verdicts: [{ id, verdict: "interesting" | "dull" | "unsure", words }] and a new date or tag. Anything they call interesting goes to a separate plan/implement/review workflow for the kernel, the GPU twin and a page control; confirmation on unseen seeds comes only after that.`,
}
