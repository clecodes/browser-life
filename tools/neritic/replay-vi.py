"""Replay the first seed of each Lagoon panel and the sixth watch in Node."""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module
from subprocess import CalledProcessError, check_output

# Reuse the audit's panel checks and range selection for this pair of CLI scripts.
audit = import_module("audit-vi")


def replay(row):
    first = row[0]
    args = [str(first[key]) for key in ("round", "seed", "days")]
    if len(row) == 1:
        args.append("live")
        first.pop("filmTick", None)
        first.pop("caption", None)
    cmd = ["node", "tools/neritic/lagoon.ts", *args]
    actual = json.loads(check_output(cmd, cwd=audit.ROOT))
    if not isinstance(actual, list) or len(actual) != len(row):
        raise ValueError(f"Wrong number of runs for {' '.join(cmd)}")
    for expected, result in zip(row, actual):
        label = f"round {first['round']} seed {first['seed']} {expected['arm']}"
        if not isinstance(result, dict):
            raise ValueError(f"{label} expected an object")
        # Preserve JSON types (Python would equate false and 0) but ignore key ordering.
        changed = expected.keys() ^ result.keys()
        for k in expected.keys() & result.keys():
            if json.dumps(expected[k], sort_keys=True) != json.dumps(result[k], sort_keys=True):
                changed.add(k)
        if changed:
            raise ValueError(f"{label} mismatch in {', '.join(sorted(changed))}")
    print(f"matched round {first['round']} seed {first['seed']} ({len(row)} arms)", flush=True)
    return len(row) + sum("twin" in x for x in row)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true", help="replay all four seeds per numbered panel")
    parser.add_argument("--jobs", type=int, default=4, help="concurrent Node processes (default 4)")
    args, names = audit.selection(parser)
    if args.jobs <= 0:
        parser.error("--jobs must be positive")
    seeds = 8 if args.all else 1
    rows = (row for name in names for row in audit.panel(name)[:seeds])
    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        print(sum(pool.map(replay, rows)), "archived runs confirmed")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError, CalledProcessError) as error:
        raise SystemExit(str(error)) from error
