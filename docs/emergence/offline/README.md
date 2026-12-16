# The gallery, offline

`growing-an-aquarium.zip` holds the gallery and every tank of the programme as plain files: Shallows, the ten worlds from Ballast to Kin, and one picture per world. Unzip it and open `growing-an-aquarium/index.html` from disk. Nothing is fetched from a network; each page is one HTML file with its script, styles and fonts inside it.

The last tank is `kin.html`. It opens on tank 1001, the tank the [round 10 results](../rounds/10/RESULTS.md) were read from.

Built on 14 December 2026 from the commit that added this file, and checked by opening every page with the network blocked:

```bash
node docs/emergence/tools/offline.mjs <empty folder>
node docs/emergence/tools/offline-check.mjs <that folder>
```

[Synthesis](../SYNTHESIS.md) · [Journal](../JOURNAL.md)
