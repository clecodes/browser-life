"""Check serial propagation without edits, up to relabeling of plate symbols.

Every input here is already an offspring. A cut leaves at least one plate
on the donor, so an incoming sequence contains between two and five plates.
Erosion deletes a suffix. Copying repeats the end symbol. A cut discarded
as waste could shorten the parent, which is already in this closure.
"""
def partitions(n, sequence=(0,)):
    if n == len(sequence):
        yield sequence
        return
    for label in range(max(sequence)+2):
        yield from partitions(n, sequence+(label,))


def reachable(source):
    todo = [source]
    visited = {source}
    while todo:
        s = todo.pop()
        if len(s) > len(source) and s[-len(source):] == source:
            return True
        for successor in [s[:-1], s + s[-1:]]:
            if successor and len(successor)<=6 and successor not in visited:
                visited.add(successor)
                todo.append(successor)
    return False


for n in range(2, 6):
    all_inputs = list(partitions(n))
    matches = [s for s in all_inputs if reachable(s)]
    print(n, len(all_inputs), "patterns,", len(matches), "can grow and release a copy")
    assert matches == [(0,)*n]
