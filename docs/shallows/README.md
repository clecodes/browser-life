# Shallows

[Open the aquarium](http://127.0.0.1:5339/shallows/) · [Direction](PLAN.md) · [Last inheritance experiment](../programme/rounds/13/RESULTS.md)

Try **Feed** and tap above a school. Food rises from the sediment budget to the chosen position in the water. A tap near the sand lifts food above the bottom layer. Each particle has an identity. The tally changes only when something eats one of those particles. A pale ring marks a feeding event. In **Field guide**, follow a lancer or a grazer. Select open water to leave. Drag horizontally on narrow screens. Press **H** for an unobstructed view, tap to restore controls, and use **Space** when the canvas is focused to pause.

Shallows is a designed ecology prototype. The tank has three spatial dimensions. Canvas draws layered, articulated illustrations through the front glass. Fish shapes, diets, schools and starting depths are authored. Individuals persist. There is no reproduction, population turnover or evolved species in this demonstration. No strand is disguised as a fish.

| What you see | What actually changes |
|---|---|
| Ribbon gardens | Sunlight moves material from sediment to leaves. Grazing shortens the plant. A fuller canopy slows and shades the water. |
| Silversides | Four schools steer toward neighbours and floating food, then spread out near a hunter. |
| Reef grazers | Six larger fish can take up to three units at a time from a growing tip. |
| Striped lancer | One hunter takes a unit from a nearby silverside with enough reserves. It has to wait before it can feed again. |
| Moon jellies | Three pulsing bells drift and feed on suspended particles. |
| Sand shrimp | Four bottom feeders intercept sinking particles. Uneaten material settles into the sediment. |

The 30 rooted stores and 46 mobile stores exchange whole units. A moving store has a protected minimum. Plants retain roots. These floors help preserve a watchable community. Decorative reef skeletons, distant terrain, light shafts and glints have no mass. Living leaves and food use the simulation. The illumination and current cycle comes from Tidepool. Steering uses bounded velocities with integer positions. Display interpolation and the camera never affect a bite.

## Verification

One deterministic run covered 40,320 ticks, equal to 42 tank days or 56 minutes at normal speed. It conserved all 4,310 material units at every tick. The run moved 2,144 units from the bed into the water in 134 feedings. All 2,144 particles were consumed. There were 2,379 leaf bites, 7,160 meals from plant particles, 1,958 from waste, 262 scale bites and 20,216 units of plant growth. This is a repeatability check with a fixed community and input history.

Like the other experimental pages, Shallows is available from the development server and the offline export. The local link above uses `pnpm dev --host 127.0.0.1 --port 5339`. Run these checks from the repository root.

```sh
pnpm vitest run apps/lab/test/shallows.test.ts
deno run --no-lock docs/shallows/observe.ts
node docs/programme/standalone.mjs /tmp/shallows.html shallows
```

The full offline gallery from [the replay guide](../programme/REPLAY.md) also includes `shallows.html`.

[Daylight](day.png) · [Night](night.png)
