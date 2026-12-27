#!/usr/bin/env python3
"""ratecheck.py REC.npz... : recordings of the original at one picture per clock tick (re/tools/cap_step.py) against the port in the same schedule (tools/dumprun.mjs, original per-picture
rules). Compares the raw 640x480 buffer and the 256 DAC values of every picture. Exit 1 on any difference. Recordings made before 2026-12-27 (no `all` in the file): 70 ticks a second, 7 per
picture up to the window."""
import json, subprocess, sys, os
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); bad = total = 0
for f in sys.argv[1:]:
    z = np.load(f); tk = z['tk'][:, 0]; n = len(tk); new = 'all' in z
    ticks = [int(t) for t in z['all'][:, 0]] if new else [*range(0, int(tk[0]), 7), *map(int, tk)]; hz = float(z['hz']) if new else 70
    # PALLO's pulse phase counts every render call since the program start: take the recording's value after the last picture of S5
    rec = z['all'][:, 1:4] if new else np.column_stack([z['tk'][:, 1:3], z['fl'][:, 0]]); i6 = next((i for i, (o, r, _) in enumerate(rec) if o * 64 + r >= 13 * 64 + 20), 0)
    g0 = float(rec[i6 - 1][2]) if i6 else None
    raw = subprocess.run(['node', here + '/dumprun.mjs'], input=json.dumps(dict(hz=hz, ticks=ticks, first=len(ticks) - n, last=len(ticks) - 1, g0=g0)).encode(), capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(n, 4 + 307200 + 256)
    fb = (a[:, 4:4 + 307200] != z['fb'].reshape(n, -1)).sum(1); pal = (a[:, -256:] != z['pal'][:, :, 0]).sum(1)
    assert (a[:, :4].copy().view('<u4')[:, 0] == tk).all()
    ok = int(((fb == 0) & (pal == 0)).sum()); total += n; bad += n - ok
    print(f'{os.path.basename(f)}: ticks {tk[0]}..{tk[-1]}, order {z["tk"][0][1]} row {z["tk"][0][2]} to order {z["tk"][-1][1]} row {z["tk"][-1][2]}: {ok}/{n} pictures equal (buffer + DAC)', flush=True)
    for i in np.nonzero(fb + pal)[0][:6]: print(f'   tick {tk[i]}: {fb[i]} bytes, {pal[i]} DAC values differ')
print(f'total {total - bad}/{total}'); sys.exit(bad > 0)
