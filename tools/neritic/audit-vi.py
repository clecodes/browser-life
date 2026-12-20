"""Validate archived Lagoon panels and report late means across seeds."""
import argparse
import json
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[2]
WATCH = "sixth-watch"
ARMS = ["live", "off", "clone", "redraw"]
DAY = 960


def selection(parser):
    parser.add_argument("start", type=int, nargs="?", help="first round, or the only round")
    parser.add_argument("end", type=int, nargs="?", help="last round (inclusive)")
    parser.add_argument("--watch", action="store_true", help="select the watch alone or add it to a range")
    args = parser.parse_args()
    if args.start is None:
        return args, [WATCH] if args.watch else [*range(51, 61), WATCH]
    end = args.start if args.end is None else args.end
    if not 51 <= args.start <= end <= 60:
        parser.error("expected 51 <= start <= end <= 60")
    names = list(range(args.start, end + 1))
    if args.watch:
        names.append(WATCH)
    return args, names


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check(run):
    days, census, events, last = (run[k] for k in ("days", "census", "events", "last"))
    require(type(days) is int and days > 0 and len(census) == days, "duration")
    initial, matter, charge, light, spent, fuel = run["balance"]
    require(all(type(x) is int and x >= 0 for x in run["balance"]), "negative or fractional ledger")
    require(initial == matter == 546 and charge + light == spent + fuel, "balance")
    for key in ("cut", "digest"):
        if key in run:
            require(len(run[key]) == 64 and len(bytes.fromhex(run[key])) == 32, key)

    births = deaths = high = tick = 0
    for day, c in enumerate(census, 1):
        require(len(c) == 15 and all(type(x) is int and x >= 0 for x in c), f"day {day} census")
        require(c[0] == day and 72 + c[3] - c[4] == c[1] == sum(c[6:11]), f"day {day} population")
        require(c[2] <= c[1] and c[4] >= deaths, f"day {day} families or deaths")
        deaths = c[4]
        while births < len(events) and events[births][0] <= day * DAY:
            event = events[births]
            t, parent, child = event[:3]
            require(all(type(x) is int for x in event[:9]), f"non-integer birth {child}")
            require(0 < t and tick <= t and 0 < parent < child == births + 73, f"birth {child}")
            tick = t
            high = max(high, event[8])
            births += 1
        require(births == c[3] and high == c[5], f"day {day} births or generation")
    require(births == len(events) and c[13:] == [spent, light], "terminal events or energy")

    cells = {p[0]: p for p in last}
    require(len(cells) == len(last) == c[1], "terminal population")
    require(len({p[2] for p in last}) == c[2], "terminal families")
    require([sum(p[1] == k for p in last) for k in range(-2, 3)] == c[6:11], "terminal kinds")
    require(sum(3 + p[5] for p in last) + c[11] + 3 * c[12] == matter, "terminal matter")
    for uid, p in cells.items():
        require(all(type(x) is int for x in p[:10]), f"non-integer cell {uid}")
        require(1 <= uid <= 72 + births and p[4] > 0 and p[5] >= 0, f"cell {uid}")
        links = p[10]
        require(uid not in links and len(set(links)) == len(links) <= 3, f"cell {uid} links")
        require(all(v in cells and uid in cells[v][10] for v in links), f"cell {uid} reciprocity")

    late = run["late"]
    require(0 <= late["mass"] <= matter, "late mass")
    require(late["born"] == sum(e[0] > 3 * days * DAY // 4 for e in events), "late births")
    # If the quarter begins within a day, its exact death count is bounded by adjacent censuses.
    start = 3 * days // 4
    before = census[start - 1][4] if start else 0
    after = census[start][4] if days % 4 else before
    require(deaths - after <= late["died"] <= deaths - before, "late deaths")
    if "log" in late:
        require(late["log"].get("birth", 0) == late["born"], "late birth log")
        require(late["log"].get("death", 0) == late["died"], "late death log")
    population = mean(s[1] for s in census[start:])
    return population, late["mass"], late["born"], late["died"]


def panel(name):
    """Check panel membership before replay, even when replaying just the first seed."""
    watch = name == WATCH
    number = 60 if watch else name
    arms = ["live"] if watch else ARMS
    path = ROOT / "docs/neritic/data" / f"{name}.jsonl"
    lines = path.read_text().splitlines()
    require(len(lines) == (1 if watch else 8 if number == 60 else 4), f"{name} row count")
    rows = []
    for i, line in enumerate(lines, 1):
        seed = 1 if watch else 100 * number + i
        row = json.loads(line)
        require([r["arm"] for r in row] == arms, f"{name} row {i} arms")
        require(all(r["round"] == number and r["seed"] == seed for r in row),
                f"{name} row {i} seed or round")
        require(len({r.get("cut") for r in row}) == 1, f"{name} row {i} mismatched cut digests")
        if number == 57:
            for i in (1, 2):
                base = row[i]
                twin = base["twin"]
                require(twin["paid"] and twin["start"] == base["start"] and
                        twin["cut"] == base["cut"], "mismatched paid twin")
                check(twin)
            require(row[0]["start"] == row[3]["start"], "placement A mismatch")
        if number == 59:
            twin = row[0]["twin"]
            require(twin["coin"] and twin["cut"] == row[0]["cut"], "coin twin")
            check(twin)
        if number == 60 and not watch:
            require(len({r["fork"] for r in row}) == 1, "fork mismatch")
            for run in (row[0],row[1],row[3]):
                twin = run["twin"]
                require(twin["wash"] and twin["pause"] == run["pause"], "wash mismatch")
                check(twin)
        rows.append(row)
    require(len({r["days"] for row in rows for r in row}) == 1, f"{name} mixed durations")
    return rows


def main():
    _, names = selection(argparse.ArgumentParser(description=__doc__))
    runs = days = 0
    print("panel arm seeds days late_day_end_population late_mass late_births late_deaths")
    for name in names:
        for group in zip(*panel(name)):
            metrics = []
            for r in group:
                try:
                    metrics.append(check(r))
                except (ValueError, TypeError, KeyError, IndexError) as error:
                    raise SystemExit(f"{name} seed {r['seed']} {r['arm']} failed: {error}") from error
                runs += 1
                days += r["days"]
            means = [f"{mean(xs):.3f}" for xs in zip(*metrics)]
            print(name, group[0]["arm"], len(group), group[0]["days"], *means)
        if name == 60:
            runs += 24
            days += 24 * group[0]["days"]
        if name == 59:
            runs += 4
            days += 4 * group[0]["days"]
        if name == 57:
            runs += 8
            days += 8 * group[0]["days"]
    print(runs, "runs", days, "days", DAY * days, "steps")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError) as error:
        raise SystemExit(str(error)) from error
