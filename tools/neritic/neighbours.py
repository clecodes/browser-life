"""Reachable *shapes* without errors, ignoring energy and contact."""
def patterns(n,s=(0,)):
    if n==len(s):
        yield s
    else:
        for j in range(max(s)+2):
            yield from patterns(n,s+(j,))
def can(s,choice):
    todo=[s]
    seen={s}
    while todo:
        a=todo.pop()
        if len(a)>len(s) and a[-len(s):]==s:
            return True
        for b in [a[:-1]]+[a+(a[-min(k,len(a))],) for k in choice]:
            if b and len(b)<=6 and b not in seen:
                seen.add(b)
                todo.append(b)
    return False
for n in range(2,6):
    for rules in [[1],[2],[1,2]]:
        print(n,rules,["".join(map(str,s)) for s in patterns(n) if max(s) and can(s,rules)])
