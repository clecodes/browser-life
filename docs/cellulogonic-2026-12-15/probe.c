// Exploratory observer for Cellulogonic v1.7.0. Compiled with probe.py.
#include "cellulogonic_internal.h"
#include <stdio.h>
#include <string.h>

// 0 native, 1 uniform weak, 2 uniform strong, 3 native with reset fate cues.
// Arms 4..7 each apply the matching setting to one mechanism for every pair.
// Arms 8 and 9 set all docking margins to 280 and 590 nm, respectively.
int arm;

static int measure(CellWorld *w, int seed) {
    CellTelemetry t;
    cellulogonic_get_telemetry(w, &t);
    int n = 0, counts[4] = {0}, nearest_same = 0, edges = 0, matches = 0;
    for (uint32_t i = 0; i < w->num_slots; ++i) {
        const CellEntity *a = &w->cells[i];
        if (a->alive_state != 1) continue;
        if (a->cad_type >= 4) return 1;
        n++;
        counts[a->cad_type]++;
        int64_t best = INT64_MAX;
        int same = 0;
        for (uint32_t j = 0; j < w->num_slots; ++j) {
            const CellEntity *b = &w->cells[j];
            if (i == j || b->alive_state != 1) continue;
            int64_t d2 = 0;
            for (int k = 0; k < 3; ++k) {
                int64_t d = (int64_t)a->pos_nm[k] - b->pos_nm[k];
                const int64_t span = 32 * CELL_VOXEL_NM;
                if (d > span / 2) d -= span;
                if (d < -span / 2) d += span;
                d2 += d * d;
            }
            if (d2 < best) { // Exact ties retain lowest slot.
                best = d2;
                same = a->cad_type == b->cad_type;
            }
        }
        nearest_same += same;
        for (int k = 0; k < CELL_MAX_BONDS; ++k) {
            int j = a->bond_partners[k];
            if (j > (int)i && w->cells[j].alive_state == 1) {
                edges++;
                matches += a->cad_type == w->cells[j].cad_type;
            }
        }
    }
    if (n < 2 || !edges || n != (int)(t.alive_cells - t.spore_cells - t.vitrified_tun_cells)
        || t.ledger.mass_residual_amu || t.ledger.int_ledger_residual_uq
        || t.ledger.second_law_violations) {
        fprintf(stderr, "Invalid census seed %d arm %d epoch %d\n", seed, arm, (int)t.epoch);
        return 1;
    }
    printf("%d,%d,%d,%d,%d,%d,%d,%d,%d", seed, arm, (int)t.epoch, (int)t.alive_cells, n,
           (int)t.max_tissue_size, edges, matches, nearest_same);
    for (int k = 0; k < 4; ++k) printf(",%d", counts[k]);
    for (int k = 0; k < CELL_FATE_COUNT; ++k) printf(",%d", (int)t.fate_counts[k]);
    printf(",%s\n", t.state_sha256);
    return 0;
}

int main(void) {
    puts("seed,arm,epoch,alive,n,max_tissue,edges,matching_edges,matching_nearest,c0,c1,c2,c3,pluri,ecto,neural,muscle,gut,germ,sha256");
    for (int seed = 5000; seed <= 5023; ++seed) {
        for (arm = 0; arm < 10; ++arm) {
            CellWorldConfig cfg;
            cellulogonic_default_config(&cfg);
            cfg.width = cfg.height = 32;
            cfg.seed = (uint64_t)seed;
            cfg.regime = CELL_REGIME_EMBRYOGENESIS;
            CellWorld *w = cellulogonic_create(&cfg);
            if (!w) return 1;
            if (arm == 3) {
                for (int i = 0; i < 8; ++i) {
                    CellEntity *c = &w->cells[i];
                    memset(c->tf, 0, sizeof c->tf);
                    c->morph_fate = CELL_FATE_PLURI;
                    c->cad_type = 1;
                }
            }
            if (measure(w, seed)) return 2;
            for (int leg = 0; leg < 8; ++leg) {
                cellulogonic_step_epochs(w, 25);
                if (leg == 7 && measure(w, seed)) return 3;
            }
            cellulogonic_destroy(w);
        }
    }
}
