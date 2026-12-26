#!/usr/bin/env python3
"""ratecheck.py REC.npz... : recordings of the original at another picture rate (re/tools/cap_step.py: 7 ticks per picture up to a tick, then STEP) against the port in the
same schedule (tools/dumprun.mjs, original per-picture rules). Compares the raw 640x480 buffer and the 256 DAC values of every picture. Exit 1 on any difference."""
import subprocess, sys, os
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); bad = total = 0
for f in sys.argv[1:]:
    z = np.load(f); tk = z['tk'][:, 0]; n = len(tk); step = int(tk[1] - tk[0]); start = int(tk[0]) // 7
    # PALLO's pulse phase counts every render call since the program start: take the value of the recording at the scene's first picture (3 = two calls after the anchor)
    i6 = next((i for i, (o, r) in enumerate(z['tk'][:, 1:3]) if o * 64 + r >= 13 * 64 + 20), None) if start < 1668 and tk[-1] >= 9543 else None
    g0 = [repr(z['fl'][i6 - 1][0])] if i6 else []
    raw = subprocess.run(['node', here + '/dumprun.mjs', str(start), str(step), str(start), str(start + n - 1)] + g0, capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(n, 4 + 307200 + 256)
    fb = (a[:, 4:4 + 307200] != z['fb'].reshape(n, -1)).sum(1); pal = (a[:, -256:] != z['pal'][:, :, 0]).sum(1)
    assert (a[:, :4].copy().view('<u4')[:, 0] == tk).all()
    ok = int(((fb == 0) & (pal == 0)).sum()); total += n; bad += n - ok
    print(f'{os.path.basename(f)}: ticks {tk[0]}..{tk[-1]} step {step}: {ok}/{n} pictures equal (buffer + DAC)', flush=True)
    for i in np.nonzero(fb + pal)[0][:6]: print(f'   tick {tk[i]}: {fb[i]} bytes, {pal[i]} DAC values differ')
print(f'total {total - bad}/{total}'); sys.exit(bad > 0)
