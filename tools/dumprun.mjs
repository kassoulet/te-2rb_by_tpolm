// node dumprun.mjs < SCHEDULE: pictures of a run with a given clock, with the original's own per-picture state (no held effects) and 6-bit DAC wrap. SCHEDULE = JSON {hz, ticks: the clock at
// every picture from the start on, first, last: the pictures to write, g0: PALLO's phase when S6 starts}. Per picture on stdout: tick (u32), 640x480 buffer, 256 DAC values. Used by ratecheck.py.
import {accOf, dacAt, Run} from '../web/js/scenes_2d.js';
import {SATURATE_DAC} from '../web/js/layers.js';
import {readFileSync, writeSync} from 'fs';
SATURATE_DAC.on = false;
const {hz, ticks, first, last, g0} = JSON.parse(readFileSync(0));
const run = new Run({hz, ticks, held: false, ...(g0 ? {palloG0: g0} : {})});
const out = (buf) => { for (let o = 0; o < buf.length;) try { o += writeSync(1, buf, o); } catch (e) { if (e.code !== 'EAGAIN') throw e; } };
for (let n = first; n <= last; n++) {
  const t = new Uint32Array([run.tick(n)]), acc = await accOf(run, n), dac = dacAt(run, n).filter((_, i) => i % 3 === 0);
  out(Buffer.concat([Buffer.from(t.buffer), acc, dac]));
}
