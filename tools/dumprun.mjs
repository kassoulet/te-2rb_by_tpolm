// node dumprun.mjs FROM STEP N0 N1 [PALLO_G0]: pictures N0..N1 of a run that draws FROM pictures at 7 ticks each, then one per STEP ticks, with the original's own
// per-picture state (no held effects) and 6-bit DAC wrap. Per picture on stdout: tick (u32), 640x480 buffer, 256 DAC values. Used by ratecheck.py.
import {accOf, dacAt, Run} from '../web/js/scenes_2d.js';
import {SATURATE_DAC} from '../web/js/layers.js';
import {writeSync} from 'fs';
SATURATE_DAC.on = false;
const [from, step, a, b, g0] = process.argv.slice(2).map(Number);
const run = new Run({from, step, held: false, ...(g0 ? {palloG0: g0} : {})});
const out = (buf) => { for (let o = 0; o < buf.length;) try { o += writeSync(1, buf, o); } catch (e) { if (e.code !== 'EAGAIN') throw e; } };
for (let n = a; n <= b; n++) {
  const t = new Uint32Array([run.tick(n)]), acc = await accOf(run, n), dac = dacAt(run, n).filter((_, i) => i % 3 === 0);
  out(Buffer.concat([Buffer.from(t.buffer), acc, dac]));
}
