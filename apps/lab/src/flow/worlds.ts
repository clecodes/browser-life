// The worlds drawn on /how-it-works/: the words beside each diagram. The diagram and its arithmetic are the Sluice model
// of the same name in models/; apps/lab/test/flow.test.ts holds the two together (every circle and arrow has words, every
// constant that claims to come from the code does, and every "try" does what its line says).
import type { Quantity, View } from "../vendor/sluice/sluice.mjs";

export type FlowId = "jar" | "soup" | "mycelium" | "bodies" | "vesicle" | "droplets" | "softroam" | "softroam3d";

/** Food, living matter, structure, waste, or matter out of play. */
export type Tone = "food" | "life" | "wall" | "waste" | "store";

export interface Try {
  label: string;
  params: Record<string, number>;
  /** What happens, in the sketch. */
  say: string;
  /** The same claim for the test: the sketch after `steps`, beside the sketch as it stands, and the most each circle held on the way. */
  steps: number;
  holds: (changed: Record<string, number>, usual: Record<string, number>, most: Record<string, number>) => boolean;
}

export interface FlowWorld {
  id: FlowId;
  /** The page of the real world. */
  path: string;
  name: string;
  /** The rule in one breath. */
  gist: string;
  /** What to follow with your eye. */
  read: string;
  /** Sliders, by parameter id. A label that ends in "(guess)" is marked as ours. */
  sliders: string[];
  tries: Try[];
  /** Steps of the sketch for each second on screen. */
  pace: number;
  /** What the real world has and the drawing does not. */
  missing: string[];
  /** Words for every circle and arrow, by the id Sluice gives it. */
  notes: Record<string, string>;
  /** The colour of each circle that holds matter, by what it is: the jar's four pools mean the same thing in every world. */
  tones: Record<string, Tone>;
  /** Where the real rules are, from the top of the repository. */
  code: string;
}

export const quantity = (q: Quantity | undefined): number => (q === "inf" ? Infinity : q === "-inf" ? -Infinity : q ?? 0);
export const values = (v: View): Record<string, number> => Object.fromEntries(Object.entries(v.nodes).map(([k, n]) => [k, quantity(n.value)]));

