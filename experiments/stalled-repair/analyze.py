"""Independently score matched sets, preserving history and injury as pairing units."""

import csv
import hashlib
import json
import sys
from math import comb
from pathlib import Path
from statistics import mean, median

DOC = Path("docs/autophage-2026-12-15/stalled-repair")
ARMS = ("P", "A", "B", "AB")


def read(file):
    return json.loads(file.read_text())


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def save_csv(file, rows):
    keys = dict.fromkeys(k for r in rows for k in r)
    with file.open("w", newline="") as f:
        writer = csv.DictWriter(f, keys, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def edited(base, edit):
    # genomeHex prints most significant byte first within each 32-bit word.
    data = bytearray.fromhex(base)
    for slot, delta in zip(edit[::2], edit[1::2], strict=True):
        assert 0 <= slot < 160 and 0 < abs(delta) <= 24
        pos = 8 + (slot ^ 3)
        value = (data[pos] + 128) % 256 - 128 + delta
        assert abs(value) <= 127
        data[pos] = value % 256
    return data.hex()


def times(scores):
    return [s["time"] for s in scores]


def clean(scores):
    return sum(s["clean"] for s in scores)


def beats(test, control):
    assert len(test) == len(control) > 0
    return sum(times(control)) - sum(times(test)) >= 100 * len(test) and clean(
        test
    ) >= clean(control)


def comparison(test, control):
    delta = [c - t for c, t in zip(times(control), times(test), strict=True)]
    w = sum(x > 0 for x in delta)
    l = sum(x < 0 for x in delta)
    n = w + l
    return {
        "saved": mean(delta),
        "median": median(delta),
        "wins": w,
        "ties": len(delta) - n,
        "losses": l,
        "p": sum(comb(n, k) for k in range(w, n + 1)) / 2**n,
        "improves": beats(test, control),
    }


def score_pair(groups, silent):
    p, a, b, ab = groups
    if silent:
        assert times(p) == times(a)
    out = {"silent": silent}
    for name, samples in zip(ARMS, groups, strict=True):
        out[name + "_mean"] = mean(times(samples))
        out[name + "_clean"] = clean(samples)
        if name != "AB":
            out.update({name + "_" + k: v for k, v in comparison(ab, samples).items()})
    out["min_gain"] = min(out[k + "_saved"] for k in ARMS[:3])
    out["single_improves"] = beats(a, p) or beats(b, p)
    out["qualifies"] = (
        silent and not out["single_improves"] and all(beats(ab, c) for c in groups[:3])
    )
    return out


def audit_history(run, h, base, scores):
    ident = h["id"]
    rounds = []
    moves = []
    for i in range(1, h["round"] + 1):
        data = read(run / f"round-{ident}-{i}.json")
        trials = data["trials"]
        assert data["base"] == base
        seen = {edited(base, t["edit"]) for t in trials}
        assert len(trials) == len(seen) == 192 and base not in seen
        better = [t for t in trials if beats(t["results"], scores)]
        win = min(better, key=lambda t: sum(times(t["results"])), default=None)
        assert data["winner"] == (win and win["edit"])
        rounds.append(
            {
                "start": mean(times(scores)),
                "clean": clean(scores),
                "improving": len(better),
                "winner": data["winner"],
            }
        )
        if win:
            base = edited(base, win["edit"])
            moves.append(win["edit"])
            scores = win["results"]
        else:
            assert i == h["round"]
    assert (
        moves == h["moves"] and base == h["base"] and h["current"]["results"] == scores
    )
    viable = all(v["viable"] for v in h.get("controls", []))
    status = (
        "ceiling"
        if mean(times(scores)) < 250
        else "round-limit"
        if win
        else "stalled"
        if viable
        else "nonviable"
    )
    assert h["status"] == status
    result = {
        "id": ident,
        "seeds": h["seeds"],
        "rounds": rounds,
        "status": status,
        "end": mean(times(scores)),
        "clean": clean(scores),
    }
    if status != "stalled":
        return result, []
    assert len(h["controls"]) == 3
    data = read(run / f"routes-{ident}.json")
    assert data["base"] == base and data["seeds"] == h["seeds"]
    cont = data["continuation"]
    extra = {edited(base, t["edit"]) for t in cont}
    assert len(cont) == len(extra) == 64 and seen.isdisjoint(extra)
    safe = [t for t in cont if clean(t["results"]) >= clean(scores)]
    assert data["ordinary"] == min(safe or cont, key=lambda t: sum(times(t["results"])))
    result["continuation"] = dict(
        edit=data["ordinary"]["edit"],
        improving=sum(beats(t["results"], scores) for t in cont),
        **comparison(data["ordinary"]["results"], scores),
    )
    results = []
    paths = data["routes"]
    assert len(paths) == 65
    tests = data["assays"]["trials"]
    assert tests[0]["results"] == scores
    first = list(dict.fromkeys(r["q"][1] for r in paths if r["q"]))
    for e in dict.fromkeys(tuple(r["e"]) for r in paths):
        matching = [r for r in paths if tuple(r["e"]) == e]
        route = matching[0]
        row = {
            "id": ident,
            "recipe": route["index"],
            "aliases": " ".join(str(r["index"]) for r in matching),
            "slotA": e[0],
            "deltaA": e[1],
            "slotB": e[2],
            "deltaB": e[3],
            "feasible": bool(route["q"]),
        }
        if route["q"]:
            group = [tests[k] for k in route["q"]]
            assert [t["edit"] for t in group] == [[], list(e[:2]), list(e[2:]), list(e)]
            diffs = [d[first.index(route["q"][1])] for d in data["assays"]["physical"]]
            row.update(
                score_pair([t["results"] for t in group], all(v is None for v in diffs))
            )
            assert (
                route["passes"] == row["qualifies"] and route["silent"] == row["silent"]
            )
            assert route["gain"] == round(row["min_gain"] * 3)
            for j, seed in enumerate(h["seeds"]):
                row[f"diff_{j + 1}"] = diffs[j]
                for name, t in zip(ARMS, group):
                    row[f"{name}_{j + 1}"] = t["results"][j]["time"]
        results.append(row)
    silent = [r for r in results if r.get("silent")]
    top = max(silent, key=lambda r: r["min_gain"], default=None)
    assert data.get("top") == (top and top["recipe"])
    result.update(
        unique=len(results),
        feasible=sum(r["feasible"] for r in results),
        silent=len(silent),
        best=top and top["recipe"],
        best_gain=top and top["min_gain"],
        faster=sum(r.get("P_saved", 0) > 0 for r in results),
        qualified=sum(bool(r.get("qualifies")) for r in results),
    )
    return result, results


def rescore(s, target, percent):
    regular, fast = s["trace"]
    ok = True
    for track, step in [(regular, 50), (fast, 25)]:
        hist = track["history"]
        assert [r["step"] for r in hist] == list(range(3000 + step, 5001, step))
        assert hist[-1]["mass"] == track["mass"]
        ok = ok and (
            not any(r["merged"] or r["lost"] for r in hist)
            and 100 * track["mass"] >= percent * target
        )
    last_short = max(
        (r["step"] for r in regular["history"] if 100 * r["mass"] < percent * target),
        default=3000,
    )
    assert regular["mass"] == s["final"]
    return {"clean": ok, "time": last_short - 3000 + 50 if ok else 2050}


def validate(run, candidate, original, screening, panel):
    ident = candidate["id"]
    root = run / panel
    start = 74601 if panel == "holdout" else 74701
    train = read(run / f"routes-{ident}.json")
    assert candidate["ordinary"] == train["ordinary"]["edit"]
    assert (
        candidate["selected"] == train["selected"]
        and candidate["base"] == train["base"]
    )
    expected = [
        r["recipe"]
        for r in screening
        if r["id"] == ident
        and r["feasible"]
        and (r["recipe"] <= 9 or r["qualifies"] or r["recipe"] == train.get("top"))
    ]
    assert [r["index"] for r in candidate["selected"]] == expected
    picked, records, arms, pairs = [], [], [], []
    for seed in range(start, start + 32):
        if len(picked) == 8:
            break
        row = read(root / f"{ident}-{seed}.json")
        cases, m = row["cases"], row["meta"]
        assert (row["id"], row["seed"]) == (ident, seed)
        assert cases[row["original"]]["hex"] == original
        assert cases[row["original"]]["start"] == m["hash"]
        assert cases[0]["hex"] == candidate["base"]
        assert cases[row["ordinary"]]["hex"] == edited(
            candidate["base"], candidate["ordinary"]
        )
        assert row["accepted"] == (m["valid"] and cases[row["original"]]["viable"])
        records.append({"id": ident, "seed": seed, "accepted": row["accepted"]})
        for j, case in enumerate(cases):
            assert case["viable"] == (
                2 * case["lit"] >= m["before"] > 10 * case["unlit"]
            )
            score = case["score"]
            if row["accepted"]:
                for pct in (89, 90, 91):
                    check = rescore(score, m["target"]["mass"], pct)
                    if pct == 90:
                        assert all(score[k] == v for k, v in check.items())
                    else:
                        score[f"time_{pct}"] = check["time"]
                del score["trace"]
            else:
                assert score is None
            arms.append(
                dict(
                    id=ident,
                    seed=seed,
                    eligible=row["accepted"],
                    lane=j,
                    original=row["original"],
                    ordinary=row["ordinary"],
                    target=(m["target"] or {}).get("mass"),
                    removed=m["removed"],
                    remnant=m["remnant"],
                    valid=m["valid"],
                    source=m["hash"],
                    start=case["start"],
                    lit=case["lit"],
                    dark=case["unlit"],
                    viable=case["viable"],
                    **(score or {}),
                )
            )
        for ref, path in zip(candidate["selected"], row["paths"], strict=True):
            assert ref["index"] == path["recipe"] and ref["e"] == path["e"]
            e = path["e"]
            assert [cases[i]["hex"] for i in path["q"]] == [
                edited(candidate["base"], v) for v in ([], e[:2], e[2:], e)
            ]
            pairs.append(
                dict(
                    id=ident,
                    seed=seed,
                    eligible=row["accepted"],
                    recipe=path["recipe"],
                    **dict(zip(ARMS, path["q"])),
                    diff=path["diff"],
                    light=path["light"],
                    dark=path["dark"],
                )
            )
        if row["accepted"]:
            picked.append(row)
    n = len(picked)
    info = {"id": ident, "screened": len(records), "n": n, "assessable": False}
    if not n:
        return info, [], records, arms, pairs
    control = [r["cases"][0] for r in picked]
    p = [v["score"] for v in control]
    info.update(
        mean=mean(times(p)), clean=clean(p), viable=sum(v["viable"] for v in control)
    )
    info["assessable"] = (
        n == 8 and info["mean"] >= 250 and clean(p) > 0 and info["viable"] == n
    )
    for name in ("ordinary", "original"):
        tests = [r["cases"][r[name]] for r in picked]
        scores = [t["score"] for t in tests]
        info[name] = dict(
            mean=mean(times(scores)),
            clean=clean(scores),
            viable=sum(t["viable"] for t in tests),
            **comparison(scores, p),
        )
    info["ordinary_replicates"] = (
        info["assessable"]
        and info["ordinary"]["improves"]
        and info["ordinary"]["viable"] == n
        and beats(train["ordinary"]["results"], train["assays"]["trials"][0]["results"])
    )
    results = []
    for j, ref in enumerate(candidate["selected"]):
        paths = [r["paths"][j] for r in picked]
        groups = [
            [r["cases"][path["q"][k]] for r, path in zip(picked, paths)]
            for k in range(4)
        ]
        metrics = {
            "id": ident,
            "recipe": ref["index"],
            "n": n,
            "train_pass": ref["passes"],
            "assessable": info["assessable"],
        }
        for key in ("diff", "light", "dark"):
            metrics["equal_" + key] = sum(r[key] is None for r in paths)
        for arm, group in zip(ARMS, groups):
            metrics[arm + "_viable"] = sum(v["viable"] for v in group)
        score = [[v["score"] for v in g] for g in groups]
        metrics.update(score_pair(score, metrics["equal_diff"] == n))
        for pct in (89, 91):
            alt = [
                [
                    {"time": s[f"time_{pct}"], "clean": s[f"time_{pct}"] != 2050}
                    for s in g
                ]
                for g in score
            ]
            check = score_pair(alt, metrics["silent"])
            for key in ("P_saved", "min_gain", "P_clean", "AB_clean"):
                metrics[f"{key}_{pct}"] = check[key]
        metrics["escape"] = (
            info["assessable"]
            and ref["passes"]
            and metrics["qualifies"]
            and metrics["AB_viable"] == n
        )
        metrics["exclusive_escape"] = (
            metrics["escape"] and not info["ordinary_replicates"]
        )
        results.append(metrics)
    return info, results, records, arms, pairs


def singles(run, histories):
    for h in histories:
        ident = h["id"]
        for i, stage in enumerate(h["rounds"], 1):
            data = read(run / f"round-{ident}-{i}.json")
            trials = data["trials"]
            if i == len(h["rounds"]) and h["status"] == "stalled":
                trials.extend(read(run / f"routes-{ident}.json")["continuation"])
            for j, t in enumerate(trials, 1):
                yield {
                    "id": ident,
                    "round": i,
                    "number": j,
                    "continuation": j > 192,
                    "slot": t["edit"][0],
                    "delta": t["edit"][1],
                    "accepted": t["edit"] == stage["winner"],
                    **{f"time_{k}": v["time"] for k, v in enumerate(t["results"], 1)},
                    **{
                        f"reason_{k}": v["reason"]
                        for k, v in enumerate(t["results"], 1)
                    },
                }


def main(run, out, panel="holdout"):
    if not __debug__:
        raise ValueError("audit requires assertions")
    out.mkdir(parents=True, exist_ok=True)
    assert panel in ("holdout", "followup")
    lock = read(run / panel / "lock.json")
    if panel == "followup":
        assert lock["followup"] == sha(DOC / "FOLLOWUP.md")
    for key, file in [
        ("frozen", run / "candidates.json"),
        ("histories", run / "histories.json"),
        ("protocol", DOC / "PROTOCOL.md"),
        ("backgrounds", DOC / "backgrounds.json"),
    ]:
        assert sha(file) == lock[key]
    assert lock["candidates"] == read(run / "candidates.json")
    sources = {r["seed"]: r["hex"] for r in read(DOC / "backgrounds.json")}
    rank = read(run / "rank.json")
    calibration = []
    panels = {k: [] for k in sources}
    for f in sorted((run / "cal").glob("*.json")):
        for row in read(f):
            if row["valid"] and row["viable"]:
                panels[row["id"]].append(row)
            calibration.append(
                {
                    **{
                        k: row[k]
                        for k in (
                            "id",
                            "seed",
                            "valid",
                            "viable",
                            "hash",
                            "removed",
                            "remnant",
                        )
                    },
                    "target": (row["target"] or {}).get("mass"),
                    "time": row["score"]["time"],
                    "reason": row["score"]["reason"],
                }
            )
    assert {r["id"] for r in rank} == {
        k
        for k, v in panels.items()
        if len(v) >= 3 and sum(t["score"]["time"] for t in v[:3]) >= 750
    }
    train, history = [], []
    for i, h in enumerate(read(run / "histories.json")):
        sample = panels[h["id"]][:3]
        assert h["id"] == rank[i]["id"] and h["seeds"] == [r["seed"] for r in sample]
        result, rows = audit_history(
            run, h, sources[h["id"]], [r["score"] for r in sample]
        )
        train.extend(rows)
        history.append(result)
    assert [r["id"] for r in history if r["status"] == "stalled"] == [
        r["id"] for r in lock["candidates"]
    ]
    summary, fresh, index, arms, pairs = [], [], [], [], []
    for candidate in lock["candidates"]:
        if panel == "followup" and candidate["id"] not in (4200033, 4200062):
            continue
        info, rows, records, cases, paths = validate(
            run, candidate, sources[candidate["id"]], train, panel
        )
        summary.append(info)
        fresh.extend(rows)
        index.extend(records)
        arms.extend(cases)
        pairs.extend(paths)
    assert sorted(index, key=lambda r: r["seed"]) == read(run / panel / "index.json")
    result = {
        "panel": panel,
        "screened": len(sources),
        "eligible": len(rank),
        "histories": history,
        "validation": summary,
        "escapes": sum(r["escape"] for r in fresh),
    }
    for name, data in [("summary", result), ("lock", lock)]:
        (out / f"{name}.json").write_text(json.dumps(data, indent=2) + "\n")
    for name, rows in [
        ("calibration", calibration),
        ("training", train),
        ("singles", list(singles(run, history))),
        ("validation", fresh),
        ("outcomes", arms),
        ("pairings", pairs),
    ]:
        if panel == "holdout" or name in ("validation", "outcomes", "pairings"):
            save_csv(out / f"{name}.csv", rows)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), *sys.argv[3:])
