"""Run the releases, at most two at once on each Mac: python3 drive.py <drawn.json> <v5-long.out.json> <out dir> [salt] [arm,arm]

The second Mac needs a copy first: sh experiments/roam/climb/sync.sh work-mac:bl-outlines
Seeds are split in halves so the two machines share the work. Answers already on disk are not run again.
"""
import json, os, queue, shlex, subprocess, sys, threading

drawn, climb, out = sys.argv[1:4]
salt = int(sys.argv[4]) if len(sys.argv) > 4 else 0
only = sys.argv[5].split(',') if len(sys.argv) > 5 else None
REMOTE, DIR = 'work-mac', 'bl-outlines'
SCRIPT = 'experiments/roam/outlines/release-job.ts'
os.makedirs(out, exist_ok=True)
d = json.load(open(drawn))
row = json.load(open(climb))['rows'][0]
assert row['name'] == 'c3t02'
KNOWN = '##./##./.##/.##'
known = next(f['plan'] for s in row['seeds'] for f in s['forms'] if f['art'] == KNOWN and f['why'] == 'INVENTION')
arms = [('brick', d['founder']['art'], d['founder']['plan']), ('known', KNOWN, known)]
arms += [(f'body{i + 1}', o['art'], o['plan']) for i, o in enumerate(d['drawn'])]
jobs = queue.Queue()
for seeds in ([101, 102], [103, 104], [105, 106], [107, 108]):
    for name, art, plan in arms:
        if only and name not in only: continue
        path = f'{out}/{name}-salt{salt}-{seeds[0]}.jsonl'
        if os.path.exists(path): continue
        job = dict(setting=row['setting'], resident=d['founder']['plan'], guest=plan, art=art, seeds=seeds, salt=salt)
        jobs.put((path, job))
bad = []

def work(remote):
    while True:
        try: path, job = jobs.get_nowait()
        except queue.Empty: return
        film = salt == 0 and job['seeds'][0] == 101 and 'brick' not in path
        name = os.path.basename(path)[:-6] + '.film'
        if film: job['film'] = name if remote else f'{out}/{name}'
        text = json.dumps(job)
        cmd = ['ssh', '-o', 'BatchMode=yes', REMOTE, f'cd {DIR} && nice -n 15 /opt/homebrew/bin/deno run -A --no-lock {SCRIPT} {shlex.quote(text)}'] if remote \
            else ['nice', '-n', '15', 'deno', 'run', '-A', '--no-lock', SCRIPT, text]
        r = subprocess.run(cmd, capture_output=True, text=True, stdin=subprocess.DEVNULL)
        if r.returncode == 0 and film and remote:
            r2 = subprocess.run(['scp', '-q', '-o', 'BatchMode=yes', f'{REMOTE}:{DIR}/{name}', f'{out}/{name}'])
            if r2.returncode: bad.append(f'{path}: film not copied')
        if r.returncode or len(r.stdout.strip().split('\n')) != len(job['seeds']):
            bad.append(f'{path}: {r.stderr[-400:]}')
            continue
        open(path, 'w').write(r.stdout)
        print('done', os.path.basename(path), 'work' if remote else 'here', flush=True)

ts = [threading.Thread(target=work, args=(r,)) for r in (True, True, False, False)]
for t in ts: t.start()
for t in ts: t.join()
print('\n'.join(bad) or 'all fine')
sys.exit(1 if bad else 0)
