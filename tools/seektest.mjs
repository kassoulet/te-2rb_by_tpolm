// node tools/seektest.mjs [JUMPS=200]: the player's run (one picture per tick, held effects), without a browser.
// 1. every picture in order (hash of buffer + DAC); 2. JUMPS random jumps on a fresh Run give the same pictures;
// 3. trail scenes: every 6th picture from the scene start = the original's rule (halve, add the slide, add the layer) applied once per 6 ticks (0.1 s), computed here on its own.
import {accOf, dacAt, heldPhase, hooks, Run} from '../web/js/scenes_2d.js';
import {tex} from '../web/js/layers.js';
const JUMPS = +(process.argv[2] || 200), hash = (b, h = 0) => { for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619) + 1 | 0; return h; };
const pic = async (run, n) => hash(dacAt(run, n), hash(await accOf(run, n)));
const play = new Run(), H = new Int32Array(play.count), SLIDE = {4: 'kikka1', 6: 'middle', 9: 'nowhere', 10: 'nowh2', 11: 'creds', 12: 'copyrigh'};
let bad = 0, grid = 0, gridBad = 0, last = null, buf = null, same = 0;
for (let n = 0; n < play.count; n++) {
  const s = play.scene(n), acc = await accOf(play, n), t0 = play.start[s]; H[n] = hash(dacAt(play, n), hash(acc)); if (n && H[n] === H[n - 1]) same++;
  if (SLIDE[s]) {
    if (n === t0) buf = last;
    if ((n - t0) % 6 === 0) {
      const d = (await tex(SLIDE[s])).d; for (let i = 0; i < buf.length; i++) buf[i] = (buf[i] + d[i]) >> 1;
      hooks['s' + s](buf, play.tick(n), s === 4 ? play.clk0(4) : s === 6 ? heldPhase(play, play.tick(n)) : s === 10 ? play.clkA8 : undefined);
      grid++; for (let i = 0; i < buf.length; i++) if (buf[i] !== acc[i]) { gridBad++; break; }
    }
  }
  last = acc.slice();
}
console.log(`played ${play.count} pictures, ${same} equal to the one before`);
console.log(`trail scenes: ${grid - gridBad}/${grid} pictures on the 6-tick grid equal to the original's rule at that step`);
const jump = new Run(); let seed = 7, worst = 0, sum = 0;
for (let i = 0; i < JUMPS; i++) { seed = Math.imul(seed, 1103515245) + 12345 >>> 0; const n = (seed >>> 8) % play.count, a = performance.now(), h = await pic(jump, n), ms = performance.now() - a; sum += ms; worst = Math.max(worst, ms); if (h !== H[n]) { bad++; console.log('differs after a jump to', n); } }
console.log(`${JUMPS - bad}/${JUMPS} random jumps equal to playing; mean ${(sum / JUMPS).toFixed(0)} ms, worst ${worst.toFixed(0)} ms`);
process.exit(bad || gridBad ? 1 : 0);
