"""Run paired decoder experiments against the pinned Autophage source."""
from pathlib import Path
from tempfile import TemporaryDirectory
import platform
import os
import subprocess as sp
import sys

here = Path(__file__).resolve().parent
ap = Path(sys.argv[1]).resolve()
pin = '0cc9a0cadfea9d178a9ce0f8e882e7162c5fb45b'
if sp.check_output(['git', 'rev-parse', 'HEAD'], cwd=ap, text=True).strip() != pin:
    sys.exit(f'Expected Autophage revision {pin}')
sp.run(['git', 'diff', '--exit-code', 'HEAD', '--', 'src', 'include'], cwd=ap, check=True)
source = (ap / 'src/soup_engine.c').read_text()
# `original` quotes Autophage src/soup_engine.c at the pinned revision (Alexander Stephen Donahue, Apache-2.0).
# Leave the draw, guards, cost, counters and all other genome updates in place.
original = '''                for (int pc = 0; pc < 64; pc++) {
                    A->genome[pc] = gf2_mat_apply_byte(new_inv, old_expr[pc], c_inv);
                }
                A->ribosome_mat = new_mat;'''
replacement = '''                uint8_t candidate[64];
                for (int pc = 0; pc < 64; pc++)
                    candidate[pc] = gf2_mat_apply_byte(new_inv, old_expr[pc], c_inv);
                observe_map(old_mat, new_mat, A->ribosome_bias, candidate, old_expr);
                if (!sham) {
                    memcpy(A->genome, candidate, 64);
                    A->ribosome_mat = new_mat;
                }'''
if source.count(original) != 1:
    sys.exit('Expected exactly one decoder rewrite')
# Follow-up: count initially occupied targets at the copy branch. The other
# self_copy_events increment is guarded by the requirement of an inert slot.
branch = 'if (ctx.copy_a2b_count >= 24u && A->energy_uq >= 700) {'
if source.count(branch) != 1 or source.count('w->self_copy_events++;') != 2:
    sys.exit('Copy logic differs from expected revision')
source = source.replace(branch, branch + ' replaced += !!(B->flags & CELL_FLAG_ALIVE);')
with TemporaryDirectory() as tmp:
    work = Path(tmp)
    (work / 'study_world.c').write_text(source.replace(original, replacement))
    arch = ['-arch', 'x86_64'] if platform.system() == 'Darwin' else []
    core = ['hw_isa', 'galois_math', 'jit_x86_64', 'metrology_ovbs', 'abi_exports']
    sp.run([os.getenv('CC', 'cc'), *arch, '-O3', '-march=x86-64', '-ffp-contract=off',
            '-DAUTOPHAGE_CI_PORTABLE', '-I', ap / 'include', '-I', work,
            *(ap / f'src/{name}.c' for name in core), here / 'probe.c',
            '-o', work / 'probe', '-lm'], check=True)
    sp.run([work / 'probe'], check=True)
