# Round 22 Observation — `endo` (Asymmetric-Mass Endosymbiosis & Surface-Adsorbed Micro-Symbionts)

## Starting Point (From Round 19 `symbio` & `NEXT-PROGRAMME.md` §1)

In Round 19 (`symbio`), anonymous 1-to-1 physical docking with conserved direct `E↔N` exchange rescued `dockAff` above `exchange_off` (`+0.491 [+0.048, +0.906]`, `7/8` seeds), yet failed to exceed neutral `solitary_only` drift (`1.673` vs `2.241`) and yielded **assortative like-with-like pairing** (`partnerPhotoCorr = +0.475` vs `+0.168`, `compDelta = -0.635` on `8/8` seeds) with rare bidirectional trade (`0.53%`).

**Root cause diagnosed:** Two equal-mass bodies (`mass ~8–16`) joined by a spring tether experience opposing buoyancy and swimming forces whenever they belong to different trophic guilds (buoyant sunlit phototroph vs dense benthic heterotroph), tearing the `260u` tether apart and mechanically filtering for identical-guild pairs!

## Hypothesis for Round 22 (`endo`)

If body mass spans an asymmetric range allowing **tiny phototrophic micro-bodies (`mass 1–3`)** to physically adsorb onto / dock inside **larger motile hosts (`mass 8–24`, `mass_host >= 3 * mass_sym`, up to `K` symbionts per host)** where the host's hydrodynamics carry the symbiont at matched velocity (zero buoyancy shear, adding real symbiont mass/drag to the host!), trading conserved `E` (photosynthate) for host-delivered `N` (digested matter) while shielding the micro-symbiont from predation, then **true cross-guild complementary mutualism** (`photo_sym > photo_host`, `corr < 0` or `Δ|photo| > 0`, `recip > 0`) and positive docking selection above `exchange_off`, `host_shuffle`, and `solitary_only` will emerge!

## Pre-Registered Controls (`8` Unseen Seeds `2201..2208`, 30 Days)
1. `evolve`: asymmetric-mass physical adsorption (`hostMass >= 3 * symMass`), carried hydrodynamics (host absorbs symbiont mass & drag), conserved `E↔N` exchange, predation shielding of internal symbionts.
2. `exchange_off`: identical docking, carrying drag/mass, and donor energy debits, but zero recipient E/N credit (cost-matched non-mutualistic carrying).
3. `equal_mass_only`: same conserved exchange rules but docking restricted to similar-mass pairs (`|mA - mB| <= 3`), isolating the asymmetric-mass hypothesis!
4. `solitary_only`: docking completely disabled (`dockAff` neutral drift).
