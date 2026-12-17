# Fold: Morphogenesis-First Particle World (Gemini Seat)

## 1. Rules

Collapse the sketch's three primitives into **two**: unbonded **grains** and bonded **beads** (max degree 3). A membrane is a closed counter-clockwise (CCW) wall loop; a fiber is an open or bridged chain.

**State & determinism.** `Float64Array` positions using `+ - * / Math.sqrt Math.floor` and one `sfc32` stream (Vesicle reproducibility). Overdamped moves: $\Delta\mathbf{x}=\text{clamp}(\mathbf{F}+\boldsymbol{\eta}, c_{\max})$ per axis; hash cell $c=4.0$.
- **Grains**: `(x, y, mat ∈ {A, B}, stamp[8])`.
- **Beads**: `(x, y, mat ∈ {W, F}, prev, next, side, sideDir ∈ {-1,0,+1}, genome[8])`. `W` forms closed CCW loops (interior left); `F` forms chains or loops rooted via `side` (`+1` outward hair, `-1` inward strut).

**Pair forces & 4-material affinity matrix.** Non-bonded pairs within $r_c=3.2$ ($r_0=1.6$, excluding bonded neighbors) use a bounded continuous soft-core + tent force (zero NaNs on newborn overlap, exact $F_{ij}=-F_{ji}$):
- $0<d<r_0$: $F(d)=-0.6(1-d/r_0)$.
- $r_0\le d<r_c$: $F(d)=0.25\chi_{ij}\bigl(1-|2d-r_0-r_c|/(r_c-r_0)\bigr)$.

Symmetric base affinities $\chi$ (multipliers use pair-mean bytes):
- `A–A`: $-0.15$ (osmotic fluid); `B–B`: $+0.60\,m_{\text{coh}}$ (cohesive pulp, $m_{\text{coh}}\in[0.3,1.5]$); `A–B`: $-0.50$ (segregation).
- `F–F`: $-0.20$ (prevents bundling); `F–B`: $+0.45\,m_{\text{wet}}$ (Pickering wetting wraps `B` domains); `W–B`: $-0.20+0.60\,m_{\text{wetW}}$ (core vs. cortical `B`).
- `F–A`: $-0.10$; `W–A`: $0$; `W–F`: $-0.10$; `W–W`: $-0.25$ (keeps cleft channels open).

**Bonds.**
- *Stretch*: Hookean $F_s=0.35(l-l_0)$ ($l_0=2.0$) on `prev`/`next` and `side`.
- *Bend*: On every interior triplet $(p,i,n)$ of `W` loops and open `F` chains, $\mathbf{u}=2\mathbf{x}_i-\mathbf{x}_p-\mathbf{x}_n$; apply $-k_b\mathbf{u}$ to $i$ and $+\tfrac{1}{2}k_b\mathbf{u}$ to $p,n$ (momentum-conserving). Bond-mean $k_{bW}\in[0.01,0.12]$, $k_{bF}\in[0.02,0.20]$.
- *T-junction hinge*: At `W` bead $i$ with `side` $s$, pull $s$ toward $\mathbf{x}_i+\text{sideDir}[i]\,l_0\hat{\mathbf{n}}$ ($k_{\text{hinge}}=0.15$, reaction on $i$), where $\hat{\mathbf{n}}=(t_y,-t_x)$ is the outward normal of $\mathbf{t}=(\mathbf{x}_{\text{next}}-\mathbf{x}_{\text{prev}})/\|\cdot\|$. Outward chains stay hairs; inward chains shoot across the lumen.
- *Growth, branching, closure, breakage*:
  - `W` intercalates a midpoint from `monomer[c]` at $k_{\text{in}}\cdot\text{monomer}_c\cdot\text{clamp}(1+(l/l_0-1)/0.05,0,4)$.
  - Free `F` tips extend $0.8\,l_0$ along tangent (1 `monomer`, non-crossing).
  - Untethered `W` beads (with untethered neighbors) sprout `F` via `side` at `gHair`/`gStrut` rates (1 `monomer`).
  - *Bridging/closure*: Free `F` tips within $1.4\,l_0$ of another `F` tip ($\ge 8$ hops away or another chain) or untethered interior `W` bead link ($p_{\text{bridge}}=0.15$, non-crossing), forming septa or closed internal chambers.
  - *Turnover*: `F` bonds $>1.8\,l_0$ snap; free `F` tips depolymerize ($k_{\text{depol}}=0.001$); 6 consecutive `W` bonds $>1.35\,l_0$ rupture the loop to `monomer` (Vesicle lysis).

