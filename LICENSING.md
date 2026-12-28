# Licensing

- **Code** is under the [MIT License](LICENSE): source, scripts, tests, shaders and configuration.
- **Writing, data and pictures** are under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) ([legal code](https://creativecommons.org/licenses/by/4.0/legalcode)): the documents in `docs/`, the text of the site’s pages, committed experiment results, images and recordings. Credit “Cadence Garden”, link to https://cadence.garden/, and say if you changed anything.

The copy of the Sluice engine, drawing code and stylesheet in `apps/lab/src/vendor/sluice/` is by the same author, under its own [MIT licence](apps/lab/src/vendor/sluice/LICENSE) ([where it came from](apps/lab/src/vendor/sluice/PIN.json)). The site serves that notice at `/licences/sluice.txt`.

These terms cover only what the Cadence Garden authors own. Material from others keeps its own licence:

| Material | Where | Licence |
|---|---|---|
| Code ported from Google’s [cubff](https://github.com/paradigms-of-intelligence/cubff), © 2024, 2025 Google LLC, rewritten in TypeScript and WGSL | `tools/soup/`, and the soup page that uses it | [Apache 2.0](LICENSES/Apache-2.0.txt) |
| The [Rapier](https://rapier.rs) physics engine, © 2020 Dimforge EURL, a copy of its npm package with small changes | `apps/lab/src/vendor/rapier/` ([where it came from and what changed](apps/lab/src/vendor/rapier/PIN.json)) | [Apache 2.0](apps/lab/src/vendor/rapier/LICENSE) |
| Lines quoted from [Autophage](https://github.com/0thernes/autophage), © 2026 Alexander Stephen Donahue | `docs/autophage-2026-12-15/` | [its licence](LICENSES/Autophage-LICENSE.txt) and [notice](LICENSES/Autophage-NOTICE.txt) |
| Lines quoted from [Cellulogonic Mecha](https://github.com/0thernes/cellulogonic-mecha), © 2026 Alexander Stephen Donahue | `docs/cellulogonic-2026-12-15/` | [its licence](LICENSES/Cellulogonic-Mecha-LICENSE.txt) and [notice](LICENSES/Cellulogonic-Mecha-NOTICE.txt) |
| Project scaffolding, icon and guidelines from Phoenix, © 2014 Chris McCord | `apps/coordinator/` | [MIT](LICENSES/MIT-Phoenix.txt) |
| Guidelines from [usage_rules](https://github.com/ash-project/usage_rules), © 2025 usage_rules contributors | `apps/coordinator/AGENTS.md` | [MIT](LICENSES/MIT-usage_rules.txt) |
| Vite’s module loader, © 2019 to present VoidZero Inc. and Vite contributors | built pages kept in the repository: `docs/neritic/Neritic.html`, and the zip in `docs/emergence/offline/` | [MIT](LICENSES/MIT-Vite.txt) |
| Rubik typeface, © 2015 The Rubik Project Authors | `apps/lab/public/fonts/`, `apps/lab/public/growing-an-aquarium/media/`, and embedded in the same built pages | [SIL Open Font License 1.1](LICENSES/OFL-1.1-Rubik.txt) |

If you pass on one of those built pages by itself, send the Vite and Rubik licences with it.

The random number generators sfc32 and xoshiro128** (`tools/lib/idhash.ts`, `experiments/3d-rps/rmf-lattice.ts`) follow public-domain algorithms.

Installed packages, and quotations from papers or other projects, stay under their owners’ terms. The name Cadence Garden and its mark are not licensed for use as your own.
