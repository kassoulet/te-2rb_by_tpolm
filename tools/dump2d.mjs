// node dump2d.mjs FIRST LAST: raw 640x480 greys of the demo at 7 ticks per picture and 70 ticks a second (the grid of re/golden*), to stdout
import {frame, Run} from '../web/js/scenes_2d.js';
import {SATURATE_DAC} from '../web/js/layers.js';
SATURATE_DAC.on = process.env.WRAP !== '1';                      // WRAP=1: 6-bit DAC wrap as in the emulator (14 flash pictures of S10 differ otherwise, by design)
const run = new Run({hz: 70, step: 7, held: false});   // the recordings' 10 pictures/s
const [a, b] = process.argv.slice(2).map(Number);
for (let k = a; k <= b; k++) process.stdout.write(Buffer.from(await frame(run, k)));
