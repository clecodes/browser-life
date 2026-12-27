"""Read the releases by the rule in RELEASE.md: python3 read.py <drawn.json> <release dir>"""
import glob, json, os, sys

drawn, where = sys.argv[1:3]
d = json.load(open(drawn))
arms = [('brick', d['founder']['art']), ('known', '##./##./.##/.##')] + [(f'body{i + 1}', o['art']) for i, o in enumerate(d['drawn'])]

def load(name, salt):
    rows = [json.loads(l) for f in glob.glob(f'{where}/{name}-salt{salt}-*.jsonl') for l in open(f)]
    return {r['seed']: r for r in rows}

sham = load('brick', 0)

def outcome(r):
    if r['start'] < 0.05: return 'never started'
    if r['share'] == 0: return 'gone'
    if r['share'] >= 0.1 and r['share'] >= 2 * sham[r['seed']]['share']: return 'spread'
    return 'holding' if r['share'] >= r['shares'][0] else 'fading'

for name, art in arms:
    for salt in (0, 1, 2):
        rows = load(name, salt)
        if not rows: continue
        assert sorted(rows) == list(range(101, 109)), (name, salt, sorted(rows))
        o = {s: outcome(r) for s, r in sorted(rows.items())}
        n = {k: list(o.values()).count(k) for k in ('spread', 'holding', 'fading', 'gone', 'never started')}
        pct = lambda k: ' '.join(f"{100 * r[k]:.0f}" for _, r in sorted(rows.items()))
        print(f"\n{name} {art} ({art.count('#')} cells) draw {salt}: {'SPREADS' if n['spread'] >= 7 else 'does not spread'}  {n}")
        print(f"  share %, start   {' '.join(str(round(100 * r['shares'][0])) for _, r in sorted(rows.items()))}")
        print(f"  share %, end     {pct('share')}\n  peak             {' '.join(str(round(100 * max(r['shares']))) for _, r in sorted(rows.items()))}")
        print(f"  in outline, start {pct('startShaped')}\n  in outline, end  {pct('shaped')}")
        print(f"  start bodies     {' '.join(str(r['startBodies']) for _, r in sorted(rows.items()))}   newborns given {' '.join(str(r['given']) for _, r in sorted(rows.items()))}")
