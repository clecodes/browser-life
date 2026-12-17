// Temporary study build, one process, sequential arms. No changes to the checkout.
#include "autophage_internal.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int sham;
static unsigned long long proposals, changed_neighbors, replaced;

// Check the candidate before committing or discarding it. The eight columns
// are the expressed XOR effects of the eight possible one-bit edits at a byte.
static void observe_map(uint64_t before, uint64_t after, uint8_t bias,
                        const uint8_t *reencoded, const uint8_t *expected) {
    for (int i = 0; i < 64; ++i)
        if (gf2_mat_apply_byte(after, reencoded[i], bias) != expected[i]) abort();
    proposals++;
    for (int j = 0; j < 8; ++j) {
        uint8_t effect = gf2_mat_apply_byte(after, 1u << j, 0);
        int found = 0;
        for (int k = 0; k < 8; ++k)
            if (effect == gf2_mat_apply_byte(before, 1u << k, 0)) found = 1;
        changed_neighbors += !found;
    }
}

#include "study_world.c"

int main(void) {
    puts("seed,arm,epoch,alive,lineages,matrices,copies,matings,rewrite_counter,attempts,new_effects,activity,ovi,sha256,replaced");
    for (int seed = 2100; seed < 2124; seed++) {
        char prefix[5][65];
        for (int treatment = 0; treatment < 2; treatment++) {
            AutophageConfig cfg;
            autophage_default_config(&cfg);
            cfg.seed = seed;
            cfg.width = cfg.height = 16;
            cfg.regime = AUTOPHAGE_REGIME_FERAL_SEEDED;
            cfg.kernel_mode = AUTOPHAGE_KERNEL_SCALAR_REF;
            AutophageWorld *w = autophage_create(&cfg);
            if (!w) return 1;
            proposals = changed_neighbors = replaced = 0;
            for (int t = 0; t <= 400; t += 50) {
                sham = treatment && t > 200;
                if (t) autophage_step_epochs(w, 50);
                AutophageTelemetry v;
                autophage_compute_telemetry(w, &v, 0);
                if (v.ledger.int_ledger_residual_uq || v.ledger.second_law_violations ||
                    v.epoch != (uint64_t)t || v.ribosome_rewrite_events != proposals) return 2;
                if (t <= 200) {
                    if (!treatment) strcpy(prefix[t / 50], v.state_sha256);
                    else if (strcmp(prefix[t / 50], v.state_sha256)) return 3;
                }
                printf("%d,%s,%d,%u,%u,%u,%llu,%llu,%llu,%llu,%llu,%.8f,%.8f,%s,%llu\n",
                    seed, treatment ? "sham" : "native", t, v.alive_cells, v.distinct_lineages,
                    v.distinct_ribosomes, (unsigned long long)v.self_copy_events,
                    (unsigned long long)v.polynomial_sex_events, (unsigned long long)v.ribosome_rewrite_events,
                    proposals, changed_neighbors, v.bedau_packard_anew, v.ovi_score, v.state_sha256, replaced);
            }
            autophage_destroy(w);
        }
        fflush(stdout);
    }
}
