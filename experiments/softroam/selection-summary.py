"""Validate reciprocal neutral controls and summarize complete independent seed blocks."""
import json
import statistics as st
import sys
from pathlib import Path

root = Path(sys.argv[1])
seeds = list(map(int, sys.argv[2:]))
values = []
rates = []
coupled_rates = []
for seed in seeds:
    def load(effect, swap):
        data = json.loads((root / f'{seed}-{effect}-{swap}.json').read_text())
        assert (data['seed'], data['coupled'], data['swap']) == (seed, effect, swap)
        assert len(data['lineages']) == 120 and len(data['expression']) == 6
        return data
    neutral = [load(0, s) for s in range(2)]
    active = [load(1, s) for s in range(2)]
    assert len(neutral[0]['checks']) >= 93
    assert neutral[0]['checks'] == neutral[1]['checks']
    for a, b in zip(*(n['lineages'] for n in neutral)):
        assert a['beat'] != b['beat']
        assert (a['living'], a['births']) == (b['living'], b['births'])
    def expression(worlds):
        rows = [row for w in worlds for row in w['expression']]
        return [sum(row[k]['beat'] for row in rows) /
                sum(row[k]['eligible'] for row in rows) for k in range(2)]
    still, beat = expression(active)
    rates.append(beat - still)
    coupled_rates.append([still,beat])
    values.append(st.mean(a['score'] - n['score'] for a,n in zip(active,neutral)))
if seeds == [1,2]:
    assert min(rates)>0, f'pilot expression did not separate: {rates}'
    print('Pilot controls passed.',coupled_rates)
else:
    assert seeds == list(range(2026112801,2026112833))
    mean=st.mean(values)
    half=2.0395134464*st.stdev(values)/len(values)**0.5
    print(json.dumps(dict(n=len(values), mean=mean, ci95=[mean-half,mean+half],
        positive=sum(v>0 for v in values), contrasts=values,
        coupled_expression=[st.mean(r[k] for r in coupled_rates) for k in range(2)],
        positive_expression=sum(v>0 for v in rates)),indent=2))
