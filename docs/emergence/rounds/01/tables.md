### Each arm, 16 seeds, last 28 tank days

| Arm | Died out | Bodies | Plant mass | Bone gene | Adult gene | Pace | Height | Bloom | Scrap | Leaf | Flesh |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `evolve` | 0 | 119 | 1561 | 5.8 | 40.1 | 3.9 | 0.16 | 28% | 35% | 28% | 9% |
| `clone` | 0 | 332 | 3000 | 0.0 | 16.0 | 4.0 | 0.91 | 69% | 31% | 0% | 0% |
| `standing` | 0 | 45 | 1818 | 7.9 | 107.0 | 2.6 | 0.14 | 40% | 30% | 28% | 3% |
| `shuffle` | 0 | 128 | 1568 | 7.0 | 33.7 | 4.2 | 0.14 | 27% | 36% | 27% | 11% |
| `weightless` | 0 | 72 | 1869 | 9.6 | 28.9 | 6.6 | 0.74 | 34% | 31% | 30% | 5% |
| `ungated` | 0 | 367 | 1529 | 7.1 | 10.7 | 6.8 | 0.24 | 34% | 32% | 34% | 0% |
| `free` | 0 | 284 | 1797 | 1.4 | 14.0 | 7.9 | 0.83 | 32% | 35% | 33% | 0% |
| `stirred` | 0 | 127 | 1552 | 6.1 | 37.6 | 3.8 | 0.17 | 28% | 34% | 28% | 9% |

### Differentiation scores (excess over the shuffled baseline; 0 means one guild)

| Arm | Type and depth | Diet only | Diet by genotype cluster | Seeds with 2+ distinct clusters | Looser count | 2+ clusters coexist | One cluster above 90% |
|---|---|---|---|---|---|---|---|
| `evolve` | 0.25 (0.23 to 0.28) | 0.08 (0.08 to 0.09) | 0.016 (0.011 to 0.021) | 0 | 0 | 13 | 2 |
| `clone` | 0.69 (0.67 to 0.71) | 0.08 (0.07 to 0.08) | 0.000 (0.000 to 0.000) | 0 | 0 | 0 | 16 |
| `standing` | 0.15 (0.09 to 0.24) | 0.05 (0.03 to 0.07) | 0.005 (0.000 to 0.015) | 0 | 1 | 2 | 14 |
| `shuffle` | 0.31 (0.29 to 0.33) | 0.11 (0.10 to 0.12) | 0.025 (0.020 to 0.029) | 0 | 2 | 16 | 0 |
| `weightless` | 0.50 (0.46 to 0.54) | 0.13 (0.12 to 0.14) | 0.003 (0.002 to 0.004) | 0 | 0 | 3 | 2 |
| `ungated` | 0.17 (0.16 to 0.18) | 0.03 (0.03 to 0.03) | 0.003 (0.002 to 0.003) | 0 | 0 | 13 | 0 |
| `free` | 0.55 (0.54 to 0.56) | 0.12 (0.11 to 0.12) | 0.001 (0.001 to 0.002) | 0 | 0 | 5 | 3 |
| `stirred` | 0.32 (0.29 to 0.34) | 0.08 (0.08 to 0.08) | 0.015 (0.011 to 0.019) | 0 | 0 | 14 | 0 |

### `evolve` minus each control, paired by seed (mean and 95% interval)

| Control | Type and depth | Diet only | Diet by genotype cluster |
|---|---|---|---|
| `clone` | -0.44 (-0.46 to -0.41) | 0.01 (-0.00 to 0.01) | 0.016 (0.011 to 0.021) |
| `standing` | 0.11 (0.00 to 0.18) | 0.04 (0.01 to 0.06) | 0.010 (-0.002 to 0.020) |
| `shuffle` | -0.05 (-0.09 to -0.02) | -0.03 (-0.04 to -0.01) | -0.009 (-0.016 to -0.001) |
| `weightless` | -0.24 (-0.28 to -0.21) | -0.05 (-0.06 to -0.04) | 0.013 (0.009 to 0.018) |
| `ungated` | 0.09 (0.06 to 0.11) | 0.05 (0.04 to 0.06) | 0.013 (0.009 to 0.019) |
| `free` | -0.29 (-0.32 to -0.27) | -0.03 (-0.04 to -0.03) | 0.014 (0.010 to 0.020) |
| `stirred` | -0.06 (-0.10 to -0.03) | 0.00 (-0.01 to 0.01) | 0.001 (-0.006 to 0.008) |

### Selection and firsts in `evolve`

- Bone gene rose three steps before the unread gene drifted three steps in **11 of 16** seeds (median day 5.5 against 10.5).
- First body bite: in 16 of 16 seeds, median day 3.3 (range 1.1 to 11.3). The biter's line was alive a season later in 13 of them.
- First leaf bite: in 16 of 16 seeds, median day 6.7 (range 3.1 to 15.2). The biter's line was alive a season later in 5 of them.
- Spread of each gene among the living at the end, in mutation steps squared: bone 0.75, adult size 0.62, pace 0.35, unread mark 1.29.
- Not a criterion, added after seeing the result: the bone gene's mean moved from 0 to between 5.1 and 6.8 across the 16 seeds, while the unread mark's mean stayed between 29.3 and 39.4 (it started at 32).
- Scramble: information between cluster and feeding depth was 0.037 nats before and 0.038 after.

### Mutual invasion (seeds 101 to 104)

| Seed | Resident (bone/adult/pace) | Invader | Residents | Placed | Invaders at days 5, 10, 15, 20 | Grew |
|---|---|---|---|---|---|---|
| 101 | 8/38/5 | 5/34/4 | 90 | 5 | 8, 28, 31, 31 | yes |
| 101 | 5/34/4 | 8/38/5 | 146 | 8 | 0, 0, 0, 0 | no |
| 102 | 5/44/4 | 6/46/4 | 112 | 6 | 0, 0, 0, 0 | no |
| 102 | 6/46/4 | 5/44/4 | 101 | 6 | 3, 3, 7, 12 | yes |
| 103 | 5/42/3 | 6/42/3 | 147 | 8 | 0, 0, 0, 0 | no |
| 103 | 6/42/3 | 5/42/3 | 146 | 8 | 5, 6, 7, 5 | no |
| 104 | 6/40/4 | 5/40/4 | 126 | 7 | 2, 3, 1, 5 | no |
| 104 | 5/40/4 | 6/40/4 | 120 | 6 | 0, 0, 0, 0 | no |

### Verdicts against the plan

- Differentiation (diet excess at least 0.5 and above `clone`, `standing` and `free`): **not met**. Mean 0.08; above clone false, standing true, free false.
- Heredity (cluster diet excess above `shuffle`, and 2+ distinct clusters in 10 seeds): **not met**. Above shuffle false; 0 seeds.
- Coexistence (2+ clusters in 10 seeds and both directions grow in 3 of 4): **not met**. 13 seeds; 0 of 4 invasions both ways.
- Selection exists (13 of 16): **not met**. 11 seeds.
- Failure conditions: **evolve is equivalent to clone on diet excess**.
