"""Individual placement outcomes. Secondary outcomes ignore the stability gate."""
from inlet import gates, read
for a in read(29):
    print(a['live']['seed'], [int(x) for x in gates(29,a)])
    for test,sham in [('live','off'),('clone','redraw')]:
        h=a[test]['history']
        steady=all(min(x[j] for x in h[:5])>0 and max(x[j] for x in h[:5])<=1.25*min(x[j] for x in h[:5]) for j in (2,4))
        def share(x):
            return x[1]/x[2] if x[2] else 0
        for slot in ['','2']:
            r=a[test+slot]
            h=r['history']
            b=a[sham+slot]['history']
            assert h[4]==b[4] and r['entry']==a[sham+slot]['entry']
            raw=(0<share(h[4])<=.2 and h[4][4]>=5
                 and all(x[1]>h[4][1] and share(x)>share(h[4]) for x in h[-2:])
                 and h[-1][6]>0 and share(h[-1])>share(b[-1]))
            print(test+slot, steady, r['subject'],*[x[1] for x in [h[4],h[-2],h[-1],b[-1]]],h[-1][-2:],raw)
