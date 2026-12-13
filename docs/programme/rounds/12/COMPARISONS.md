# Timing and transmission · supplemental analysis

## Did the same two timing rules make both transfers?

The primary count tracks the complementary A/B pattern. This follow-up checks the two three-bit schedules as well, including any change at either transfer. All late repeat events from both arms were replayed. The observer independently traversed the current contact graph at release, checked distinct grain IDs, bond births, actual port values and the previous release. Equal codes can also arise by chance. These are counts over the last three generations of each qualifying release, with overlapping histories possible.

| Policy | Late repeats | Unchanged pair across all three | Worlds with unchanged pair | Depth ≥3 |
|---|---:|---:|---:|---:|
| evolve | 56 | 46 | 23 | 0 |
| random | 42 | 0 | 0 | 0 |

## Which part of the overwrite shifts frequency?

Means over worlds. Start, midpoint and end give the long-setting share. Donor and retention split the pre-mutation change. At each write, donor is the incoming bit minus the current population mean. Retention is the population mean minus the erased bit. Sum over writes, divide by 384 ports. Repeated overwrites can give magnitudes above one. These contributions can oppose each other.

| Policy | Timer | Start | Midpoint | End | Donor | Retention | Mutation |
|---|---|---:|---:|---:|---:|---:|---:|
| evolve | H | 0.500 | 0.511 | 0.505 | -0.050 | 0.056 | -0.002 |
| evolve | R | 0.500 | 0.231 | 0.149 | -0.403 | -0.105 | 0.156 |
| evolve | L | 0.500 | 0.640 | 0.713 | 1.030 | -0.713 | -0.104 |
| random | H | 0.500 | 0.519 | 0.550 | 0.030 | 0.034 | -0.014 |
| random | R | 0.500 | 0.363 | 0.290 | -0.007 | -0.266 | 0.063 |
| random | L | 0.500 | 0.377 | 0.316 | -0.027 | -0.228 | 0.070 |
| shuffle | H | 0.500 | 0.499 | 0.476 | -0.051 | 0.018 | 0.009 |
| shuffle | R | 0.500 | 0.355 | 0.279 | -0.222 | -0.080 | 0.081 |
| shuffle | L | 0.500 | 0.532 | 0.563 | 0.383 | -0.290 | -0.030 |
| clone | H | 0.500 | 0.506 | 0.485 | -0.045 | 0.029 | 0.000 |
| clone | R | 0.500 | 0.187 | 0.042 | -0.411 | -0.047 | 0.000 |
| clone | L | 0.500 | 0.704 | 0.810 | 1.014 | -0.704 | 0.000 |

## If every port had the same schedule

Average the four matched long-minus-short contrasts per world for each timer. Hold the other two settings fixed within each contrast. The results estimate what changing that timer does in uniform tanks. They cannot identify a best response inside a mixed tank. The 95% bootstrap intervals are exploratory and unadjusted.

| Timer | Measure | Long − short | Low | High |
|---|---|---:|---:|---:|
| H | serial | -0.65625 | -0.98438 | -0.33594 |
| H | exact | -25.48438 | -31.46875 | -19.47656 |
| H | efficiency | -0.14598 | -0.22092 | -0.07403 |
| H | chance | -0.00175 | -0.00275 | -0.00082 |
| R | serial | 0.48438 | 0.19531 | 0.78906 |
| R | exact | 37.17188 | 31.96094 | 42.53125 |
| R | efficiency | 0.12832 | 0.06310 | 0.19620 |
| R | chance | 0.00068 | -0.00025 | 0.00165 |
| L | serial | 0.76563 | 0.47656 | 1.06250 |
| L | exact | 135.73438 | 130.46094 | 140.85938 |
| L | efficiency | 0.18432 | 0.11858 | 0.25161 |
| L | chance | 0.00004 | -0.00078 | 0.00089 |