export const FLOW_WORLDS: FlowWorld[] = [
  {
    id: "jar", path: "/lab/", name: "The jar", code: "docs/rules.md",
    tones: { Nutrient: "food", Life: "life", Membrane: "wall", Waste: "waste" },
    gist: "Four kinds of matter turn into each other, round and round. Light pays for it, and heat is what is left.",
    read: "Follow one unit of matter: it is eaten, built into something alive, worn out, and recycled. It never leaves. Energy does the opposite: it comes in as light, goes out as heat, and never goes round.",
    sliders: ["light", "effort"], pace: 200,
    tries: [
      { label: "Put the light out", params: { light: 0 }, steps: 5000,
        say: "For a short while saved energy still builds a little. Then living matter wears down to waste, and the jar goes quiet with almost all its matter lying unused.",
        holds: (c, u, most) => c.Life < 0.01 && u.Life > 5 && c.Nutrient > 25 && most.Membrane > 0.5 && most.Membrane < u.Membrane / 5 },
      { label: "Dim it to 60", params: { light: 60 }, steps: 5000,
        say: "There is still some light, but it brings in less than staying alive costs. It ends the same way, only slower to look at.",
        holds: (c, u) => c.Life < 0.01 && u.Life > 5 },
    ],
    missing: [
      "Space. These are averages for one tile. In the jar living matter gathers into spots that grow, drift and split, and nothing in this drawing can do that.",
      "Inheritance. Every cell carries 160 inherited numbers that set how hard it does each job, and they mutate. Here one slider stands in for all of them.",
    ],
    notes: {
      Nutrient: "Food dissolved in the ground. It spreads by itself from tile to tile.",
      Life: "Living matter. It carries the inherited numbers that decide what each cell does.",
      Membrane: "Tough stuff that cells can build. It slows food and waste passing through.",
      Waste: "What is left when living matter is burned or wears out.",
      Sun: "Light falling on the jar. It is the only thing that comes in.",
      Energy: "Energy held in the jar: some spare, most of it locked up inside living matter, membrane and waste.",
      Heat: "Spent energy. It leaves and does not come back.",
      "Nutrient>Life": "Cells turn nutrient into more of themselves, either with light or with energy they have saved. Dense patches do this better than a thin smear.",
      "Life>Waste": "Cells burn a little of themselves for energy, and wear out. A cell that cannot pay its upkeep burns itself faster.",
      "Life>Membrane": "Cells can spend energy to turn part of themselves into membrane.",
      "Membrane>Waste": "Membrane crumbles slowly, about one part in a thousand each step.",
      "Waste>Nutrient": "Cells break waste down again, and light slowly does it too. Without this arrow the jar would clog.",
      "Sun>Energy": "Each unit of nutrient that grows in the light locks 10 units of energy into living matter.",
      "Energy>Heat": "Staying alive, doing work and falling apart all give off heat.",
    },
  },
  {
    id: "soup", path: "/soup/", name: "Program soup", code: "tools/soup/bff.ts",
    tones: { Others: "store", Copiers: "life" },
    gist: "Thousands of tiny random programs meet in pairs and may overwrite each other. Now and then one turns up that copies itself.",
    read: "For a long time nothing happens. Then one lucky program copies itself over a neighbour, both of them do it again, and the left circle empties in a rush. Each run is a new roll of the dice, so the wait is different every time.",
    sliders: ["wait", "mutation"], pace: 2000,
    tries: [
      { label: "Don’t wait so long", params: { wait: 1000 }, steps: 20000,
        say: "Copiers usually turn up within a few thousand steps, and then take most of the soup.",
        holds: (c) => c.Copiers > 25000 },
      { label: "Too many mistakes", params: { wait: 1000, mutation: 0.004 }, steps: 20000,
        say: "Random bytes now break copiers faster than they can copy. They keep turning up and never take over.",
        holds: (_c, _u, most) => most.Copiers >= 1 && most.Copiers < 100 },
    ],
    missing: [
      "Any actual flow. Nothing moves in the soup: a copy is written over a neighbour. The arrows count programs that change sides.",
      "The two kinds. The soup has no idea what a copier is; that is our name for a program that behaves like one. How soon one appears and how well it copies are not settings. They come out of the bytes, so here they are guesses.",
      "Neighbourhoods. Programs only meet those within two squares, so copiers spread as patches, slower than here. Rival copiers also overwrite each other.",
    ],
    notes: {
      Others: "Programs that do not copy themselves. At the start, all 32,400 of them: 64 random bytes each.",
      Copiers: "Programs that write a copy of themselves over whoever they meet.",
      "Others>Copiers": "Pure luck: a random byte or a chance meeting happens to finish a program that can copy.",
      "Others>Copiers#2": "The more copiers there are, the more meetings they win. That is why it takes off so suddenly.",
      "Copiers>Others": "Each step every byte has a small chance (1 in 4,096) of turning random. A hit in the wrong place and the program no longer copies.",
    },
  },
  {
    id: "mycelium", path: "/mycelium/", name: "The mycelium world", code: "tools/mycelium/world.ts",
    tones: { Nutrient: "food", Bodies: "life", Trail: "wall", Waste: "waste" },
    gist: "Particles eat, lay trail, and split in two when they are big enough and have energy to spare. Light turns their waste back into food.",
    read: "Watch the two loops together. Matter goes round between food, bodies, trail and waste. Energy arrives only when light recycles waste, so the particles live on their own leavings.",
    sliders: ["light", "hunger", "laying"], pace: 40,
    tries: [
      { label: "Put the light out", params: { light: 0 }, steps: 2000,
        say: "Waste piles up and food stops coming back. The particles spend what they have, and are gone.",
        holds: (c, u) => c.Particles < 1 && u.Particles > 500 && c.Waste > 700000 },
      { label: "Lay all the trail you can", params: { laying: 1 }, steps: 4000,
        say: "More than half of all matter ends up lying about as trail or waiting as food. Bodies stay small, and there are fewer of them.",
        holds: (c, u) => c.Bodies < u.Bodies / 3 && c.Particles < u.Particles && c.Trail > u.Trail },
    ],
    missing: [
      "Choices. Each particle steers itself with a small inherited network of 160 numbers. How hungry it is and how much trail it lays are its own business; here they are one guess for everybody.",
      "Single lives. A particle dies when its own energy cannot pay for the next step. An average never quite runs out, so deaths here are smoothed.",
      "Places. A particle eats from the tile it stands on, and can starve beside a feast.",
    ],
    notes: {
      Nutrient: "Food in the ground, 48 units a tile to begin with. Each unit carries 4 units of energy.",
      Bodies: "Matter inside particles. A body holds 256 units at most.",
      Trail: "What particles leave behind them. On this start it earns them nothing: it only costs.",
      Waste: "What bodies and old trail turn into.",
      Sun: "Even light over the whole dish.",
      Energy: "Energy in the food and in the particles together.",
      Heat: "Energy spent on living, moving and laying trail.",
      Splits: "A particle splitting in two. The young one gets half the matter, half the energy and a copy of the network, changed one time in four.",
      Particles: "How many particles there are. The dish has room for 8,192.",
      Deaths: "Particles that ran out of energy, or of body. What matter they had becomes waste.",
      "Nutrient>Bodies": "Particles take food from the tile under them, up to 15 units a step.",
      "Bodies>Trail": "Laying trail uses up body, up to 3 units a step, and costs 2 energy for each.",
      "Bodies>Waste": "Bodies lose 1 part in 64 each step, and everything when they die.",
      "Trail>Waste": "About 1 part in 100 of the trail fades each step.",
      "Waste>Nutrient": "Light turns at most one unit of waste a tile back into food each step. This sets how much life the dish can feed.",
      "Sun>Energy": "Every unit of waste turned back into food stores 4 units of energy from the light.",
      "Energy>Heat": "Being alive costs at least 6 a step, more for a big body or a fast one.",
      "Splits>Particles": "Needs 48 matter and 384 energy, and a network that says yes.",
      "Particles>Deaths": "A particle that cannot pay for its next step dies, and so does one with no body left.",
    },
  },
  {
    id: "bodies", path: "/bodies/", name: "Bodies set loose", code: "apps/lab/src/bodies/model.ts",
    tones: { Food: "food", Stores: "wall", Flesh: "life" },
    gist: "Food drizzles down everywhere. Cells burn it to stay alive, and grow new cells at the edge until it is too far from the body’s middle.",
    read: "This is the one open world here: food comes in at one end and is burned at the other. A cell’s own tile gives it about 3 food in 32 steps and living costs it 4, so the middle of a body has to be fed by its edge.",
    sliders: ["supply", "upkeep"], pace: 40,
    tries: [
      { label: "Less food", params: { supply: 8 }, steps: 3000,
        say: "A third of the drizzle feeds a third of the cells, in far fewer bodies.",
        holds: (c, u) => Math.abs(c.Flesh / u.Flesh - 1 / 3) < 0.02 && c.Bodies < u.Bodies / 2 },
      { label: "Make living dear", params: { upkeep: 2 }, steps: 3000,
        say: "Paying every 2 steps instead of every 8, cells starve faster than they can grow. A few hang on while food nobody can use piles up around them.",
        holds: (c, u) => c.Flesh < u.Flesh / 20 && c.Food > u.Food * 5 },
    ],
    missing: [
      "Shape. A body is whatever cells touch, and here it is assumed to be a neat round disc. On the real page crowded bodies run together into one mat.",
      "The signal that stops growth. Each cell counts how far it is from the nearest middle and passes the number on; past 16 no new cell grows. An old body can gain a second middle and grow on, which this drawing never does.",
      "Mutation. It is off on the page’s own start. Turn it on there and size, growth and budding can drift.",
    ],
    notes: {
      Rain: "Food falling from outside, the same everywhere.",
      Food: "Food lying on the 9,216 tiles. A full tile holds 64; more than that is lost.",
      Stores: "Food cells have eaten and not yet burned. Touching cells even it out between them.",
      Flesh: "The cells themselves, 3 units of matter each.",
      Burned: "Food used up by staying alive. It leaves the world.",
      Budding: "A well-fed cell can throw a bud a short way off, and it starts a new body.",
      Bodies: "How many bodies there are. It starts with three.",
      Lost: "Bodies whose last cells starved.",
      "Rain>Food": "Each step a tile has a 24 in 256 chance of one more unit of food.",
      "Food>Stores": "A cell eats from its own tile, and one at the edge can also reach an empty tile beside it.",
      "Food>Flesh": "A new cell takes 3 units from an empty tile beside a well-fed cell, if that is near enough to the body’s middle.",
      "Stores>Burned": "Every cell pays 1 unit every 8 steps.",
      "Flesh>Food": "A cell with nothing left when it has to pay dies, and its 3 units go back to the ground.",
      "Budding>Bodies": "Rare: 4 chances in 65,536 for each well-fed cell, each step, and the bud needs an empty tile with food to land on.",
      "Bodies>Lost": "A body goes when its cells do.",
    },
  },
  {
    id: "vesicle", path: "/vesicle/", name: "Vesicles", code: "apps/lab/src/vesicle/model.ts",
    tones: { Food: "food", Insides: "life", Loose: "store", Walls: "wall", Waste: "waste" },
    gist: "What is inside a cell makes copies of itself, and makes the wall that holds it in. Both need the same food.",
    read: "Two arrows leave the food for the cells: one makes more insides, one makes more wall. Everything breaks down to waste in the end, and light turns waste back into food.",
    sliders: ["light", "copying", "making"], pace: 100,
    tries: [
      { label: "Put the light out", params: { light: 0 }, steps: 12000,
        say: "The food is used once and never comes back. For a while the walls still grow, then everything ends as waste.",
        holds: (c, u) => c.Walls < 1 && u.Walls > 1000 && c.Waste > 5000 },
      { label: "Make no wall", params: { making: 0 }, steps: 6000,
        say: "The insides copy themselves happily and the walls melt away. There is plenty of life, and nothing to hold it together.",
        holds: (c, u) => c.Walls < 1 && c.Insides > 2 * u.Insides },
    ],
    missing: [
      "Dividing. No rule says when. A ring that has grown too much wall for its insides folds, its neck pinches shut, and there are two. That is all geometry, and this drawing has none.",
      "Bursting. A wall stretched too far tears and spills everything. Here walls only leak a little.",
      "Rings. “Walls” is all the wall in the dish added up, not one cell’s.",
    ],
    notes: {
      Food: "Food molecules in the water. They pass through walls.",
      Insides: "Particles inside the cells. They do the chemistry.",
      Loose: "Wall molecules adrift in the water, not part of any wall yet.",
      Walls: "Beads joined in rings: the walls of all the cells together.",
      Waste: "What is left when insides or loose wall molecules break down.",
      "Food>Insides": "An inside particle with company can copy itself from food. More insides, faster copying.",
      "Food>Walls": "The same particles turn food into wall. One made close to a wall joins it at once.",
      "Food>Loose": "Made too far from a wall, it drifts off into the water.",
      "Loose>Walls": "Loose molecules slip into a wall they meet, more easily where it is stretched.",
      "Walls>Loose": "Wall beads slip out again, more easily where the wall is slack.",
      "Loose>Waste": "2 in every 1,000 loose molecules break down each step.",
      "Insides>Waste": "5 in every 10,000 inside particles break down each step.",
      "Waste>Food": "Light turns 2 in every 1,000 units of waste back into food each step.",
    },
  },
  {
    id: "droplets", path: "/dropgenes/", name: "Droplets with genes", code: "apps/lab/src/dropgenes/kernel.ts",
    tones: { Leftovers: "waste", Food: "food", Wall: "wall", Genes: "life", Parasites: "waste" },
    gist: "Wall is only made where there are genes, and genes only copy where there is wall. A parasite copies twice as fast and helps with nothing.",
    read: "Watch the two small circles. A gene copy sometimes turns into a parasite, the parasites crowd the genes off the wall, wall-making stops, and the wall decays. In this drawing that always happens, because every copy shares one big pool.",
    sliders: ["parasite", "light"], pace: 30,
    tries: [
      { label: "No parasite", params: { parasite: 0 }, steps: 3000,
        say: "Genes fill their places on the wall, the wall keeps being made, and it all holds steady.",
        holds: (c, u) => c.Wall > 500000 && c.Parasites === 0 && u.Wall < 1000 },
      { label: "Put the light out", params: { light: 0, parasite: 0 }, steps: 3000,
        say: "Even without parasites it fails: leftovers are never made into food again, and wall cannot be made from nothing.",
        holds: (c) => c.Wall < 1000 },
    ],
    missing: [
      "Droplets. This is the big one. In the real world walls keep copies in many separate droplets, so a parasite can ruin the droplet it is in while others stay clean, split and carry on. Open the world, turn the gate off, and copies leak between them.",
      "The two genes. A droplet needs both kinds. Here they are counted together.",
      "Scale. One full tile of wall is 1,024 units and one gene copy is 1, so the genes are a speck beside the wall they run.",
    ],
    notes: {
      Leftovers: "Used-up matter, waiting for light.",
      Food: "Matter that light has made useful again. Everything is built from it.",
      Wall: "The walls of all the droplets together.",
      Genes: "Working gene copies. They sit on the wall, with 16 places on a full tile of it.",
      Parasites: "Broken copies. They take up places, copy faster, and make nothing.",
      "Leftovers>Food": "Light remakes 26 in every 1,000 units each step, but less where there is wall, and none under a full tile of it: walls cast shade.",
      "Food>Wall": "Wall grows only where there is wall already, and only while both genes are there.",
      "Wall>Leftovers": "85 in every 1,000 units of wall decay each step, so it has to be made all the time.",
      "Food>Genes": "A copy makes another copy, if there is a free place on the wall.",
      "Food>Parasites": "The same, at twice the speed.",
      "Genes>Parasites": "On a tile with a gene copy, 1 chance in 10,000 each step that one goes wrong.",
      "Genes>Leftovers": "2 in every 100 copies fall apart each step.",
      "Parasites>Leftovers": "Parasites fall apart at the same rate.",
    },
  },
  {
    id: "softroam", path: "/softroam/", name: "Soft Roam", code: "apps/lab/src/softroam/kernel.ts",
    tones: { Reservoir: "store", Food: "food", Stores: "life", Leaf: "wall" },
    gist: "Food falls in patches from a buried store. Bodies graze it, live off it, die, and leave what they held behind. The year decides how much falls.",
    read: "Matter only goes round here: store, food, cells, and back. Watch the pulse. In winter less food falls and living costs more, so matter drains back into the store; in summer it comes out again as life.",
    sliders: ["patch", "winter", "side"], pace: 600,
    tries: [
      { label: "No winter", params: { winter: 1 }, steps: 24000,
        say: "The pulse stops. Almost everything ends up inside cells, and stays there.",
        holds: (c, u) => c.Stores > 90000 && u.Stores < 70000 },
      { label: "Small patches", params: { patch: 200 }, steps: 24000,
        say: "Less comes out of the store than cells could use, so most of the matter sits buried and there are far fewer cells.",
        holds: (c, u) => c.Reservoir > 80000 && c.Cells < u.Cells / 2 },
    ],
    missing: [
      "Hunting. Cells with mouths take matter from bodies they touch, and shells keep them off. It moves matter from one body to another, so in this drawing it stays inside one circle.",
      "Bodies. Cells join, hold a shape, turn together and break. Shape decides how many sides are open, and open sides are most of what living costs.",
      "Inheritance. A daughter copies her mother’s genes and growth plan, with mistakes. Genes weigh nothing, so there is no arrow for them.",
      "Distance. A cell eats from the tile it is on. Food on the far side of the world is no use to it.",
    ],
    notes: {
      Reservoir: "Matter waiting to come up as food. It holds most of it at the start.",
      Food: "Food lying on the ground in patches.",
      Stores: "What all the cells are carrying. This is the living part.",
      Leaf: "A small pot, 2,000 at most, that only leaf cells can draw on.",
      Division: "A cell dividing. Its store is shared in half.",
      Cells: "How many cells there are. It starts with 120: grazers, groves and hunters.",
      Deaths: "Cells that starved or wore out.",
      "Reservoir>Food": "Every 12 steps a patch of food appears: 1,000 units at midsummer, a tenth of that in midwinter.",
      "Food>Stores": "A plain cell eats up to 4 units a step from the tile it is on.",
      "Leaf>Stores": "Leaf cells with open sides are paid in light, out of this pot. So light opens the tap; it adds no matter.",
      "Stores>Leaf": "Three tenths of everybody’s upkeep goes into the pot for leaves, while there is room.",
      "Stores>Reservoir": "The rest of the upkeep goes back to the store. Every open side costs, and winter costs extra.",
      "Stores>Food": "When a cell dies, what it carried becomes food where it lay.",
      "Division>Cells": "A cell divides at 120 units if its growth plan says so and there is room.",
      "Cells>Deaths": "Below 15 units a cell starves. Otherwise it wears out after 20,000 steps or so.",
    },
  },
  {
    id: "softroam3d", path: "/softroam3d/", name: "Soft Roam 3D", code: "docs/softroam-2026-11-25/CONTRACT-3D.md",
    tones: { Reservoir: "store", Water: "food", Floor: "waste", Stores: "life" },
    gist: "Food snows into the water, sinks past the swimmers and settles on the floor, where it is slowly buried and snows again.",
    read: "It is the same loop as Soft Roam with depth added. Food can be caught twice: on its way down, and once it has landed.",
    sliders: ["patch", "sink", "life"], pace: 200,
    tries: [
      { label: "Heavy snow", params: { sink: 0.25 }, steps: 12000,
        say: "Food falls through the water eight times faster. More of it lies on the floor, where only bottom-dwellers can eat.",
        holds: (c, u) => c.Floor > 4 * u.Floor },
      { label: "Hardly any snow", params: { patch: 300 }, steps: 12000,
        say: "A tenth of the food keeps less than a tenth of the cells. The rest of the matter stays buried.",
        holds: (c, u) => c.Cells < u.Cells / 10 && c.Reservoir > 500000 },
    ],
    missing: [
      "Eating each other. A body at least twice another’s size draws matter from it by touch. It moves matter between bodies, so here it stays inside one circle.",
      "Depth itself. Each body inherits how buoyant it is, and has to pay to swim away from the level it floats at.",
      "Shelter. A cell covered on all sides wears out eight times more slowly than one alone.",
    ],
    notes: {
      Reservoir: "Buried matter, waiting to snow.",
      Water: "Food drifting down through the water.",
      Floor: "Food that has settled on the floor.",
      Stores: "What all the cells are carrying.",
      Division: "A cell dividing. Its store is shared in half.",
      Cells: "How many cells there are. It starts with 160, and there is room for 8,192.",
      Deaths: "Cells that starved or wore out.",
      "Reservoir>Water": "Every 6 steps, 3,000 units snow into the upper half of the water, if the store can afford it.",
      "Water>Floor": "Each step 1 part in 32 sinks one layer. It crosses about a dozen layers to reach the floor.",
      "Floor>Reservoir": "Each step 1 part in 256 of the food on the floor is buried.",
      "Water>Stores": "A cell catches up to 3 units a step from the water around it.",
      "Floor>Stores": "A cell within reach of the floor gets a second helping there.",
      "Stores>Reservoir": "Upkeep for every open side, and the cost of swimming.",
      "Stores>Water": "A dead cell’s matter goes back to the water where it died, and starts to sink.",
      "Division>Cells": "A cell divides at 200 units if its growth plan says so and there is room.",
      "Cells>Deaths": "Below 16 units a cell starves. A lone cell wears out after 2,000 steps or so.",
    },
  },
];
