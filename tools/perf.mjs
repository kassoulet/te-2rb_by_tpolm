// node tools/perf.mjs: ms per picture of the player's run (one picture per 70 Hz tick, held effects), 300 consecutive pictures per window, buffer + palette, without the canvas
import {accOf, dacAt, NATIVE} from '../web/js/scenes_2d.js';
import os from 'os';
const only = process.argv.slice(2).map(Number);
console.log('load average', os.loadavg().map((x) => x.toFixed(1)).join(' '));
for (const t of only.length ? only : [3, 20, 48, 60, 90, 120, 145, 170, 177, 210, 230, 250, 258, 262, 270, 285]) {
  const n0 = NATIVE.at(t * 70), ms = []; await accOf(NATIVE, n0);
  for (let n = n0 + 1; n <= n0 + 300; n++) { const a = performance.now(); await accOf(NATIVE, n); dacAt(NATIVE, n); ms.push(performance.now() - a); }
  const s = ms.slice().sort((a, b) => a - b); console.log(`S${NATIVE.scene(n0)} at ${t} s: mean ${(ms.reduce((a, b) => a + b) / 300).toFixed(1)} ms, 99% ${s[296].toFixed(1)}, worst ${s[299].toFixed(1)}`);
}