**Confinement & leakage.** Reuse Vesicle's non-crossing wall physics: `W` repels grains ($r_p=1.0$) and `W` beads ($r_w=1.0$), beads move $\le\min(0.15, 0.17\cdot\text{gap})$, and grain moves crossing `W` are rejected (`0.5 rp + noise < 1.0`). **Selective `F` permeability**: `F` bonds reject crossings by `B` grains only; `A` grains pass under soft repulsion. `W` is an impermeable skin (only grid fields pass); `F` septa are semipermeable chamber walls.

---

## 2. Matter and Energy Ledger

Every `W` bead, `F` bead, `A` grain, `B` grain, and grid unit of `food`, `waste`, or `monomer` is **1 integer matter quantum**:
$$M = N_W + N_F + N_A + N_B + \sum_c(\text{food}_c + \text{waste}_c + \text{monomer}_c) = \text{const}$$
(residual $=0$ asserted every step).

**Reactions (1-for-1).**
1. **Self-shaded light (open driver)**: In lit cells, `waste` $\to$ `food` at $k_{\text{light}}/(1+0.25\,n_c)$ ($n_c$ = local particle count). Free water regenerates food; dense bodies shade their cores.
2. **Metabolism**: Catalyzed by `A` in company within $r_{\text{ins}}=3.0$ of `W`/`F`, turning `food[c]` into `A` (share $(1-f_M)(1-f_B)$), `B` (share $(1-f_M)f_B$), or `monomer` (share $f_M$; inserts into nearest `W` bond/`F` tip within $r_{\text{ins}}$, else grid `monomer[c]`).
3. **Decay & transport**: `A` $\to$ `waste` ($0.002$), `B` $\to$ `waste` ($0.0005$), `monomer` $\to$ `waste` ($0.002$); `W`/`F` loss returns 1 `monomer`. Grid fields use Vesicle's unbiased integer diffusion; ambient `pOut` presses `W` inward so starved shells deflate.

---

## 3. Where Form Comes From

- **(a) Folds**: Self-shading depletes interior food, growing perimeter `W` faster than core area expands. Against cohesive `B` pulp and `F` struts, excess wall cannot cheaply relax to mode 2; it buckles at $\lambda_{\text{fold}}\sim(k_{bW}/K_{\text{eff}})^{1/4}$, while `W–W` repulsion keeps clefts open.
- **(b) Inner compartments**: `A`/`B` segregation forms `B` nodules; `F–B` wetting wraps them; inward `F` struts bridge into semipermeable septa trapping `B` while passing `A`, arresting Ostwald coarsening.
- **(c) Appendages**: Outward `F` sprouts (`sideDir=+1`) with hinge torque and `F–F` repulsion project as hairs into sunlit, food-rich water.
- **(d) Multiple scales**: Micro bond/grain ($l_0=2$); meso fold wavelength ($\lambda_{\text{fold}}\approx 12\text{–}35$), food-depletion depth ($\ell_{\text{diff}}=\sqrt{D_{\text{food}}/k_{\text{cons}}}$), and `F`-trapped `B` chambers; macro body diameter ($D\approx 80\text{–}200$) and hair length ($L\propto k_{\text{grow}}/k_{\text{depol}}$).

**Most likely failure: mode-2 collapse + Ostwald coarsening.** If interior resistance is too weak, excess wall slumps into a Vesicle $n=2$ peanut that pinches immediately, and `B` merges into one core blob. **Early detection** (first 5,000 steps): if higher-harmonic curvature power $H_3<0.25$ once excess perimeter $>0.35$, or `B`-cluster count $N_B(t)\to 1$ monotonically, morphogenesis has collapsed.

---

## 4. Heredity and Division Without Declaring Organisms

**Physical genome.** Every `W` and `F` bead carries an **8-byte `Uint8Array`**: `gMon` ($f_M$), `gRatioB` ($f_B$), `gKbW`, `gKbF`, `gHair`, `gStrut`, `gWet` (`W–B`/`F–B`), and `gMark` (unread drift control). Grains carry no evolving lineage: minted `A`/`B` grains are stamped from the nearest `W`/`F` bead, preventing cytoplasmic cheaters with no `Organism` class.

**Copying & mutation.** Midpoint `W` insertion copies all 8 bytes as a linked block from either endpoint (50/50), mutating each byte by $\pm 1..\text{mutStep}$ with probability $\mu$; `F` sprouting/extension copies from its parent bead identically.

**Division.** Mechanical pinching (Vesicle's `tryPinch`): when a `W` bead meets a non-adjacent `W` bond within $r_w$ with facing interiors and both sub-loops pass `minBeads`/`minArea` without crossing, it splits into two CCW loops. Neck-spanning `F` bridges stretch and snap past $1.8\,l_0$ (or transiently tether daughters), avoiding Tissue's lattice-division failure.

**Selection.** Emergent from: (1) self-shading favoring folds and outward hairs; (2) survival vs. fission penalizing bursting (`gMon` low) and jammed giants (`gKbW`/`gStrut` high); (3) optional patchy light / `Weather` grazing favoring structured bodies over bare bubbles.

---

## 5. Measures and Bars

Computed strictly from `(x, y, mat, prev, next, side)` on inferred `W` loops:
1. **Wrinkle Index ($W_{\text{fold}}$)**: Excess perimeter $E=P/(2\sqrt{\pi A})-1$ and curvature Fourier fraction $H_3=\sum_{k\ge 3}|\hat{\kappa}_k|^2/\sum_{k\ge 2}|\hat{\kappa}_k|^2$. **Bar**: $E\ge 0.35$ and $H_3\ge 0.40$ sustained $\ge 5{,}000$ steps.
2. **Scale Separation ($R_{\text{scale}}$)**: Peak curvature wavelength $\lambda_{\text{fold}}$ ($k\ge 3$) and $D=2\sqrt{A/\pi}$. **Bar**: $\lambda_{\text{fold}}/l_0\ge 4.0$ and $D/\lambda_{\text{fold}}\ge 2.5$ (rules out Fern's single width).
3. **Internal Differentiation ($C_{\text{comp}}$)**: Distinct `B`-clusters ($\ge 20$ grains, cutoff $r_c$) and spatial $A:B$ Jensen-Shannon divergence vs. label-shuffled null. **Bar**: $\ge 3$ `B` compartments and $z\ge 5$ without coarsening to 1 over $5{,}000$ steps.
4. **Appendage Protrusion ($A_{\text{hair}}$)**: Exterior `F` chains $\ge 4\,l_0$ with end-to-end/arc-length $\ge 0.65$ outside the `W` envelope. **Bar**: $\ge 5$ persistent hairs/body.

**Controls that must fail**: *Unshaded + zero-`F`* fails $W_{\text{fold}}$ ($H_3<0.25$) and $C_{\text{comp}}$; *zero-affinity + no `F` blocking* fails $C_{\text{comp}}$ ($z<2$); *zero-hinge / zero-$k_{bF}$* fails $A_{\text{hair}}$; *neutral-genome twin (`neutral=true`) & `gMark`* bound non-adaptive drift.

---

## 6. Build Order

1. **Stage 0 — Core Mechanics (`W` + `A`/`B`)**: Vesicle `W` loop + CSR pair hash + soft-core/tent forces. *Test* (2k particles, 2k steps): `A`/`B` segregate, 0 tunneling, `matter()` residual $=0$, identical digest, $\ge 200$ steps/s at 10k particles.
2. **Stage 1 — Shaded Folding**: Grid fields, self-shading, metabolism, `W` intercalation. *Test* (4k particles, 8k steps): sweep $k_{bW}\in\{0.02,0.06,0.12\}$; pass $W_{\text{fold}}$ & $R_{\text{scale}}$ with $\lambda_{\text{fold}}$ monotonic in $k_{bW}$, while unshaded control fails.
3. **Stage 2 — Unified `F` Fibers**: `side` links, hinge torque, tip growth/depol, bridging, `B`-blocking. *Test* (6k particles, 10k steps): pass $C_{\text{comp}}$ & $A_{\text{hair}}$ while zero-`F` and zero-hinge controls fail.
4. **Stage 3 — Pinching & Heredity**: `tryPinch`, `F` snapping, 8-byte genome & stamping. *Test* (20k steps): $\ge 3$ divisions without lysis cascade; two founder morphotypes yield separable daughter $W_{\text{fold}}$ & $A_{\text{hair}}$.
5. **Stage 4 — Evolution Rung**: 10–30 bodies ($\le 20$k particles), $5\times 10^4$ steps, patchy light + `Weather`, paired with `neutral` across 5 seeds. *Test*: active bytes shift beyond `gMark` and neutral drift.

---

## 7. One Cut and One Addition

**Cut:** Drop **membranes as a separate primitive** and **per-material free-grain genomes**. Merging membranes and fibers into one degree-$\le 3$ bead-chain eliminates duplicate geometry code while unlocking septa and hairs; keeping an 8-byte genome strictly on structural beads (stamped onto grains) avoids 100-parameter bloat and blocks cytoplasmic cheaters.

**Add:** **Self-shaded light depletion** (`waste` $\to$ `food` attenuated by local particle count $n_c$). Without it, round blobs feed as fast as folded, hairy bodies—forcing artificial growth-rate tuning and letting Stage-4 evolution strip morphology back to bare bubbles. Self-shading supplies the transport length scale, drives rim-over-core buckling automatically, and makes folds and hairs adaptive.
